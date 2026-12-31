/**
 * lib/feel-panel/knobs.ts — THE FEEL KNOB CATALOGUE (feel-panel lane, owner 2026-10-20: "dev-only sliders for the new numbers. The owner
 * tweaks them on a phone and tells us the values, and we commit them").
 *
 * One row per number the owner can tune from the feel panel. A row is DATA only: the number itself still lives in its own module as
 * a constant (the default everyone plays), and that module reads it each frame through `feel(id, CONSTANT)` (lib/feel-panel/feel.ts),
 * which returns the constant unless this device holds an override AND the panel is open for this user AND the run is an unpaid
 * playtest (lib/feel-panel/sessionGate.ts). How another lane registers a knob: docs/FEEL-PANEL.md.
 *
 * `def` must equal the constant in `source` (knobs.test.ts pins each one), so the panel's "default" is the number that ships.
 * `min` / `max` are the SAFE bounds: no slider, and no hand-edited localStorage, can move a knob outside them (feel.ts clamps on
 * load and on every set). Pure: no DOM, no Babylon.
 */

export interface FeelKnob {
  /** `<area>.<camelName>`, e.g. 'hoops.aiHandRangeM'. The key in localStorage and in the copied JSON. */
  id: string;
  /** What the owner reads on the panel. */
  label: string;
  /** The shipped value: the constant named in `source`. */
  def: number;
  min: number;
  max: number;
  /** The slider's step; values are rounded to it. */
  step: number;
  /** 'm', 's', '' … shown after the value. */
  unit: string;
  /** Panel section. */
  group: string;
  /** Where the constant lives, so a copied value can be committed: 'lib/babylon/core/AiBallHand.ts AI_HAND_RANGE_M'. */
  source: string;
  /** One line: what moving it does. */
  hint: string;
}

/**
 * The catalogue. APPEND rows for a new knob (other lanes: add yours at the end of your group; a merge then only ever adds lines).
 * Bounds are assumptions until the owner has felt them (flagged in the lane report).
 */
export const FEEL_KNOBS: readonly FeelKnob[] = [
  // ── lane/online-play (2026-11-21): one shared game online. NOTE: the panel's session gate keeps overrides OFF in online and
  // party runs (sessionGate.ts), so these are the shipped numbers and the switches that restore the old behaviour, set in code ──
  {
    id: 'net.mirrorOn', label: 'Online: one shared game (1) / each page its own game (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Online play',
    source: 'lib/net/knobs.ts NET_MIRROR_ON',
    hint: 'On: one page runs the game and every other page draws it. Off: the old behaviour, where each page ran its own game.',
  },
  {
    id: 'net.renderDelayMs', label: 'Online: draw this far behind (0 = adaptive)', def: 0, min: 0, max: 300, step: 10, unit: 'ms', group: 'Online play',
    source: 'lib/net/knobs.ts NET_RENDER_DELAY_MS',
    hint: 'How far in the past another page draws the shared game, to hide late packets. 0 measures the jitter and picks 66 to 250 ms.',
  },
  {
    id: 'net.poseHz', label: 'Online: body pose updates per second', def: 15, min: 5, max: 30, step: 1, unit: '/s', group: 'Online play',
    source: 'lib/net/knobs.ts NET_POSE_HZ',
    hint: 'How often the bodies\' poses are sent (positions and the ball always go 30 times a second). Higher looks smoother and costs more data.',
  },
  {
    id: 'net.possessionSwap', label: 'Online 1v1: the player with the ball runs the game (1) / the host runs it all (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Online play',
    source: 'lib/net/knobs.ts NET_POSSESSION_SWAP',
    hint: 'On: both players attack with every move. Off: the host runs every possession and the guest only defends.',
  },
  {
    id: 'net.karateTogether', label: 'Start together offers Karate co-op (1) / hides it (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Online play',
    source: 'lib/party/social/startable.ts NET_KARATE_TOGETHER',
    hint: 'Karate co-op is not a shared game yet (each page fights its own horde). 1 offers it anyway, as before.',
  },
  // ── hoops-handle (#375): the 3v3 AI handlers' ball hand, and the hand clearing the ball ──
  {
    id: 'hoops.aiHandRangeM', label: 'AI hand: defender range', def: 2.4, min: 1.0, max: 4.0, step: 0.05, unit: 'm', group: 'Hoops · ball hand',
    source: 'lib/babylon/core/AiBallHand.ts AI_HAND_RANGE_M',
    hint: 'A defender inside this decides which hand the 3v3 AI handler keeps the ball in.',
  },
  {
    id: 'hoops.aiHandDwellSec', label: 'AI hand: dwell before crossing', def: 0.35, min: 0.05, max: 1.5, step: 0.01, unit: 's', group: 'Hoops · ball hand',
    source: 'lib/babylon/core/AiBallHand.ts AI_HAND_DWELL_SEC',
    hint: 'How long the defender sits on the ball side before the AI handler crosses away from him.',
  },
  {
    id: 'hoops.aiHandGapSec', label: 'AI hand: gap between crossings', def: 0.9, min: 0.2, max: 3.0, step: 0.05, unit: 's', group: 'Hoops · ball hand',
    source: 'lib/babylon/core/AiBallHand.ts AI_HAND_GAP_SEC',
    hint: 'No two AI crossings closer together than this.',
  },
  {
    id: 'hoops.handClearM', label: 'Hand clears the ball by', def: 0.01, min: 0, max: 0.05, step: 0.001, unit: 'm', group: 'Hoops · ball hand',
    source: 'lib/babylon/anim/Dribble.ts HAND_CLEAR_M',
    hint: 'How far above the rising ball the dribble hand is held (no hand through the ball).',
  },
  // ── hoops-shot-core: the distance-narrowed green, ELITE's shot clock, a missed dunk off the iron ──
  {
    id: 'hoops.distGreenNearM', label: 'Green: full width inside', def: 2.0, min: 0.5, max: 5.0, step: 0.1, unit: 'm', group: 'Hoops · shooting',
    source: 'lib/babylon/core/ShotWindow.ts DIST_GREEN_NEAR_M',
    hint: 'A 1v1 / 3v3 jump shot from inside this keeps the whole green.',
  },
  {
    id: 'hoops.distGreenFarM', label: 'Green: narrowest from', def: 7.5, min: 4.0, max: 10.0, step: 0.1, unit: 'm', group: 'Hoops · shooting',
    source: 'lib/babylon/core/ShotWindow.ts DIST_GREEN_FAR_M',
    hint: 'From this far out the jump shot\'s green is at its narrowest.',
  },
  {
    id: 'hoops.distGreenMaxNarrow', label: 'Green: most it narrows', def: 0.22, min: 0, max: 0.5, step: 0.01, unit: '', group: 'Hoops · shooting',
    source: 'lib/babylon/core/ShotWindow.ts DIST_GREEN_MAX_NARROW',
    hint: 'Share of the green taken away at the far distance (0.22 = 22 % narrower, the shootout\'s deepest rack).',
  },
  {
    id: 'hoops.shotClock1v1Sec', label: 'Shot clock 1v1 (ELITE)', def: 12, min: 6, max: 24, step: 1, unit: 's', group: 'Hoops · shooting',
    source: 'lib/babylon/core/ShotClock.ts SHOT_CLOCK_1V1_SEC',
    hint: 'The player\'s shot clock in 1v1 on ELITE (ROOKIE and PRO are untimed).',
  },
  {
    id: 'hoops.shotClock3v3Sec', label: 'Shot clock 3v3 (ELITE)', def: 14, min: 6, max: 24, step: 1, unit: 's', group: 'Hoops · shooting',
    source: 'lib/babylon/core/ShotClock.ts SHOT_CLOCK_3V3_SEC',
    hint: 'The player\'s shot clock in 3v3 on ELITE (ROOKIE and PRO are untimed).',
  },
  {
    id: 'hoops.dunkRingQuality', label: 'Dunk miss: spread', def: 0.7, min: 0.3, max: 1.0, step: 0.05, unit: '', group: 'Hoops · shooting',
    source: 'lib/babylon/core/RimForAll.ts DUNK_RING_QUALITY',
    hint: 'Where a missed dunk catches the iron (higher = misses closer to the rim\'s edge). The make rate does not change.',
  },
  {
    id: 'hoops.dunkShortBias', label: 'Dunk miss: out the front when contested', def: 0.7, min: 0, max: 1.0, step: 0.05, unit: '', group: 'Hoops · shooting',
    source: 'lib/babylon/core/RimForAll.ts DUNK_SHORT_BIAS',
    hint: 'How much a contest pushes a missed dunk off the front iron, back at the dunker.',
  },
  {
    id: 'hoops.dunkClankMinMps', label: 'Dunk miss: slowest bounce', def: 2.4, min: 1.0, max: 4.0, step: 0.1, unit: 'm/s', group: 'Hoops · shooting',
    source: 'lib/babylon/core/RimForAll.ts DUNK_CLANK_MIN_MPS',
    hint: 'A missed dunk caught near the middle leaves the iron at this speed.',
  },
  {
    id: 'hoops.dunkClankSpanMps', label: 'Dunk miss: extra bounce at the edge', def: 1.6, min: 0, max: 3.0, step: 0.1, unit: 'm/s', group: 'Hoops · shooting',
    source: 'lib/babylon/core/RimForAll.ts DUNK_CLANK_SPAN_MPS',
    hint: 'Added to the slowest bounce for a dunk that catches the far edge of the iron.',
  },
  // ── hoops-moves (hoops round 2): the combo window and the player's outside hand when guarded ──
  {
    id: 'hoops.comboOpenK', label: 'Combo: window opens at', def: 0.5, min: 0.2, max: 0.9, step: 0.05, unit: '', group: 'Hoops · handle',
    source: 'lib/babylon/anim/comboFlow.ts COMBO_OPEN_K',
    hint: 'A move pressed past this share of the running one flows into it and counts toward the on-screen combo (flow only, no odds).',
  },
  {
    id: 'hoops.comboGraceSec', label: 'Combo: grace after a move', def: 0.15, min: 0, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · handle',
    source: 'lib/babylon/anim/comboFlow.ts COMBO_GRACE_SEC',
    hint: 'A move pressed this soon after the last one ended still counts as the same combo.',
  },
  {
    id: 'hoops.guardRangeM', label: 'Outside hand: guarded inside', def: 2.0, min: 0.8, max: 3.5, step: 0.05, unit: 'm', group: 'Hoops · handle',
    source: 'lib/babylon/core/GuardHand.ts GUARD_RANGE_M',
    hint: 'A live defender inside this moves your ball to the hand away from him (after the AI hand\'s dwell); outside it the hand stays put.',
    },
  // ── hoops-defense-fx: the on-ball defender shades the ball side; a cross thrown at him buys a beat (core/BallSideShade) ──
  {
    id: 'hoops.ballSideShadeOn', label: 'Ball-side shade on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/core/BallSideShade.ts BALL_SIDE_SHADE_ON',
    hint: 'A/B: 0 puts the on-ball defender back on the old anchor (the ball itself), exactly as before the shade.',
  },
  {
    id: 'hoops.shadeOffsetM', label: 'Shade: how far to the ball side', def: 0.5, min: 0, max: 1.2, step: 0.05, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/core/BallSideShade.ts SHADE_OFFSET_M',
    hint: 'How far across the handler-to-rim line the on-ball defender sits toward the ball\'s side.',
  },
  {
    id: 'hoops.shadeHoldSec', label: 'Shade: hold after a cross', def: 0.22, min: 0, max: 0.6, step: 0.01, unit: 's', group: 'Hoops · defense',
    source: 'lib/babylon/core/BallSideShade.ts SHADE_REACT_SEC',
    hint: 'The beat: how long he stays on the old side after a cross thrown at him (the lane is open meanwhile).',
  },
  {
    id: 'hoops.shadeSlideMps', label: 'Shade: re-shift rate', def: 2.4, min: 0.5, max: 6.0, step: 0.1, unit: 'm/s', group: 'Hoops · defense',
    source: 'lib/babylon/core/BallSideShade.ts SHADE_SHIFT_MPS',
    hint: 'How fast his spot slides across to the new ball side once he goes (his feet keep their own accel and brake).',
  },
  {
    id: 'hoops.shadeDeadBandM', label: 'Shade: dead band', def: 0.08, min: 0, max: 0.3, step: 0.01, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/core/BallSideShade.ts SHADE_FLIP_M',
    hint: 'The ball must be this far over the line before he reads the other side (the dribble\'s sway never flips him).',
  },
  {
    id: 'hoops.shadeRangeM', label: 'Shade: cross range for the beat', def: 2.4, min: 0.5, max: 4.0, step: 0.05, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/core/BallSideShade.ts SHADE_RANGE_M',
    hint: 'Only a cross thrown inside this of him buys the hold; from further out he just goes.',
  },
  {
    id: 'hoops.shadeReseedM', label: 'Shade: fresh look after a jump of', def: 1.0, min: 0.3, max: 3.0, step: 0.05, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/core/BallSideShade.ts SHADE_RESEED_M',
    hint: 'A handler who moved this far between two reads (a check, a switch) is a new look: no beat, he is simply on the ball side.',
  },
  // lane/h3-handler (owner 2026-10-24: the #312 / #314 ports): the dribble at rest, the protect, the move ease ("Hoops · handle (rest)")
  // and the jump shot's hop ("Hoops · jump shot"). Defaults are the ported numbers; the 0/1 rows are each feature's A/B.
  {
    id: 'hoops.protectDribbleOn', label: 'Protect plays a dribble on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts PROTECT_DRIBBLE_ON',
    hint: 'A/B (#312): 1 = the protect at rest plays the idle dribble loop; 0 = the defender\'s stance (no ball arm), as before.',
  },
  {
    id: 'hoops.restBounceOn', label: 'Bounce on the clip at rest on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts REST_BOUNCE_ON',
    hint: 'A/B (#312): 1 = the rest tempo and the bounce locked to the clip hand; 0 = the loop at its capture pace, the bounce on its own clock.',
  },
  {
    id: 'hoops.restTempoIdle', label: 'Rest dribble tempo (× capture)', def: 1.2, min: 0.8, max: 1.8, step: 0.05, unit: '×', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts REST_TEMPO_IDLE',
    hint: 'How fast the idle dribble loop plays at rest (1.2 = 1.56 bounces a second).',
  },
  {
    id: 'hoops.restTempoProtect', label: 'Protect dribble tempo (× capture)', def: 1.45, min: 0.8, max: 2, step: 0.05, unit: '×', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts REST_TEMPO_PROTECT',
    hint: 'How fast the dribble plays in the protect: low and hard (1.45 = 1.88 bounces a second).',
  },
  {
    id: 'hoops.clipLockGain', label: 'Clip lock: pull', def: 3, min: 0, max: 6, step: 0.1, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts CLIP_LOCK_GAIN',
    hint: 'How hard the bounce is pulled onto the clip hand\'s tops (0 = it keeps its own clock).',
  },
  {
    id: 'hoops.clipLockHzMax', label: 'Clip lock: fastest bounce', def: 2.6, min: 1.5, max: 3.5, step: 0.05, unit: 'Hz', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts CLIP_LOCK_HZ_MAX',
    hint: 'The locked bounce never runs faster than this.',
  },
  {
    id: 'hoops.clipLockMaxMps', label: 'Clip lock: at rest under', def: 0.4, min: 0.1, max: 1, step: 0.05, unit: 'm/s', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts CLIP_LOCK_MAX_MPS',
    hint: 'The clip lock runs while the body moves slower than this.',
  },
  {
    id: 'hoops.eyesOnDefenderOn', label: 'Eyes on the defender on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/core/HoopsLook.ts EYES_ON_DEFENDER_ON',
    hint: 'A/B (#312): 1 = sizing him up, the eyes go to his chest (a glance at the rim now and then); 0 = the rim, as before.',
  },
  {
    id: 'hoops.readRangeM', label: 'Eyes: read a defender within', def: 3.5, min: 1.5, max: 6, step: 0.05, unit: 'm', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/core/HoopsLook.ts READ_RANGE_M',
    hint: 'A defender inside this (and between you and the rim) is read.',
  },
  {
    id: 'hoops.readSpeed01', label: 'Eyes: read at speed up to', def: 0.42, min: 0.1, max: 0.8, step: 0.01, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/core/HoopsLook.ts READ_SPEED01',
    hint: 'Moving faster than this (share of top speed) the eyes stay on the rim.',
  },
  {
    id: 'hoops.readGlanceEverySec', label: 'Eyes: rim glance every', def: 2.4, min: 0.8, max: 6, step: 0.1, unit: 's', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/core/HoopsLook.ts READ_GLANCE_EVERY_SEC',
    hint: 'How often the eyes flick to the rim while sizing him up.',
  },
  {
    id: 'hoops.readGlanceSec', label: 'Eyes: rim glance lasts', def: 0.55, min: 0, max: 1.5, step: 0.05, unit: 's', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/core/HoopsLook.ts READ_GLANCE_SEC',
    hint: 'How long that glance lasts (0 = never glances).',
  },
  {
    id: 'hoops.protectGuardOn', label: 'Protect guard on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts PROTECT_GUARD_ON',
    hint: 'A/B (#312): 1 = in the protect the bounce goes back by the hip and the off forearm comes across as a bar; 0 = as before.',
  },
  {
    id: 'hoops.guardBackM', label: 'Guard: bounce back by', def: 0.22, min: 0, max: 0.4, step: 0.01, unit: 'm', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts GUARD_BACK_M',
    hint: 'How far back beside the hip the protect\'s bounce goes.',
  },
  {
    id: 'hoops.guardOutM', label: 'Guard: bounce wider by', def: 0.06, min: 0, max: 0.2, step: 0.01, unit: 'm', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts GUARD_OUT_M',
    hint: 'How much wider the protect\'s bounce goes.',
  },
  {
    id: 'hoops.guardDropM', label: 'Guard: palm lower by', def: 0.06, min: 0, max: 0.15, step: 0.01, unit: 'm', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts GUARD_DROP_M',
    hint: 'How much lower the palm meets the ball in the protect.',
  },
  {
    id: 'hoops.guardSec', label: 'Guard: ease', def: 0.15, min: 0.02, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts GUARD_SEC',
    hint: 'How fast the guard comes on and goes off.',
  },
  {
    id: 'hoops.guardBarXM', label: 'Guard bar: across', def: 0.15, min: -0.1, max: 0.4, step: 0.01, unit: 'm', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts GUARD_BAR_X_M',
    hint: 'Where the off hand sits across the front (toward the ball side).',
  },
  {
    id: 'hoops.guardBarYM', label: 'Guard bar: height', def: 1.06, min: 0.8, max: 1.4, step: 0.01, unit: 'm', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts GUARD_BAR_Y_M',
    hint: 'How high the off hand\'s bar sits.',
  },
  {
    id: 'hoops.guardBarZM', label: 'Guard bar: forward', def: 0.34, min: 0.1, max: 0.6, step: 0.01, unit: 'm', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/RestDribble.ts GUARD_BAR_Z_M',
    hint: 'How far in front of the body the bar sits.',
  },
  {
    id: 'hoops.protectPostureOn', label: 'Protect posture on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/core/HoopsLook.ts PROTECT_POSTURE_ON',
    hint: 'A/B (#312): 1 = in the protect the chest turns side-on, the eyes hold him and the hips sink; 0 = the protect stance as before.',
  },
  {
    id: 'hoops.protectTurnDeg', label: 'Protect: chest turn off him', def: 50, min: 0, max: 80, step: 1, unit: '°', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/core/HoopsLook.ts PROTECT_TURN_DEG',
    hint: 'How far the chest turns off the defender toward the ball (the off shoulder into him).',
  },
  {
    id: 'hoops.protectEyes', label: 'Protect: eyes weight', def: 0.9, min: 0, max: 1, step: 0.05, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/core/HoopsLook.ts PROTECT_EYES',
    hint: 'How hard the head turns to the defender in the protect (was 0.6).',
  },
  {
    id: 'hoops.protectChestAim', label: 'Protect: chest aim weight', def: 0.8, min: 0, max: 1, step: 0.05, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/core/HoopsLook.ts PROTECT_CHEST_AIM',
    hint: 'How much of the side-on turn the chest takes (was 0).',
  },
  {
    id: 'hoops.protectSinkM', label: 'Protect: hips lower by', def: 0.06, min: 0, max: 0.15, step: 0.01, unit: 'm', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/ProtectSink.ts PROTECT_SINK_M',
    hint: 'How much lower the hips sit in the protect (the feet and hands stay put).',
  },
  {
    id: 'hoops.protectSinkSec', label: 'Protect: sink ease', def: 0.18, min: 0.05, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/ProtectSink.ts PROTECT_SINK_SEC',
    hint: 'How fast the protect\'s sink goes in and comes out.',
  },
  {
    id: 'hoops.moveEaseOn', label: 'Move hand-over ease on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/MoveEase.ts MOVE_EASE_ON',
    hint: 'A/B (#314): 1 = an arm cannot whip at a move\'s start or end (no entry pops); 0 = as before.',
  },
  {
    id: 'hoops.moveEaseSec', label: 'Move ease: hand-over window', def: 0.2, min: 0.05, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/MoveEase.ts MOVE_EASE_SEC',
    hint: 'How long the gentle limit holds at a move\'s start and end.',
  },
  {
    id: 'hoops.moveEaseRateDeg', label: 'Move ease: arm limit in the hand-over', def: 1000, min: 300, max: 3000, step: 50, unit: '°/s', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/MoveEase.ts MOVE_EASE_RATE_DEG',
    hint: 'The fastest an arm bone may turn in that window.',
  },
  {
    id: 'hoops.moveArmRateDeg', label: 'Move ease: arm limit mid-move', def: 1800, min: 600, max: 5000, step: 50, unit: '°/s', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/MoveEase.ts MOVE_ARM_RATE_DEG',
    hint: 'The fastest an arm bone may turn through the rest of a move.',
  },  {
    id: 'hoops.moveHandEaseOn', label: 'Moves: the hands ease too (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/MoveEase.ts MOVE_HAND_EASE_ON',
    hint: 'On: through a handle move no hand turns faster than the rate below from where it was drawn (the behind-the-back hand whip). Off: as before.',
  },
  {
    id: 'hoops.moveHandRateDeg', label: 'Moves: fastest a hand turns', def: 1800, min: 600, max: 4000, step: 100, unit: '°/s', group: 'Hoops · handle (rest)',
    source: 'lib/babylon/anim/MoveEase.ts MOVE_HAND_RATE_DEG',
    hint: 'With the hand ease on: how fast a hand may turn in a move.',
  },

  {
    id: 'hoops.jumperHopOn', label: 'Jumper hop timed to the release on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · jump shot',
    source: 'lib/babylon/core/JumperHop.ts JUMPER_HOP_ON',
    hint: 'A/B (#314, TUNED): 1 = the load on the floor, the apex at the release, ~0.5 s in the air; 0 = the old float (~0.9-1.0 s). Never moves the release timing.',
  },
  {
    id: 'hoops.jumperApexAfterReleaseSec', label: 'Jumper: apex after the release', def: 0.03, min: -0.1, max: 0.15, step: 0.01, unit: 's', group: 'Hoops · jump shot',
    source: 'lib/babylon/core/JumperHop.ts JUMPER_APEX_AFTER_RELEASE_SEC',
    hint: 'The top of the jump lands this long after the ball leaves (the body only; the release timing never moves).',
  },
  {
    id: 'hoops.jumperMinLoadSec', label: 'Jumper: least load on the floor', def: 0.08, min: 0, max: 0.25, step: 0.01, unit: 's', group: 'Hoops · jump shot',
    source: 'lib/babylon/core/JumperHop.ts JUMPER_MIN_LOAD_SEC',
    hint: 'The dip before take-off is at least this long.',
  },
  {
    id: 'hoops.jumperHangOn', label: 'Jumper hang on a late release on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · jump shot',
    source: 'lib/babylon/core/JumperHop.ts JUMPER_HANG_ON',
    hint: 'A/B (#314): 1 = held past the release frame, the shot hangs at the set point; 0 = the clip runs on and loops, as before.',
  },
  {
    id: 'hoops.jumperHangScale', label: 'Jumper: hang pace', def: 0.1, min: 0, max: 0.5, step: 0.01, unit: '×', group: 'Hoops · jump shot',
    source: 'lib/babylon/core/JumperHop.ts JUMPER_HANG_SCALE',
    hint: 'How slowly the held shot drifts once it hangs (0 = frozen).',
  },
  // lane/h3-aware (owner 2026-10-24: #313 / #315 ported): TUNED (new) unless the hint names a release value
  {
    id: 'hoops.offBallLookOn', label: 'Off-ball look on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/OffBallLook.ts OFF_BALL_LOOK_ON',
    hint: 'A/B: 0 is the release feed (the offence off the ball looks at the rim, every defender\'s chest on the job).',
  },
  {
    id: 'hoops.manGlanceEverySec', label: 'Off-ball D: a glance at his man every', def: 1.6, min: 0.4, max: 4, step: 0.1, unit: 's', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/OffBallLook.ts MAN_GLANCE_EVERY_SEC',
    hint: 'An off-ball defender watches the ball and checks his man this often.',
  },
  {
    id: 'hoops.manGlanceSec', label: 'Off-ball D: the glance lasts', def: 0.4, min: 0, max: 1.2, step: 0.05, unit: 's', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/OffBallLook.ts MAN_GLANCE_SEC',
    hint: 'How long the eyes stay on the man before they go back to the ball (0: never).',
  },
  {
    id: 'hoops.possessionSwapOn', label: 'Their ball: roles swap on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/PossessionSwap.ts POSSESSION_SWAP_ON',
    hint: 'A/B: 0 is release (my teammates run their offence on D; their men off the ball stand in the paint).',
  },
  {
    id: 'hoops.foeSpaceAngleK', label: 'Their ball: wing angle of their spacers', def: 0.3, min: 0, max: 0.5, step: 0.05, unit: '×π', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/PossessionSwap.ts FOE_SPACE_ANGLE_K',
    hint: 'Their men off the ball hold the wings at ± this share of π from the top (0: all at the top).',
  },
  {
    id: 'hoops.hasBallM', label: 'D: his man has the ball inside', def: 1.0, min: 0.6, max: 2.0, step: 0.1, unit: 'm', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/PossessionSwap.ts HAS_BALL_M',
    hint: 'Release 1.8: a screener beside the handler read as the handler and two defenders went to the ball.',
  },
  {
    id: 'hoops.defenseStanceOn', label: 'D stance raised on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/DefenseStance.ts DEFENSE_STANCE_ON',
    hint: 'A/B: 0 is release (the deep capture\'s near-kneel, the table\'s forward lean).',
  },
  {
    id: 'hoops.defenseRaiseM', label: 'D stance: hips raised by', def: 0.15, min: 0, max: 0.25, step: 0.01, unit: 'm', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/DefenseStance.ts DEFENSE_RAISE_M',
    hint: 'The standing stance and the box-out sit this much taller; the feet stay put.',
  },
  {
    id: 'hoops.raiseReach', label: 'D stance: leg reach cap', def: 0.97, min: 0.85, max: 1.0, step: 0.01, unit: '', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/DefenseStance.ts RAISE_REACH',
    hint: 'The raise stops where a leg would pass this share of its length (the knee keeps a bend).',
  },
  {
    id: 'hoops.stanceEaseSec', label: 'D stance: ease in / out', def: 0.18, min: 0.05, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/DefenseStance.ts STANCE_EASE_SEC',
    hint: 'How fast the raise comes on and goes off between the stance and a slide.',
  },
  {
    id: 'hoops.defendLeanDeg', label: 'D stance: lower-back lean', def: -6, min: -15, max: 15, step: 1, unit: '°', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/DefenseStance.ts DEFEND_LEAN_DEG',
    hint: 'The defend / slide windows\' lean with the stance on (release 10 / 8: + bends forward).',
  },
  {
    id: 'hoops.defendSpine1Deg', label: 'D stance: mid-back pitch', def: 2, min: -10, max: 12, step: 1, unit: '°', group: 'Hoops · 3v3 awareness',
    source: 'lib/babylon/core/DefenseStance.ts DEFEND_SPINE1_DEG',
    hint: 'The defend / slide windows\' Spine1 with the stance on (release 8).',
  },
  // lane/h3-aware (#315 H3e): my teammate with the ball — TUNED (new)
  {
    id: 'hoops.mateReadOn', label: 'Teammate reads with the ball on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · teammate',
    source: 'lib/babylon/modes/threevthreeMate.ts MATE_READ_ON',
    hint: 'A/B: 0 is release (he dribbles until you call for it; a 1 %-a-frame shot inside 3.5 m of the ring).',
  },
  {
    id: 'hoops.mateSettleSec', label: 'Teammate: a beat after the catch', def: 0.35, min: 0, max: 1, step: 0.05, unit: 's', group: 'Hoops · teammate',
    source: 'lib/babylon/modes/threevthreeMate.ts MATE_SETTLE_SEC',
    hint: 'He catches it before any read.',
  },
  {
    id: 'hoops.mateReadSec', label: 'Teammate: swing it on after', def: 0.9, min: 0.3, max: 2.5, step: 0.05, unit: 's', group: 'Hoops · teammate',
    source: 'lib/babylon/modes/threevthreeMate.ts MATE_READ_SEC',
    hint: 'With nothing on, he moves it to the open man (you first) this long after the catch.',
  },
  {
    id: 'hoops.mateHoldMaxSec', label: 'Teammate: holds it at most', def: 1.8, min: 0.6, max: 4, step: 0.1, unit: 's', group: 'Hoops · teammate',
    source: 'lib/babylon/modes/threevthreeMate.ts MATE_HOLD_MAX_SEC',
    hint: 'Then a look in range, else the swing.',
  },
  {
    id: 'hoops.mateShootRangeM', label: 'Teammate: shoots off the catch inside', def: 7.3, min: 3, max: 9, step: 0.1, unit: 'm', group: 'Hoops · teammate',
    source: 'lib/babylon/modes/threevthreeMate.ts MATE_SHOOT_RANGE_M',
    hint: 'Open (2.4 m from his nearest man) and inside this of the rim: the shot. The make rate is the ring\'s, unchanged.',
  },
  {
    id: 'hoops.mateDriveFromM', label: 'Teammate: drives a clear lane from', def: 8.5, min: 3, max: 11, step: 0.1, unit: 'm', group: 'Hoops · teammate',
    source: 'lib/babylon/modes/threevthreeMate.ts MATE_DRIVE_FROM_M',
    hint: 'Nobody on his line to the rim and inside this: he puts it on the floor.',
  },
  {
    id: 'hoops.mateFinishM', label: 'Teammate: finishes the drive at', def: 2.4, min: 1, max: 4, step: 0.1, unit: 'm', group: 'Hoops · teammate',
    source: 'lib/babylon/modes/threevthreeMate.ts MATE_FINISH_M',
    hint: 'The drive\'s shot goes up this close to the rim.',
  },
  {
    id: 'hoops.mateDriveMaxSec', label: 'Teammate: drive lasts at most', def: 1.6, min: 0.5, max: 3, step: 0.1, unit: 's', group: 'Hoops · teammate',
    source: 'lib/babylon/modes/threevthreeMate.ts MATE_DRIVE_MAX_SEC',
    hint: 'A drive that has not got there by now pulls up.',
  },
  {
    id: 'hoops.mateLaneM', label: 'Teammate: a clear lane is', def: 0.9, min: 0.3, max: 1.5, step: 0.05, unit: 'm', group: 'Hoops · teammate',
    source: 'lib/babylon/modes/threevthreeMate.ts MATE_LANE_M',
    hint: 'No defender within this of his line to the rim.',
  },
  // ── lane/hoops-def-tell (#273 T-A): the AI reach shows a tell before it resolves; the poke reads the ball (core/ReachTell) ──
  {
    id: 'hoops.aiReachTellOn', label: 'AI reach tell on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts AI_REACH_TELL_ON',
    hint: 'A/B: 0 puts the AI reach back exactly as before #273 (1v1: the steal intent in range is the strip, one roll; 3v3: the reach rolls on the frame it starts).',
  },
  {
    id: 'hoops.aiReachTellSec', label: 'AI reach: tell before it resolves', def: 0.25, min: 0, max: 0.6, step: 0.01, unit: 's', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts AI_REACH_TELL_SEC',
    hint: 'How long the AI reach shows (the reach beat) before it resolves: move the ball inside it and it misses.',
  },
  {
    id: 'hoops.aiReachStunSec', label: 'AI reach: stun after a miss', def: 0.35, min: 0, max: 1.0, step: 0.01, unit: 's', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts AI_REACH_STUN_SEC',
    hint: 'How long a defender whose reach missed is stuck (the lane his miss opens).',
  },
  {
    id: 'hoops.aiReachGate', label: 'AI reach: intent becomes a reach', def: 0.7, min: 0, max: 1, step: 0.01, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts AI_REACH_GATE',
    hint: 'Odds: the share of the AI\'s steal intents in range that become a reach (one reach per 1.2 s at most).',
  },
  {
    id: 'hoops.aiStealChance', label: 'AI reach: strip odds', def: 0.22, min: 0, max: 1, step: 0.01, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts AI_STEAL_CHANCE',
    hint: 'Odds: a reach the handler did not beat takes the ball this often.',
  },
  {
    id: 'hoops.aiStealOnBump', label: 'AI reach: strip odds on the bump', def: 0.6, min: 0, max: 1, step: 0.01, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts AI_STEAL_ON_BUMP',
    hint: 'Odds: the same, when the reach started inside the bump window (the ball out of the hand after body contact).',
  },
  {
    id: 'hoops.pokeReadOn', label: 'Poke reads the ball on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts POKE_READ_ON',
    hint: 'A/B: 0 puts the poke intent back exactly as before #273 (2 % × aggression a frame, inside 1.1 m of the defender\'s spot).',
  },
  {
    id: 'hoops.stealRatePerSec', label: 'Poke: intents per second × aggression', def: 1.2, min: 0, max: 4, step: 0.05, unit: '/s', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts STEAL_RATE_PER_SEC',
    hint: 'How often the on-ball AI wants the ball while it is in reach (the same at any frame rate).',
  },
  {
    id: 'hoops.pokeRangeM', label: 'Poke: reach to the ball', def: 1.2, min: 0.8, max: 2.0, step: 0.05, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts POKE_RANGE',
    hint: 'The ball (led by the handler\'s speed) must be inside this of the defender for a poke.',
  },
  {
    id: 'hoops.pokeLeadSec', label: 'Poke: lead on a moving ball', def: 0.1, min: 0, max: 0.4, step: 0.01, unit: 's', group: 'Hoops · defense',
    source: 'lib/babylon/core/ReachTell.ts POKE_LEAD_SEC',
    hint: 'The poke aims this far ahead of a moving ball (0 = at the ball).',
  },
  // ── hoops-p02 (1v1/3v3 ten-phase pass, phase 2 "defence is skill, not dice"): blocks, the contest, the AI strip, on-ball pressure ──
  {
    id: 'hoops.blockDiceOn', label: 'Blocks: dice (1) / hand meets ball (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts BLOCK_DICE_ON',
    hint: 'A/B: 1 puts today\'s block rolls back exactly (aiBlockChance, checkBlock\'s window, jumpSwats, goaltending with no touch).',
  },
  {
    id: 'hoops.blkShoulderM', label: 'Blocks: shoulder height', def: 1.55, min: 1.2, max: 1.9, step: 0.01, unit: 'm', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts SHOULDER_M',
    hint: 'The shoulder the reaching arm swings from, standing; it rides the contest jump.',
  },
  {
    id: 'hoops.blkArmM', label: 'Blocks: arm (shoulder to fingertips)', def: 0.85, min: 0.5, max: 1.2, step: 0.01, unit: 'm', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts ARM_M',
    hint: 'How far the hand gets from the shoulder. With the shoulder: the standing reach.',
  },
  {
    id: 'hoops.blkContactM', label: 'Blocks: ball meets hand within', def: 0.14, min: 0.05, max: 0.4, step: 0.01, unit: 'm', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts CONTACT_M',
    hint: 'The ball centre this close to the reach is a touch (the ball radius and a fingertip).',
  },
  {
    id: 'hoops.blkReleaseJumperM', label: 'Blocks: a jumper leaves the hand at', def: 2.6, min: 1.8, max: 3.2, step: 0.01, unit: 'm', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts RELEASE_JUMPER_M',
    hint: 'Above the shooter\'s feet. The block reads the ball from here when the drawn ball is still lower (the release fires before the arms are up).',
  },
  {
    id: 'hoops.blkReleaseLayupM', label: 'Blocks: a layup leaves the hand at', def: 2.5, min: 1.8, max: 3.3, step: 0.01, unit: 'm', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts RELEASE_LAYUP_M',
    hint: 'Above the shooter\'s feet, for a layup / reverse / scoop and the other finishes at the rim.',
  },
  {
    id: 'hoops.blkLookSec', label: 'Blocks: release flight a hand can meet', def: 0.25, min: 0.05, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts LOOK_SEC',
    hint: 'How much of a released shot\'s flight is read for a block.',
  },
  {
    id: 'hoops.aiBlockJumpChance', label: 'AI block: jumps at my gather this often', def: 0.45, min: 0, max: 1, step: 0.01, unit: '', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/core/HoopsDefense.ts AI_BLOCK_JUMP_CHANCE',
    hint: 'In range at my gather, the AI leaves the floor (timed to my release) this often; otherwise a hand up. His choice — the block is his hand on the ball.',
  },
  {
    id: 'hoops.aiBlockReactOn', label: 'AI block: wait out its reaction (1) / jump off the read (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts AI_BLOCK_REACT_ON',
    hint: '1: the AI\'s block jump never leaves before its tier\'s reaction (420 / 220 / 120 ms) after my gather — it then misses quick finishes.',
  },
  {
    id: 'hoops.aiBlockLeadSec', label: 'AI block: leaves the floor before the release', def: 0.25, min: 0, max: 0.6, step: 0.01, unit: 's', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts AI_BLOCK_LEAD_SEC',
    hint: 'The AI times its jump this long before the release it expects (the green). Never before its reaction lets it.',
  },
  {
    id: 'hoops.blkDeflectMps', label: 'Blocks: ball off the hand, speed', def: 2.4, min: 0.5, max: 6, step: 0.1, unit: 'm/s', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts DEFLECT_MPS',
    hint: 'How fast a blocked ball leaves along the line it was hit.',
  },
  {
    id: 'hoops.blkDeflectUpMps', label: 'Blocks: ball off the hand, lift', def: 1.4, min: 0, max: 4, step: 0.1, unit: 'm/s', group: 'Hoops · blocks (hand meets ball)',
    source: 'lib/babylon/hoops/blocks.ts DEFLECT_UP_MPS',
    hint: 'Up off a rising hand (a falling hand spikes it down a little).',
  },
  {
    id: 'hoops.oneContestOn', label: 'Contest: one model (1) / per shooter (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · contest',
    source: 'lib/babylon/hoops/contest.ts ONE_CONTEST_ON',
    hint: 'A/B: 0 puts each shooter\'s old contest formula back exactly.',
  },
  {
    id: 'hoops.contestRangeM', label: 'Contest: distance reaches 0 at', def: 2.6, min: 1.5, max: 4, step: 0.05, unit: 'm', group: 'Hoops · contest',
    source: 'lib/babylon/hoops/contest.ts CONTEST_RANGE_M',
    hint: 'Planar. Today: 2.2 on my jumper, 3.0 on theirs and my mates\'.',
  },
  {
    id: 'hoops.contestDistW', label: 'Contest: distance weight', def: 1, min: 0, max: 1.5, step: 0.05, unit: '', group: 'Hoops · contest',
    source: 'lib/babylon/hoops/contest.ts CONTEST_DIST_W',
    hint: 'How much the distance alone contests.',
  },
  {
    id: 'hoops.contestJump', label: 'Contest: a jump at its top adds', def: 0.32, min: 0, max: 0.6, step: 0.01, unit: '', group: 'Hoops · contest',
    source: 'lib/babylon/hoops/contest.ts JUMP_CONTEST',
    hint: 'Today a flat 0.3 for 0.7 s; now on the jump\'s curve.',
  },
  {
    id: 'hoops.contestJumpFloor', label: 'Contest: share at take-off / landing', def: 0.35, min: 0, max: 1, step: 0.05, unit: '', group: 'Hoops · contest',
    source: 'lib/babylon/hoops/contest.ts JUMP_CONTEST_FLOOR',
    hint: 'Of the jump\'s contest, what a jump just leaving or coming down adds.',
  },
  {
    id: 'hoops.contestCloseout', label: 'Contest: a full closeout adds', def: 0.1, min: 0, max: 0.3, step: 0.01, unit: '', group: 'Hoops · contest',
    source: 'lib/babylon/hoops/contest.ts CLOSEOUT_CONTEST',
    hint: 'A defender running AT the shooter (not past him) adds up to this.',
  },
  {
    id: 'hoops.contestCloseoutFullMps', label: 'Contest: full closeout speed', def: 3, min: 1, max: 6, step: 0.1, unit: 'm/s', group: 'Hoops · contest',
    source: 'lib/babylon/hoops/contest.ts CLOSEOUT_FULL_MPS',
    hint: 'Speed along the line to the shooter for the full closeout.',
  },
  {
    id: 'hoops.stealDiceOn', label: 'AI strip: dice (1) / hand on the ball (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/hoops/steals.ts STEAL_DICE_ON',
    hint: 'A/B: 1 puts today\'s strip rolls back exactly (0.22 a reach, 0.6 on the bump, 0.18 a bump strip).',
  },
  {
    id: 'hoops.myStripHandOn', label: 'My poke: also needs a hand on the ball (1) / the read alone (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/hoops/steals.ts MY_STRIP_HAND_ON',
    hint: 'On: my steal on a 1v1 or 3v3 handler lands only when my hand can get to his ball by the AI strip rule below (reach, his body shielding a ball in his far hand, the ball off the palm), on top of the read of when the ball is exposed; and a bump opens my strip window only when he ran into me, as the AI bump strip opens only when I run into him. Off: the read alone and any contact opening the window, as before.',
  },
  {
    id: 'hoops.stripReachM', label: 'AI strip: hand reaches the ball within', def: 1.2, min: 0.5, max: 1.5, step: 0.01, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/hoops/steals.ts STRIP_REACH_M',
    hint: 'Planar, the reacher to the ball, when his reach resolves.',
  },
  {
    id: 'hoops.stripShieldM', label: 'AI strip: handler body shields within', def: 0.25, min: 0, max: 0.6, step: 0.01, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/hoops/steals.ts STRIP_SHIELD_M',
    hint: 'A ball whose line to the reacher passes this close to the handler is behind his body.',
  },
  {
    id: 'hoops.stripBallMaxY', label: 'AI strip: ball off the palm below', def: 0.85, min: 0.3, max: 1.5, step: 0.01, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/hoops/steals.ts STRIP_BALL_MAX_Y',
    hint: 'Above this the ball is held at the top of the dribble (the bump window ignores it).',
  },
  {
    id: 'hoops.onBallCushionM', label: 'On-ball: most room on a moving handler', def: 1.35, min: 0, max: 4, step: 0.05, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/hoops/pressure.ts ONBALL_CUSHION_M',
    hint: 'The on-ball defender\'s cushion on a dribbler is capped at this. 0 = today\'s contain lever, uncapped.',
  },
  {
    id: 'hoops.onBallCushionPerMps', label: 'On-ball: more room per m/s of the handler', def: 0.3, min: 0, max: 0.8, step: 0.01, unit: 's', group: 'Hoops · defense',
    source: 'lib/babylon/hoops/pressure.ts ONBALL_CUSHION_PER_MPS',
    hint: 'The cushion grows by this × his speed: a sprint at the defender gets room to give ground in, a probing dribble gets pressure.',
  },
  // ── lane/hoops-def-tell (#273 T-C): two bodies never stand inside each other, and never pop apart (core/BodySeparation) ──
  {
    id: 'hoops.bodySepOn', label: 'Body separation on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/core/BodySeparation.ts BODY_SEP_ON',
    hint: 'A/B: 0 puts body contact back exactly as before #273 (1v1: the 0.38 capsule and the instant push; 3v3: the instant push). The 1v1 capsule is read when the mode loads: restart the run after changing it.',
  },
  {
    id: 'hoops.capsuleRadius1v1M', label: '1v1 body radius', def: 0.55, min: 0.3, max: 0.7, step: 0.01, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/core/BodySeparation.ts ONEVONE_CAPSULE_RADIUS',
    hint: 'Each 1v1 body\'s physics radius (× 2 = the closest the bodies stand). Read when the mode loads: restart the run after changing it.',
  },
  {
    id: 'hoops.bodyHardGapM', label: 'Separation: hard floor', def: 0.9, min: 0.6, max: 1.1, step: 0.01, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/core/BodySeparation.ts BODY_HARD_GAP',
    hint: 'Below this the bodies are put back to it at once (capped by the pop below); above it they ease apart.',
  },
  {
    id: 'hoops.sepPushMps', label: 'Separation: ease-apart speed', def: 2.4, min: 0.5, max: 6.0, step: 0.1, unit: 'm/s', group: 'Hoops · defense',
    source: 'lib/babylon/core/BodySeparation.ts SEP_PUSH_MPS',
    hint: 'How fast two touching bodies ease back to arm\'s length (per body).',
  },
  {
    id: 'hoops.sepDeadbandM', label: 'Separation: dead band', def: 0.01, min: 0, max: 0.1, step: 0.005, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/core/BodySeparation.ts SEP_DEADBAND',
    hint: 'No correction this close to the 1.10 m standoff (stops chatter).',
  },
  {
    id: 'hoops.sepPopMaxM', label: 'Separation: most in one frame', def: 0.1, min: 0.02, max: 0.3, step: 0.01, unit: 'm', group: 'Hoops · defense',
    source: 'lib/babylon/core/BodySeparation.ts SEP_POP_MAX',
    hint: 'The most separation moves a body in one frame, even from deep overlap.',
  },
  // ── lane/hoops-def-tell (#274 BLK-1): the block selector (core/HoopsBlocks). NOT IN PLAY until BLK-2 wires it (waits on T-B) ──
  {
    id: 'hoops.blkContestTMs', label: 'Block window: contest centre', def: -150, min: -300, max: 300, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_CONTEST_T_MS',
    hint: 'Not in play yet (BLK-2). Centre of any press window, ms against the release (− = before it).',
  },
  {
    id: 'hoops.blkContestHalfMs', label: 'Block window: contest half-width', def: 300, min: 10, max: 400, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_CONTEST_HALF_MS',
    hint: 'Not in play yet (BLK-2). Half the width of any press window (edges count as inside).',
  },
  {
    id: 'hoops.blkSwatTMs', label: 'Block window: swat centre', def: -120, min: -300, max: 300, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_SWAT_T_MS',
    hint: 'Not in play yet (BLK-2). Centre of the swat window, ms against the release (− = before it).',
  },
  {
    id: 'hoops.blkSwatHalfMs', label: 'Block window: swat half-width', def: 120, min: 10, max: 400, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_SWAT_HALF_MS',
    hint: 'Not in play yet (BLK-2). Half the width of the swat window (edges count as inside).',
  },
  {
    id: 'hoops.blkSpikeTMs', label: 'Block window: spike centre', def: -60, min: -300, max: 300, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_SPIKE_T_MS',
    hint: 'Not in play yet (BLK-2). Centre of the spike window, ms against the release (− = before it).',
  },
  {
    id: 'hoops.blkSpikeHalfMs', label: 'Block window: spike half-width', def: 80, min: 10, max: 400, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_SPIKE_HALF_MS',
    hint: 'Not in play yet (BLK-2). Half the width of the spike window (edges count as inside).',
  },
  {
    id: 'hoops.blkChaseTMs', label: 'Block window: chase centre', def: 40, min: -300, max: 300, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_CHASE_T_MS',
    hint: 'Not in play yet (BLK-2). Centre of the chase-down window, ms against the release (− = before it).',
  },
  {
    id: 'hoops.blkChaseHalfMs', label: 'Block window: chase half-width', def: 70, min: 10, max: 400, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_CHASE_HALF_MS',
    hint: 'Not in play yet (BLK-2). Half the width of the chase-down window (edges count as inside).',
  },
  {
    id: 'hoops.blkPinTMs', label: 'Block window: pin centre', def: 120, min: -300, max: 300, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_PIN_T_MS',
    hint: 'Not in play yet (BLK-2). Centre of the pin window, ms against the release (− = before it).',
  },
  {
    id: 'hoops.blkPinHalfMs', label: 'Block window: pin half-width', def: 60, min: 10, max: 400, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_PIN_HALF_MS',
    hint: 'Not in play yet (BLK-2). Half the width of the pin window (edges count as inside).',
  },
  {
    id: 'hoops.blkCatchTMs', label: 'Block window: catch centre', def: -40, min: -300, max: 300, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_CATCH_T_MS',
    hint: 'Not in play yet (BLK-2). Centre of the catch window, ms against the release (− = before it).',
  },
  {
    id: 'hoops.blkCatchHalfMs', label: 'Block window: catch half-width', def: 42, min: 10, max: 400, step: 1, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts BLK_CATCH_HALF_MS',
    hint: 'Not in play yet (BLK-2). Half the width of the catch window (edges count as inside).',
  },
  {
    id: 'hoops.blkHoldMs', label: 'Block: hold to catch', def: 220, min: 50, max: 500, step: 5, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts HOLD_MS',
    hint: 'Not in play yet (BLK-2). A press held at least this long at contact can be a catch.',
  },
  {
    id: 'hoops.blkCatchMeterFullMs', label: 'Block: catch meter full at', def: 320, min: 100, max: 800, step: 5, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts CATCH_METER_FULL_MS',
    hint: 'Not in play yet (BLK-2). The catch meter fills over this much hold.',
  },
  {
    id: 'hoops.blkSwatRangeLayupM', label: 'Block: swat range on a layup', def: 1.5, min: 0.8, max: 2.5, step: 0.05, unit: 'm', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts SWAT_RANGE_LAYUP',
    hint: 'Not in play yet (BLK-2). A swat needs the blocker this close to a layup (today\'s BLOCK_RANGE).',
  },
  {
    id: 'hoops.blkSwatRangeJumperM', label: 'Block: swat range on a jumper', def: 1.2, min: 0.6, max: 2.0, step: 0.05, unit: 'm', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts SWAT_RANGE_JUMPER',
    hint: 'Not in play yet (BLK-2). A swat needs the blocker this close to a jumper.',
  },
  {
    id: 'hoops.blkCatchMaxAngleDeg', label: 'Block: catch, most off square', def: 35, min: 5, max: 90, step: 1, unit: '°', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts CATCH_MAX_ANGLE',
    hint: 'Not in play yet (BLK-2). A catch needs the blocker this square to the shot.',
  },
  {
    id: 'hoops.blkCatchMaxDistM', label: 'Block: catch, furthest', def: 1.1, min: 0.6, max: 2.0, step: 0.05, unit: 'm', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts CATCH_MAX_DIST',
    hint: 'Not in play yet (BLK-2). A catch needs the blocker this close.',
  },
  {
    id: 'hoops.blkSpikeMaxAngleDeg', label: 'Block: spike, most off square', def: 30, min: 5, max: 90, step: 1, unit: '°', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts SPIKE_MAX_ANGLE',
    hint: 'Not in play yet (BLK-2). A spike needs the blocker this square to a rising ball.',
  },
  {
    id: 'hoops.blkPinGlassMaxM', label: 'Block: pin, ball off the glass', def: 0.9, min: 0.2, max: 2.0, step: 0.05, unit: 'm', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts PIN_GLASS_MAX',
    hint: 'Not in play yet (BLK-2). A pin needs the ball this close to the glass.',
  },
  {
    id: 'hoops.blkFoulAngleDeg', label: 'Block foul: wide angle past', def: 60, min: 20, max: 120, step: 1, unit: '°', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts FOUL_BAD_ANGLE_DEG',
    hint: 'Not in play yet (BLK-2). A block from further off square than this, in front, risks the foul below.',
  },
  {
    id: 'hoops.blkFoulAnglePct', label: 'Block foul: odds at a wide angle', def: 0.25, min: 0, max: 1, step: 0.01, unit: '', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts FOUL_BAD_ANGLE_PCT',
    hint: 'Not in play yet (BLK-2). Odds: a wide-angle block is a shooting foul this often.',
  },
  {
    id: 'hoops.blkFoulHardGapPct', label: 'Block foul: odds through the body', def: 0.5, min: 0, max: 1, step: 0.01, unit: '', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts FOUL_HARD_GAP_PCT',
    hint: 'Not in play yet (BLK-2). Odds: a block with the bodies inside the hard floor (0.90 m) is a foul this often.',
  },
  {
    id: 'hoops.blkFoulStandoffPct', label: 'Block foul: odds body on body', def: 0.15, min: 0, max: 1, step: 0.01, unit: '', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts FOUL_STANDOFF_PCT',
    hint: 'Not in play yet (BLK-2). Odds: a block with the bodies inside 1.10 m is a foul this often.',
  },
  {
    id: 'hoops.blkFoulLateMarginMs', label: 'Block foul: late-press margin', def: 100, min: 0, max: 300, step: 5, unit: 'ms', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts FOUL_LATE_MARGIN_MS',
    hint: 'Not in play yet (BLK-2). A press this far past the swat window\'s end (still in the release) is a late press.',
  },
  {
    id: 'hoops.blkFoulLatePct', label: 'Block foul: odds on a late press', def: 0.35, min: 0, max: 1, step: 0.01, unit: '', group: 'Hoops · blocks',
    source: 'lib/babylon/core/HoopsBlocks.ts FOUL_LATE_PCT',
    hint: 'Not in play yet (BLK-2). Odds: a late press that makes contact is a foul this often.',
  },
  // ── hoops-reverse (#311's H3a, ported): the ball handler's stick (core/HoopsStick). hoops-p01 (controls that answer): five defaults are
  //    the 1v1 / 3v3 handler's TUNED ones (H3a's own numbers — jogTau, jogAccel, loadScale, the two stops) and three rows are new; the dunk
  //    approach (GEARS_HOOPS) keeps the release values unless a knob is dialled. RELEASE_STICK_PRESET is the release stick in one paste. ──
  {
    id: 'hoops.jogTau', label: 'Jog: lag to top speed', def: 0.1, min: 0.05, max: 0.4, step: 0.01, unit: 's', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_JOG_TAU',
    hint: 'How quickly a pushed stick reaches jog speed (lower = snappier). TUNED 0.17 → 0.10 (H3a\'s); release 0.17.',
  },
  {
    id: 'hoops.sprintTau', label: 'Sprint: lag to top speed', def: 0.15, min: 0.05, max: 0.4, step: 0.01, unit: 's', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_SPRINT_TAU',
    hint: 'How quickly the turbo reaches sprint speed (lower = snappier). H3a: 0.10.',
  },
  {
    id: 'hoops.jogAccel', label: 'Jog: acceleration cap', def: 22, min: 5, max: 40, step: 1, unit: 'm/s²', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_JOG_ACCEL',
    hint: 'The most the handler gains per second toward a jog. TUNED 15 → 22 (H3a\'s); release 15.',
  },
  {
    id: 'hoops.sprintAccel', label: 'Sprint: acceleration cap', def: 24, min: 5, max: 40, step: 1, unit: 'm/s²', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_SPRINT_ACCEL',
    hint: 'The most the handler gains per second toward a sprint. H3a: 26.',
  },
  {
    id: 'hoops.loadScale', label: 'First step: load', def: 0.7, min: 0.2, max: 1, step: 0.05, unit: '', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_LOAD_SCALE',
    hint: 'Share of the acceleration on the first step from a standstill (1 = no loaded step). TUNED 0.45 → 0.7 (H3a\'s); release 0.45.',
  },
  {
    id: 'hoops.gearDownDecel', label: 'Off the turbo: ease-down', def: 9, min: 3, max: 30, step: 1, unit: 'm/s²', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_GEAR_DOWN_DECEL',
    hint: 'How fast the speed eases down when the turbo is let go with the stick held. H3a: 12.',
  },
  {
    id: 'hoops.stopDecelLow', label: 'Stop: brake from a walk', def: 32, min: 8, max: 60, step: 1, unit: 'm/s²', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_STOP_DECEL_LOW',
    hint: 'The brake when the stick is released at a walk. TUNED 22 → 32 (H3a\'s); release 22.',
  },
  {
    id: 'hoops.stopDecelHigh', label: 'Stop: brake from a sprint', def: 26, min: 5, max: 60, step: 1, unit: 'm/s²', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_STOP_DECEL_HIGH',
    hint: 'The brake when the stick is released at top speed (lower = a longer slide). TUNED 11 → 26 (H3a\'s); release 11 (a sprint slid 1.4 m).',
  },
  {
    id: 'hoops.plantDecel', label: 'Plant: bleed on a hard cut', def: 47.6, min: 10, max: 80, step: 0.2, unit: 'm/s²', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_PLANT_DECEL',
    hint: 'How hard the plant bleeds speed on a cut of over ~110° at pace. H3a: 34.',
  },
  {
    id: 'hoops.handlerTurnDeg', label: 'Handler: turn rate', def: 540, min: 270, max: 1080, step: 10, unit: '°/s', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_HANDLER_TURN_DEG',
    hint: 'How fast the run of the ball handler turns toward the stick (slower near top speed). H3a: 720.',
  },
  {
    id: 'hoops.turnTrueArc', label: 'Turn: true arc (1) / lerp (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_TURN_TRUE_ARC',
    hint: '1 = a turn rotates at the full turn rate (on since 2026-11-17); 0 = the old steer, which turns wide angles slower.',
  },
  {
    id: 'hoops.kickSec', label: 'Turbo kick: spread over', def: 0.1, min: 0, max: 0.3, step: 0.01, unit: 's', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_KICK_SEC',
    hint: 'The kick of a turbo press is added over this long (0.1 since 2026-11-17; 0 = all in one frame, the old kick).',
  },
  {
    id: 'hoops.cutSec', label: 'Cut cost: paid over', def: 0.08, min: 0, max: 0.3, step: 0.01, unit: 's', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_CUT_SEC',
    hint: 'The speed a cut costs is paid over this long (0.08 since 2026-11-17; 0 = in one frame, the old cut).',
  },
  {
    id: 'hoops.jerk', label: 'Smoothing: jerk limit', def: 0, min: 0, max: 2000, step: 50, unit: 'm/s³', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_JERK',
    hint: 'The most the acceleration can change per second: no one-frame flip from push to brake (0 = off, as shipped). H3a: 900.',
  },
  {
    id: 'hoops.reverseDeg', label: 'Reversal: from this angle', def: 135, min: 90, max: 180, step: 5, unit: '°', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_REVERSE_DEG',
    hint: 'A stick this far round from the run is a reversal: brake through zero, then go the new way (the fix; 180 = an exact pull-back only).',
  },
  {
    id: 'hoops.reverseDecel', label: 'Reversal: brake', def: 47.6, min: 10, max: 80, step: 0.2, unit: 'm/s²', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_REVERSE_DECEL',
    hint: 'How hard a reversal brakes through zero after the plant. H3a: 34.',
  },
  {
    id: 'hoops.retreatSpeedK', label: 'Retreat: share of jog speed', def: 0.7, min: 0.3, max: 1, step: 0.05, unit: '', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_RETREAT_SPEED_K',
    hint: 'The backpedal (the stick held against the facing) tops out at this share of a jog. Forward runs, sprints and slides never. 1 = no cap.',
  },
  // lane/move-feel-2 (new, owner 2026-11-17): a held stick keeps the court frame it was pushed in (core/StickFrame)
  {
    id: 'hoops.stickFrameHold', label: 'Stick: held stick runs a straight line (1) / turns with the camera (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · movement',
    source: 'lib/babylon/core/StickFrame.ts HOOPS_STICK_FRAME_HOLD',
    hint: '1v1 and 3v3. 1 = the direction a held stick points on the court stays put while the camera swings round the rim. 0 = the old stick, read against the live camera every frame (a held stick bent the run 30 to 43 degrees a second).',
  },
  // lane/move-feel-2 (new, owner 2026-11-17): the floating MOVE stick on the hoops touch deck (lib/babylon/ui/floatStick)
  {
    id: 'touch.floatStick', label: 'Phone: floating move stick (1) / fixed (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · movement',
    source: 'lib/babylon/ui/floatStick.ts TOUCH_FLOAT_STICK',
    hint: '1v1 and 3v3 on a touch screen. 1 = the stick appears under the thumb, 1.5 times the old size, a 10 percent dead zone. 0 = the old fixed 96 px stick.',
  },
  {
    id: 'touch.dpadTapOn', label: 'Phone: d-pad arrows a 44 px tap (1) / 24 px (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · movement',
    source: 'lib/babylon/ui/dpadTap.ts TOUCH_DPAD_TAP_ON',
    hint: 'Every mode on a touch screen. 1 = each d-pad arrow is at least 44 px as drawn: a row of four on an upright phone, a bigger cross sideways. 0 = the old 24 px cross.',
  },
  // lane/move-feel (new, 2026-11-12): the walk / jog line eased (0 = the step as shipped) — GEARS_HANDLER only (the dunk run-up never reads it)
  {
    id: 'hoops.gearBlendBand', label: 'Stick: walk to jog blend', def: 0.2, min: 0, max: 0.4, step: 0.05, unit: '', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_GEAR_BLEND_BAND',
    hint: 'Past the walk line the jog starts at 85 % of its top: a thumb near the line surges 2.4 to 3.7 m/s. This eases it over this much more stick (0.2 since 2026-11-17). 0 = the old step.',
  },
  {
    id: 'hoops.stickSprintFallback', label: 'Stick: full push sprints until TURBO is touched (1) / never (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_STICK_SPRINT_FALLBACK',
    hint: 'Before 2026-11-17 (1), a stick past 0.85 is the turbo until a trigger or the TURBO pad has been used once; then the same push jogs. 0 (since 2026-11-17) = the turbo is the button only.',
  },
  // hoops-p01 (new): the ball handler's answers — GEARS_HANDLER only (the dunk approach never reads them)
  {
    id: 'hoops.firstStepMps', label: 'First step: the answer to the press', def: 0.3, min: 0, max: 1.5, step: 0.05, unit: 'm/s', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_FIRST_STEP_MPS',
    hint: 'A stick pushed from a standstill starts the body at this speed on the press\'s own frame, then the ramp. 0 = none (release).',
  },
  {
    id: 'hoops.reversePlantHold', label: 'Reversal: plant holds the old line (1) / brakes through (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_REVERSE_PLANT_HOLD',
    hint: '1 = release: a stick thrown back at pace keeps sliding the old way for the plant (0.12 s) before it brakes. 0 = the plant brakes straight through zero.',
  },
  {
    id: 'hoops.reverseLaunchSec', label: 'Reversal: push-off launch', def: 0.2, min: 0, max: 0.6, step: 0.05, unit: 's', group: 'Hoops · movement',
    source: 'lib/babylon/core/HoopsStick.ts HANDLER_REVERSE_LAUNCH_SEC',
    hint: 'Out of a reversal the first step the new way is a launch (no loaded step, a move\'s boost) for this long. 0 = a loaded step (release).',
  },
  // ── hoops-overtime (NB-3): a 3v3 level at the horn is sudden-death overtime on its own clock (modes/threevthreeOvertime) ──
  {
    id: 'hoops.overtime3v3Sec', label: 'Overtime clock 3v3', def: 30, min: 10, max: 90, step: 5, unit: 's', group: 'Hoops · rules',
    source: 'lib/babylon/modes/threevthreeOvertime.ts OVERTIME_3V3_SEC',
    hint: 'A 3v3 tied at the horn plays sudden death on this clock: the next bucket wins; still level when it runs out, another overtime.',
  },
  // ── hoops-shot-content (hoops round 2): the free-throw trip's beats and the bank's look (presentation; no window, no odds) ──
  {
    id: 'hoops.ftSetupSec', label: 'Free throw: whistle to the line', def: 0.9, min: 0.3, max: 2.0, step: 0.05, unit: 's', group: 'Hoops · shooting',
    source: 'lib/babylon/core/FreeThrows.ts FT_SETUP_SEC',
    hint: 'The dead-ball setup: the cut to the shooter on the stripe before the routine starts.',
  },
  {
    id: 'hoops.ftRoutineSec', label: 'Free throw: routine', def: 1.2, min: 0.4, max: 3.0, step: 0.05, unit: 's', group: 'Hoops · shooting',
    source: 'lib/babylon/core/FreeThrows.ts FT_ROUTINE_SEC',
    hint: 'The dribbles at the stripe before the ball comes up to the set.',
  },
  {
    id: 'hoops.ftSetSec', label: 'Free throw: the set', def: 0.3, min: 0.1, max: 1.0, step: 0.05, unit: 's', group: 'Hoops · shooting',
    source: 'lib/babylon/core/FreeThrows.ts FT_SET_SEC',
    hint: 'The ball up to the set before the line meter can start (a press during it waits).',
  },
  {
    id: 'hoops.ftResultSec', label: 'Free throw: result shown', def: 1.1, min: 0.4, max: 2.5, step: 0.05, unit: 's', group: 'Hoops · shooting',
    source: 'lib/babylon/core/FreeThrows.ts FT_RESULT_SEC',
    hint: 'How long a free throw\'s make or miss is shown before the next one (or the end of the trip).',
  },
  {
    id: 'hoops.ftDistNarrow01', label: 'Free throw: jumper narrowing at the line', def: 0, min: 0, max: 1, step: 0.05, unit: '', group: 'Hoops · shooting',
    source: 'lib/babylon/core/FreeThrows.ts FT_DIST_NARROW_01',
    hint: 'Share of a jumper\'s distance narrowing the line\'s green takes: 0 = the full open window (±65 ms, owner 2026-10-24), 1 = a jumper from 4.19 m (±59 ms).',
  },
  {
    id: 'hoops.bankSetDeg', label: 'Bank: angled set', def: 12, min: 0, max: 25, step: 1, unit: '°', group: 'Hoops · shooting',
    source: 'lib/babylon/hoops/shotLooks.ts BANK_SET_DEG',
    hint: 'How far the shooter turns toward the glass while R1 "called glass" is held in the bank band (look only; the ball\'s route is unchanged).',
  },
  {
    id: 'hoops.bankGlanceMs', label: 'Bank: glance at the glass', def: 1100, min: 300, max: 2500, step: 50, unit: 'ms', group: 'Hoops · shooting',
    source: 'lib/babylon/hoops/shotLooks.ts BANK_GLANCE_MS',
    hint: 'How long the eyes stay on the square after the set and the release of a called bank.',
  },
  // ── tiebreak-cam (2026-10-23): Tennis and its tiebreak variant, a phone held upright only ──
  {
    id: 'tennis.portraitHeroMargin', label: 'Upright: keep the player this far in', def: 0.15, min: 0.05, max: 0.35, step: 0.01, unit: '', group: 'Tennis · camera',
    source: 'lib/babylon/modes/netPortraitCam.ts PORTRAIT_HERO_MARGIN',
    hint: 'Share of the frame width kept between the player and each side edge; the camera turns only when he would come closer. Wide screens never.',
  },  // ── dunk-flagship (owner playtest 2026-10-27: "smoother movement, better lobs") ──
  {
    id: 'dunk.runwayStrideScale', label: 'Run-up: stride length', def: 1.1, min: 0.8, max: 1.4, step: 0.01, unit: '×', group: 'Dunk · run-up',
    source: 'lib/babylon/core/DunkFlagship.ts RUNWAY_STRIDE_SCALE',
    hint: 'The run-up\'s legs are paced to the run at 1.1 (default since 2026-11-10; it was 1, which still restores the old pace). Higher = slower, longer steps for the same speed (feet slide forward); lower = quicker steps (feet slide back).',
  },
  {
    id: 'dunk.glassClearOn', label: 'Off-glass lob on the run: met at 0.62 s, as before (0) / on the first beat whose flight goes over the front of the iron (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Dunk · lobs',
    source: 'lib/babylon/core/DunkLob.ts GLASS_CLEAR_ON',
    hint: 'Thrown from the last metre of the run, the ball had 0.59 s to reach the board and come back, met the board at about 3.1 m and hit the front of the ring on the way up. With 1 the catch comes up to 0.18 s later, only as late as it takes to clear the iron. A throw that cleared it already is not touched. The slam window stays where it is.',
  },
  {
    id: 'dunk.oopLobFlightSec', label: 'Alley-oop: lob time in the air', def: 1.0, min: 0.5, max: 1.6, step: 0.05, unit: 's', group: 'Dunk · lobs',
    source: 'lib/babylon/core/DunkFlagship.ts OOP_LOB_FLIGHT_SEC',
    hint: 'How long the passer\'s lob hangs, release to the catch. Longer = a higher, slower arc thrown earlier in your run.',
  },
  {
    id: 'dunk.oopLateCatchClipT', label: 'Alley-oop: catch beat when you jump early', def: 0.8, min: 0.6, max: 1.0, step: 0.05, unit: 's', group: 'Dunk · lobs',
    source: 'lib/babylon/core/DunkFlagship.ts OOP_LATE_CATCH_CLIP_T',
    hint: 'If you leave the floor before the passer has thrown, he lobs it as you jump and you catch it this far into your flight. Later = a higher drop into your hand, less time before the slam.',
  },
  {
    id: 'dunk.slamHitStopBigMs', label: 'Slam: freeze on a perfect flush', def: 100, min: 70, max: 160, step: 5, unit: 'ms', group: 'Dunk · slam',
    source: 'lib/babylon/core/DunkFlagship.ts SLAM_HITSTOP_BIG_MS',
    hint: 'How long the game holds on the iron for a perfect slam. An ordinary make stays at 70 ms; cleaner slams grow toward this.',
  },
  {
    id: 'dunk.preloadSet', label: 'Load the contest before dunk 1 on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Dunk · loading',
    source: 'lib/babylon/modes/dunkContestDefer.ts DUNK_PRELOAD_SET_ON',
    hint: 'On: the rival and the five boardwalk onlookers load and set up, and the landing and replay shaders compile, while the contest intro plays. The first run waits for them (20 s at most). Off: they load between rounds. Read when the dunk loads.',
  },
  {
    id: 'dunk.slamShakeBig', label: 'Slam: shake on a perfect flush', def: 0.18, min: 0.12, max: 0.3, step: 0.01, unit: '', group: 'Dunk · slam',
    source: 'lib/babylon/core/DunkFlagship.ts SLAM_SHAKE_BIG',
    hint: 'Camera shake for a perfect slam. An ordinary make stays at 0.12. Reduced motion turns shake off.',
  },
  {
    id: 'dunk.landLeadSec', label: 'Landing: absorb starts before touchdown', def: 0, min: 0, max: 0.25, step: 0.01, unit: 's', group: 'Dunk · landing',
    source: 'lib/babylon/core/DunkFlagship.ts LAND_LEAD_SEC',
    hint: 'How early the landing crouch fades in while you fall. 0 = on touchdown (as shipped). Measured: earlier makes the hips arrive faster into the same short crouch.',
  },
  {
    id: 'dunk.realJumpPersonal', label: 'Body dunk: your verified jump is a full take-off', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Dunk · body',
    source: 'lib/babylon/core/DunkFlagship.ts REAL_JUMP_PERSONAL',
    hint: 'Off (as shipped): a 0.70 m jump fills the take-off. On: your own verified best jump (a saved Quick Screen, verified adult accounts only) fills it.',
  },
  {
    id: 'dunk.slamVariants', label: 'Slam: stick back = REVERSE, stick up = TWO-HAND POWER', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Dunk · finishes',
    source: 'lib/babylon/core/DunkSlamVariant.ts SLAM_VARIANTS_ON',
    hint: 'On (default since 2026-11-10): the left stick held at the A press inside the slam window calls the finish — back a REVERSE (the back to the iron), up a TWO-HAND POWER — named on the card. Off: the slam is the flush the flight carries, as before. Never in staked, ranked or challenge play. The air tricks (d-pad + button) are unchanged.',
  },
  {
    id: 'dunk.finishOverRing', label: 'Finish: the hand carries the ball over the ring', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Dunk · finishes',
    source: 'lib/babylon/core/DunkOverRing.ts FINISH_OVER_RING',
    hint: 'On (default since 2026-11-10): the body carries the ball over the ring and the hand brings it down inside, so it is let go over the hole. Off: the ball meets the front of the rim and the flush carries it in, as before. Never in staked, ranked or challenge play.',
  },
  {
    id: 'dunk.slamPower', label: 'Slam: stick up = TWO-HAND POWER', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Dunk · finishes',
    source: 'lib/babylon/core/DunkSlamVariant.ts SLAM_POWER_ON',
    hint: 'The TWO-HAND POWER on its own (with the slam variants on). Off: the stick up calls nothing; the REVERSE is unchanged.',
  },
  {
    id: 'dunk.sweptContactOn', label: 'Slam: a ball that drops past the iron between two frames was missed, as it was (0) / counts (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Dunk · finishes',
    source: 'lib/babylon/core/DunkContact.ts SWEPT_CONTACT_ON',
    hint: 'A clean slam could be called SHORT OF THE IRON with the ball in the net, more often on a slow phone. The same radius, the same height and the same press window; only the way between two frames is looked at too.',
  },
  {
    id: 'dunk.twoHandUpOn', label: 'Slam: TWO-HAND POWER, the second hand leaves the ball before the iron, as it was (0) / stays on it with the stick up (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Dunk · finishes',
    source: 'lib/babylon/core/DunkSlamVariant.ts TWO_HAND_UP_ON',
    hint: 'Hold the stick up on the way to the ring: the free hand stays beside the ball from half a second into the jump until it is through. Let the stick go before the slam and the hand comes off again: the press still decides the finish. The ball, the window and the score are the same.',
  },
  {
    id: 'dunk.landAbsorbDeep', label: 'Landing: deep absorb', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Dunk · landing',
    source: 'lib/babylon/core/DunkFlagship.ts LAND_ABSORB_DEEP',
    hint: 'On (default since 2026-11-10): the knees take about 25 cm of the landing in about 0.12 s. Off: the shallower landing as before.',
  },  // ── hoops-round2 (HOP-02, owner 2026-10-20): the AI defenders react late by difficulty (hoops/reaction; never in ranked / staked) ──
  {
    id: 'hoops.aiReactRookieMs', label: 'AI reaction: ROOKIE', def: 420, min: 0, max: 800, step: 10, unit: 'ms', group: 'Hoops · AI reaction',
    source: 'lib/babylon/hoops/reaction.ts AI_REACT_ROOKIE_MS',
    hint: 'How late a ROOKIE defender sees a change of direction (a cross, a stop, a reversal); a straight run is tracked with no lag.',
  },
  {
    id: 'hoops.aiReactProMs', label: 'AI reaction: PRO', def: 220, min: 0, max: 800, step: 10, unit: 'ms', group: 'Hoops · AI reaction',
    source: 'lib/babylon/hoops/reaction.ts AI_REACT_PRO_MS',
    hint: 'How late a PRO defender sees a change of direction. Staked and head-to-head runs always play PRO at this default.',
  },
  {
    id: 'hoops.aiReactEliteMs', label: 'AI reaction: ELITE', def: 120, min: 0, max: 800, step: 10, unit: 'ms', group: 'Hoops · AI reaction',
    source: 'lib/babylon/hoops/reaction.ts AI_REACT_ELITE_MS',
    hint: 'How late an ELITE defender sees a change of direction.',
  },
  // ── hoops-round2 (HOP-03, owner 2026-10-20): 3v3 team defence, the switch on a screen and the double team (hoops/teamDefense) ──
  {
    id: 'hoops.doubleTeamOn', label: 'Double team (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · team defense',
    source: 'lib/babylon/hoops/teamDefense.ts DOUBLE_TEAM_ON',
    hint: '1: a ball held deep in the paint draws a second defender. 0: one man on the ball, as before (an A/B).',
  },
  {
    id: 'hoops.doublePaintM', label: 'Double: ball this close to the rim', def: 3.0, min: 1.5, max: 5.0, step: 0.1, unit: 'm', group: 'Hoops · team defense',
    source: 'lib/babylon/hoops/teamDefense.ts DOUBLE_PAINT_M',
    hint: 'The ball inside this of the rim starts the double clock.',
  },
  {
    id: 'hoops.doubleAfterSec', label: 'Double: after this long there', def: 0.45, min: 0.1, max: 2.0, step: 0.05, unit: 's', group: 'Hoops · team defense',
    source: 'lib/babylon/hoops/teamDefense.ts DOUBLE_AFTER_SEC',
    hint: 'How long the ball stays deep before the help comes.',
  },
  {
    id: 'hoops.doubleMaxSec', label: 'Double: lasts at most', def: 2.0, min: 0.5, max: 5.0, step: 0.1, unit: 's', group: 'Hoops · team defense',
    source: 'lib/babylon/hoops/teamDefense.ts DOUBLE_MAX_SEC',
    hint: 'The doubler goes back to his man after this, if the ball has not been passed.',
  },
  {
    id: 'hoops.doubleCooldownSec', label: 'Double: none again for', def: 4.0, min: 0, max: 10, step: 0.5, unit: 's', group: 'Hoops · team defense',
    source: 'lib/babylon/hoops/teamDefense.ts DOUBLE_COOLDOWN_SEC',
    hint: 'No new double for this long after one ends.',
  },
  {
    id: 'hoops.switchOnScreenOn', label: 'Switch on a screen (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · team defense',
    source: 'lib/babylon/hoops/teamDefense.ts SWITCH_ON_SCREEN_ON',
    hint: '1: a pick on the ball defender makes the screener\'s man take the ball. 0: he fights through, as before (an A/B).',
  },
  {
    id: 'hoops.switchHelpM', label: 'Switch: the helper this close', def: 2.6, min: 1.0, max: 4.0, step: 0.1, unit: 'm', group: 'Hoops · team defense',
    source: 'lib/babylon/hoops/teamDefense.ts SWITCH_HELP_M',
    hint: 'The screener\'s defender switches onto the ball only from this close to the handler.',
  },
  {
    id: 'hoops.switchCooldownSec', label: 'Switch: one per', def: 1.5, min: 0.3, max: 5.0, step: 0.1, unit: 's', group: 'Hoops · team defense',
    source: 'lib/babylon/hoops/teamDefense.ts SWITCH_COOLDOWN_SEC',
    hint: 'No two switches closer together than this.',
  },
  // ── hoops-round2 (HOP-04, owner 2026-10-20): hand-checks (too many = a foul) and the contact poses (hoops/handCheck, hoops/contactPoses) ──
  {
    id: 'hoops.handCheckOn', label: 'Hand-checks (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · contact',
    source: 'lib/babylon/hoops/handCheck.ts HAND_CHECK_ON',
    hint: '1: the on-ball defender\'s forearm on the hip is counted, and too many is a foul. 0: nothing counted or drawn (an A/B).',
  },
  {
    id: 'hoops.handCheckReachOverM', label: 'Hand-check: reach past the hard gap', def: 0.15, min: 0, max: 0.5, step: 0.01, unit: 'm', group: 'Hoops · contact',
    source: 'lib/babylon/hoops/handCheck.ts HAND_CHECK_REACH_OVER_M',
    hint: 'The forearm is on the hip inside the bodies\' hard gap (BODY_STANDOFF, unchanged) plus this.',
  },
  {
    id: 'hoops.handCheckGapSec', label: 'Hand-check: off this long to count again', def: 0.3, min: 0.05, max: 1.5, step: 0.05, unit: 's', group: 'Hoops · contact',
    source: 'lib/babylon/hoops/handCheck.ts HAND_CHECK_GAP_SEC',
    hint: 'A hand that comes back sooner is the same touch.',
  },
  {
    id: 'hoops.handCheckFoulCount', label: 'Hand-check: touches that foul', def: 4, min: 2, max: 10, step: 1, unit: '', group: 'Hoops · contact',
    source: 'lib/babylon/hoops/handCheck.ts HAND_CHECK_FOUL_COUNT',
    hint: 'This many touches inside the window is the HAND-CHECK whistle.',
  },
  {
    id: 'hoops.handCheckWindowSec', label: 'Hand-check: inside this long', def: 5, min: 1, max: 15, step: 0.5, unit: 's', group: 'Hoops · contact',
    source: 'lib/babylon/hoops/handCheck.ts HAND_CHECK_WINDOW_SEC',
    hint: 'The window the touches are counted in.',
  },
  {
    id: 'hoops.contactPoseOn', label: 'Contact poses (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · contact',
    source: 'lib/babylon/hoops/handCheck.ts CONTACT_POSE_ON',
    hint: '1: forearm toward the hip, the arm bar, the chest in at the hard gap (drawn only). 0: the clips alone, as before.',
  },
  {
    id: 'hoops.contactEaseInSec', label: 'Contact pose: eases in over', def: 0.12, min: 0.02, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · contact',
    source: 'lib/babylon/hoops/handCheck.ts CONTACT_EASE_IN_SEC',
    hint: 'How fast the contact pose comes on.',
  },
  {
    id: 'hoops.contactEaseOutSec', label: 'Contact pose: eases out over', def: 0.2, min: 0.02, max: 0.8, step: 0.01, unit: 's', group: 'Hoops · contact',
    source: 'lib/babylon/hoops/handCheck.ts CONTACT_EASE_OUT_SEC',
    hint: 'How fast it lets go.',
  },
  {
    id: 'hoops.contactChestLeanDeg', label: 'Contact pose: chest lean in', def: 7, min: 0, max: 15, step: 1, unit: '°', group: 'Hoops · contact',
    source: 'lib/babylon/hoops/contactPoses.ts CHEST_LEAN_DEG',
    hint: 'How far the defender\'s chest leans into the handler at full contact.',
  },
  // lane/rig-bar (2026-12-25): the body fell in the physics while its flight set the height by hand (core/ContactSystem.ts holdHeight)
  {
    id: 'hoops.heldHeight', label: '1v1, bodies in the air: drawn at the height the move sets, and down softly (1) / falling a little all the way and popping up off the floor, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · contact',
    source: 'lib/babylon/core/ContactSystem.ts HELD_HEIGHT',
    hint: 'A dunk, a rim hang, a finish and a jump shot set how high the body is. Until now gravity pulled on it as well: 3 to 8 cm too low in a plain dunk, 12 to 13 cm by the end of a rim hang. 1 lets only the move set the height. Blocks, bumps and the way across the floor stay the same.',
  },
  // BS-11 (2026-10-20, rebuilt 2026-11-20): NEW, off by default; its off value is the dunk as before (core/ContactDunk.ts)
  {
    id: 'hoops.apexRecheckOn', label: 'Contact dunk: re-read at the apex (1) / takeoff only, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · contact',
    source: 'lib/babylon/core/ContactDunk.ts APEX_RECHECK_ON',
    hint: 'On: in 1v1, a defender who gets under the rim after your feet leave is dunked ON at the top of the flight. Off: the contact is read once, at the takeoff.',
  },
  // CAM-2 / CAM-4 (2026-10-21, rebuilt 2026-11-20): NEW, off by default; the off value is the camera as before (core/CameraDirector.ts)
  {
    id: 'hoops.camFlipOn', label: 'Camera: 1v1 possession flip orbits (1) / cut or chase, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Camera · follow',
    source: 'lib/babylon/core/CameraDirector.ts CAM_FLIP_ON',
    hint: 'On: when 1v1 offense and defense swap, the camera orbits round to behind the new offense. Off: it cuts or chases, as before.',
  },
  {
    id: 'hoops.camDunkHoldOn', label: 'Camera: hold one framing through a dunk (1) / follow as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Camera · dunk',
    source: 'lib/babylon/core/CameraDirector.ts CAM_DUNK_HOLD_ON',
    hint: 'On: from takeoff to feet-down the camera keeps its bearing on the dunker and any flip waits for feet-down. Off: the follow as before.',
  },
  // ── gameplay-clean (2026-10-28): what blocks the camera's view of the hero goes see-through (every mode but the hoops lanes') ──
  {
    id: 'camera.occluderFadeAlpha', label: 'Blocking prop: fades to', def: 0.25, min: 0, max: 1, step: 0.05, unit: '', group: 'Camera · occluders',
    source: 'lib/babylon/core/OccluderFade.ts OCCLUDER_FADE_ALPHA',
    hint: 'How see-through a pole, tree or wall gets while it stands between the camera and you. 1 = never fades.',
  },
  {
    id: 'camera.occluderFadeSec', label: 'Blocking prop: fade time', def: 0.18, min: 0, max: 1, step: 0.02, unit: 's', group: 'Camera · occluders',
    source: 'lib/babylon/core/OccluderFade.ts OCCLUDER_FADE_SEC',
    hint: 'How quickly it fades out, and back in.',
  },
  {
    id: 'camera.occluderHoldSec', label: 'Blocking prop: stays faded', def: 0.4, min: 0, max: 2, step: 0.05, unit: 's', group: 'Camera · occluders',
    source: 'lib/babylon/core/OccluderFade.ts OCCLUDER_HOLD_SEC',
    hint: 'How long after it stops blocking before it comes back (stops a pole flickering as the camera sweeps past).',
  },
  // GAMEPLAY-CLEAN P2 #10 (2026-11-03): the follow camera's look-ahead eases instead of swinging in a frame (CameraDirector.aim)
  {
    id: 'camera.leadEaseSec', label: 'Look-ahead: ease time', def: 0.2, min: 0, max: 1, step: 0.05, unit: 's', group: 'Camera · follow',
    source: 'lib/babylon/core/CameraDirector.ts CAM_LEAD_EASE_SEC',
    hint: 'How long the point the camera looks at (ahead of the player) takes to swing to a new direction. 0 = the old instant swing (a stop, an ollie or a turnaround jerked the view).',
  },
  // lane/venice-arrival (owner 2026-12-01: Venice "loses the player on arrival"): a jump on the spot no longer pulls the camera into the player
  {
    id: 'camera.flatFollowBearing', label: 'Follow camera: a jump on the spot keeps the camera behind you (1) / pulls it into you (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Camera · follow',
    source: 'lib/babylon/core/CameraDirector.ts CAM_FLAT_FOLLOW_BEARING',
    hint: 'Which way the follow camera sits is read from how fast you move across the ground. 0 = from your whole speed, as before: a jump straight up had no direction, so the camera dived into the player (Venice and the Coast lost you on a standing jump).',
  },
  {
    id: 'camera.leadFullMps', label: 'Look-ahead: full at speed', def: 1, min: 0.1, max: 4, step: 0.1, unit: 'm/s', group: 'Camera · follow',
    source: 'lib/babylon/core/CameraDirector.ts CAM_LEAD_FULL_MPS',
    hint: 'Ground speed at which the camera looks its full distance ahead; slower than this it looks closer to the player (no lead flicking around a near-standstill).',
  },
  // lane/move-feel (new, 2026-11-12): 1v1 / 3v3 take the eased look-ahead above (0 = their raw lead, as shipped)
  {
    id: 'hoops.camLeadEase', label: 'Hoops camera: eased look-ahead (1) / instant (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Camera · follow',
    source: 'lib/babylon/core/CameraDirector.ts HOOPS_CAM_LEAD_EASE',
    hint: '1v1 and 3v3 only. 1 since 2026-11-17. 0 = the old camera: the point ahead of the player swings in one frame on a start, stop, cut or turnaround. 1 = it eases (the two look-ahead knobs above).',
  },
  // ── lane/hoops-cam (new, owner 2026-11-21: "When it follows it is hard to play. When it is stationary … it is easier"): the 1v1 high sideline view ──
  {
    id: 'hoops.oneVOneCam', label: '1v1 camera: high sideline (1) / follow (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts ONEVONE_CAM',
    hint: '1 = a high camera off the sideline that never turns, so up on the stick is always toward the rim. 0 = the follow camera exactly as before. SELECT or C switches during a game.',
  },
  {
    id: 'hoops.highCamHeightM', label: 'High camera: height', def: 6.8, min: 4, max: 14, step: 0.1, unit: 'm', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_HEIGHT_M',
    hint: 'How high the 1v1 high camera stands over the floor.',
  },
  {
    id: 'hoops.highCamDistM', label: 'High camera: distance back', def: 11.2, min: 7, max: 20, step: 0.1, unit: 'm', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_DIST_M',
    hint: 'How far back from the play it stands, along the floor. Further = more court, smaller players.',
  },
  {
    id: 'hoops.highCamSideDeg', label: 'High camera: swing to the sideline', def: 32, min: 0, max: 90, step: 1, unit: '°', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_SIDE_DEG',
    hint: '0 = straight behind the play, looking at the rim. 90 = side on from the sideline (the rim then sits at the side of the screen).',
  },
  {
    id: 'hoops.highCamFocusM', label: 'High camera: aim point from the rim', def: 3.8, min: 0, max: 8, step: 0.1, unit: 'm', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_FOCUS_M',
    hint: 'Where on the court the camera rests its aim, this far out from the rim.',
  },
  {
    id: 'hoops.highCamPanShare', label: 'High camera: how much it slides after the play', def: 0.3, min: 0, max: 1, step: 0.05, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_PAN_SHARE',
    hint: '0 = it never slides (it still slides to keep both players and the rim on screen). 1 = it slides all the way after the players.',
  },
  {
    id: 'hoops.highCamPanSec', label: 'High camera: slide softness', def: 0.55, min: 0.1, max: 2, step: 0.05, unit: 's', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_PAN_SEC',
    hint: 'How slowly and softly it slides. Bigger = slower and smoother.',
  },
  {
    id: 'hoops.highCamMargin', label: 'High camera: room kept at the screen edge', def: 0.14, min: 0, max: 0.4, step: 0.01, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_MARGIN',
    hint: 'How far in from the left and right edges the players and the rim are kept (a share of half the screen).',
  },
  {
    id: 'hoops.highCamPullMax', label: 'High camera: most it backs away to fit', def: 1.6, min: 1, max: 2, step: 0.05, unit: '×', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_PULL_MAX',
    hint: 'When both players and the rim cannot fit across the screen (a phone held upright), it backs away, never turning, up to this many times its distance. 1 = never.',
  },
  {
    id: 'hoops.highCamPortraitLift', label: 'High camera: phone upright, keep players above the buttons', def: 0.34, min: 0, max: 0.5, step: 0.01, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_PORTRAIT_LIFT',
    hint: 'On a phone held upright, the share of the screen height at the bottom (where the touch buttons are) the players are kept out of.',
  },
  // ── lane/improve-camera (phase 8, 2026-11-22; new): the lens may widen to fit; the high view offered to 3v3 (OFF: the owner's feel call) ──
  {
    id: 'hoops.highCamZoomMax', label: 'High camera: most the lens widens to fit', def: 1.6, min: 1, max: 2, step: 0.05, unit: '×', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_ZOOM_MAX',
    hint: 'When the players and the rim still do not fit after it backs away (a tight court on a phone held upright), the lens widens, never turning, up to this many times, and back. 1 = never (as before).',
  },
  {
    id: 'hoops.highCamRoomOn', label: 'High camera: room to stand off the court (1) / the venue box (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_ROOM_ON',
    hint: '1 = on a small court (Canopy, Blossom) it may stand as far out as the 3-Point camera does there, still never inside or behind a tree. 0 = it keeps to the venue box, as before.',
  },
  {
    id: 'hoops.highCamLeadSec', label: 'High camera: how far ahead it reads a run', def: 0.35, min: 0, max: 0.8, step: 0.05, unit: 's', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_LEAD_SEC',
    hint: 'It also keeps where each player will be this far ahead, so it starts sliding before a sprint reaches the edge instead of chasing it. 0 = only where they are now (as before).',
  },
  {
    id: 'hoops.threeVThreeCam', label: '3v3 camera: high sideline (1) / follow (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts THREEVTHREE_CAM',
    hint: '1 = the 1v1 high camera in 3v3, keeping all six players and the rim on screen; it never turns. 0 = the 3v3 follow camera exactly as before (ships 1: the owner chose it, 2026-12-01). SELECT or C switches during a game.',
  },
  // GAMEPLAY-CLEAN P2 #6 (2026-11-03): the football carry's stride paces to the carrier (footballTree)
  {
    id: 'football.carryStrideMax', label: 'Football carry: top stride rate', def: 1.4, min: 1, max: 1.85, step: 0.05, unit: '×', group: 'Anim · stride',
    source: 'lib/babylon/anim/footballTree.ts FOOTBALL_CARRY_RATE_MAX',
    hint: 'How fast the carry loop may cycle to keep the feet with the ground at speed. 1 = the old fixed cadence (feet skate); higher = quicker legs at top speed.',
  },
  // OWNER CALL (2026-11-10, delegated): the hurdle blends in over its own time (footballTree)
  {
    id: 'football.hurdleFadeSec', label: 'Football hurdle: blend-in time', def: 0.12, min: 0.04, max: 0.25, step: 0.01, unit: 's', group: 'Anim · transitions',
    source: 'lib/babylon/anim/footballTree.ts FOOTBALL_HURDLE_FADE_SEC',
    hint: 'How long the run blends into the hurdle jump. 0.06 = the old snap (thigh turns about 25 degrees in one frame); 0.12 = smoother (about 15); longer starts to lag behind the hop.',
  },
  {
    id: 'football.hurdleExitFadeSec', label: 'Football hurdle: blend-out time', def: 0.2, min: 0.06, max: 0.4, step: 0.02, unit: 's', group: 'Anim · transitions',
    source: 'lib/babylon/anim/footballTree.ts FOOTBALL_HURDLE_EXIT_FADE_SEC',
    hint: 'How long the hurdle jump blends back into the run. 0.1 = the old snap (the off arm turns about 31 degrees a frame for six frames); 0.2 = smoother (about 16); longer leaves the arms up after the landing.',
  },
  // hoops-p03 (1v1/3v3 phase 3 "rivals that play basketball"): the 1v1 rival's kit and reads (hoops/rivalOffense), the 3v3 team offence
  // (hoops/teamOffense3v3). Every default is this lane's; the owner has felt none of them.
  {
    id: 'hoops.rivalKitOn', label: '1v1 rival: move kit (0 = the old script)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_KIT_ON',
    hint: '1: the rival picks moves by reading you (crossover, hesitation, in-and-out, behind, spin, post-up) and a finish by tier. 0: the release\'s script exactly (an A/B).',
  },
  {
    id: 'hoops.rivalTightM', label: '1v1 rival: a defender inside this is tight', def: 1.25, min: 0.8, max: 2, step: 0.05, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_TIGHT_M',
    hint: 'Tight invites the spin, the hesitation and the post-up; further off, the crossover and the in-and-out.',
  },
  {
    id: 'hoops.rivalHesiSec', label: '1v1 rival: hesitation sell time', def: 0.3, min: 0.1, max: 0.8, step: 0.02, unit: 's', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_HESI_SEC',
    hint: 'How long he crawls before the go.',
  },
  {
    id: 'hoops.rivalHesiGoMps', label: '1v1 rival: hesitation burst speed', def: 5.8, min: 3, max: 7, step: 0.1, unit: 'm/s', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_HESI_GO_MPS',
    hint: 'The burst after the sell (your top speed is 6.4: a man who stayed down keeps up).',
  },
  {
    id: 'hoops.rivalSpinSec', label: '1v1 rival: the spin', def: 0.6, min: 0.3, max: 1.2, step: 0.05, unit: 's', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_SPIN_SEC',
    hint: 'Into your shoulder, then the roll off it.',
  },
  {
    id: 'hoops.rivalPostMinM', label: '1v1 rival: post-up from (rim distance)', def: 2.6, min: 1.5, max: 4, step: 0.1, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_POST_MIN_M',
    hint: 'He only posts up this far or further from the rim…',
  },
  {
    id: 'hoops.rivalPostMaxM', label: '1v1 rival: post-up to (rim distance)', def: 10, min: 3, max: 12, step: 0.1, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_POST_MAX_M',
    hint: '…and this close or closer.',
  },
  {
    id: 'hoops.rivalPostMps', label: '1v1 rival: back-down pace', def: 1.4, min: 0.5, max: 3, step: 0.1, unit: 'm/s', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_POST_MPS',
    hint: 'How hard he backs you down (your body holds him, or gives ground).',
  },
  {
    id: 'hoops.rivalPostMaxSec', label: '1v1 rival: the longest post-up', def: 1.6, min: 0.5, max: 3, step: 0.1, unit: 's', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_POST_MAX_SEC',
    hint: 'Then the turnaround fade.',
  },
  {
    id: 'hoops.rivalPostHookM', label: '1v1 rival: the hook from inside', def: 2.3, min: 1.2, max: 3.5, step: 0.1, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_POST_HOOK_M',
    hint: 'Backed down this close, the post ends in a hook (a layup\'s odds).',
  },
  {
    id: 'hoops.rivalFloaterMinM', label: '1v1 rival: floater corridor from', def: 2, min: 1, max: 4, step: 0.1, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_FLOATER_MIN_M',
    hint: 'Held in front this far from the rim or further…',
  },
  {
    id: 'hoops.rivalFloaterMaxM', label: '1v1 rival: floater corridor to', def: 5, min: 2.5, max: 6, step: 0.1, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_FLOATER_MAX_M',
    hint: '…and this close or closer, the finish can be a floater (a jumper\'s odds from there).',
  },
  {
    id: 'hoops.rivalSagM', label: '1v1 rival: the sag read', def: 2.6, min: 0, max: 4, step: 0.1, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_SAG_M',
    hint: 'You in his lane but this far off: PRO and ELITE take the pull-up. 0 = never.',
  },
  {
    id: 'hoops.rivalPullUpRangeM', label: '1v1 rival: pull-up range when you sag', def: 6.2, min: 3, max: 9, step: 0.1, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_PULLUP_RANGE_M',
    hint: 'The sag read only from inside this of the rim.',
  },
  {
    id: 'hoops.rivalAdaptK', label: '1v1 rival: memory', def: 1, min: 0, max: 2, step: 0.05, unit: '×', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_ADAPT_K',
    hint: 'How hard he leans on what worked against you (× the tier\'s adapt rate: ROOKIE 0, PRO 0.35, ELITE 0.75). 0 = no memory.',
  },
  {
    id: 'hoops.rivalClosingMps', label: '1v1 rival: you are biting at', def: 1.6, min: 0.5, max: 4, step: 0.1, unit: 'm/s', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_CLOSING_MPS',
    hint: 'Closing on him this fast reads as a bite: the hesitation.',
  },
  {
    id: 'hoops.teamOffenseOn', label: '3v3 rivals: team offence (0 = one drive)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/teamOffense3v3.ts TEAM_OFFENSE_ON',
    hint: '1: their ball is a team\'s offence on bodies (take it back, probe, screen, swing, attack). 0: the release\'s one scripted drive exactly (an A/B).',
  },
  {
    id: 'hoops.rivalTakeBackM', label: '3v3 rivals: take it back beyond', def: 6.9, min: 0, max: 9, step: 0.1, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/teamOffense3v3.ts RIVAL_TAKE_BACK_M',
    hint: 'A fresh possession starts this far from the rim (0 = start where he is).',
  },
  {
    id: 'hoops.rivalHandlerMps', label: '3v3 rivals: handler pace off the drive', def: 3.4, min: 2, max: 5, step: 0.1, unit: 'm/s', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/teamOffense3v3.ts RIVAL_HANDLER_MPS',
    hint: 'Taking it back, probing, waiting on the screen.',
  },
  {
    id: 'hoops.rivalProbeSec', label: '3v3 rivals: the probe at the top', def: 1.6, min: 0, max: 4, step: 0.1, unit: 's', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/teamOffense3v3.ts RIVAL_PROBE_SEC',
    hint: 'Sizing his man up before the screen, the swing or the attack (× the tier, ±30 %).',
  },
  {
    id: 'hoops.rivalScreenWaitSec', label: '3v3 rivals: waits on the screen up to', def: 2.4, min: 0.5, max: 5, step: 0.1, unit: 's', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/teamOffense3v3.ts RIVAL_SCREEN_WAIT_SEC',
    hint: 'Then he goes without it.',
  },
  {
    id: 'hoops.rivalBudgetSec', label: '3v3 rivals: the possession budget', def: 10, min: 4, max: 20, step: 0.5, unit: 's', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/teamOffense3v3.ts RIVAL_BUDGET_SEC',
    hint: 'Past this the handler attacks now (× the tier: ROOKIE 0.9, ELITE 1.05).',
  },
  {
    id: 'hoops.rivalAttackPullUpSec', label: '3v3 rivals: held in front, pull up after', def: 0.8, min: 0.3, max: 3, step: 0.05, unit: 's', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/teamOffense3v3.ts RIVAL_ATTACK_PULLUP_SEC',
    hint: 'A drive held in front this long becomes a pull-up (inside the arc).',
  },
  {
    id: 'hoops.rivalPullUpMaxM', label: '3v3 rivals: pull-up range', def: 6, min: 3, max: 8, step: 0.1, unit: 'm', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/teamOffense3v3.ts RIVAL_PULLUP_MAX_M',
    hint: 'The off-the-dribble pull-up is taken only inside this (the release\'s jumper base has no range term).',
  },
  // hoops-gap (lane/hoops-gap, owner 2026-11-23 "close the gap and pass them"): new numbers, the owner has felt none of them.
  {
    id: 'hoops.aiShotIqOn', label: '3v3 rivals: shot IQ, the open man before a smothered pull-up (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/teamOffense3v3.ts AI_SHOT_IQ_ON',
    hint: '1: held in front, the 3v3 handler swings it to a man his defender must close out on, else steps back once for room, then pulls up; at the rim with a body in his face he kicks to the open man. 0: as before.',
  },
  {
    id: 'hoops.pnrCoverageOn', label: 'Defence: pick-and-roll coverage, over a shooter, under one far out (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/hoops/pnrCoverage.ts PNR_COVERAGE_ON',
    hint: '1: the man on the ball plays the screen (over inside 7.5 m, under past it), the screener\'s man shows or drops, a free roll man is tagged, and the switch comes only when beaten. 0: as before.',
  },
  {
    id: 'hoops.screenerRollOn', label: '3v3: the screener rolls when his own man steps up to the ball (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/screenerRoll.ts SCREENER_ROLL_ON',
    hint: '1: a screener rolls or slips to the rim when his man has stepped up to the ball or nobody is on the near part of his line, and the handler looks for the open roll man. 0: he rolls only on a clear lane all the way to the rim, as before.',
  },
  {
    id: 'hoops.rollScoreOn', label: '3v3: the roll man scores, early slip, ghost screen, leading pass (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rival offense',
    source: 'lib/babylon/hoops/screenerRoll.ts ROLL_SCORE_ON',
    hint: 'Needs the screener roll switch too. 1: he slips the moment his man leaves him, cuts before planting when his man reads it early, the handler leads the pass to where he will be, and a catch at the rim goes up at once. 0: as before.',
  },
  {
    id: 'hoops.pnrFightFullOn', label: 'Defence: fighting over a screen costs no pace (0 = off)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · defense',
    source: 'lib/babylon/hoops/pnrCoverage.ts PNR_FIGHT_FULL_ON',
    hint: 'Needs the pick-and-roll coverage switch. 1: the man on the ball goes over the top at full speed. 0: at 0.7 of it, as before.',
  },
  {
    id: 'hoops.contactVoiceOn', label: 'Sound: contacts sound like hands on the ball and bodies (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/hoopsSfx.ts CONTACT_VOICE_ON',
    hint: '1: on the court, a strip, poke or block plays a palm slap on the ball and a bump or check a low body thud, instead of the arcade impact boop; two contacts within 60 ms are one. 0: the impact, as before.',
  },
  {
    id: 'hoops.steppingDefenceOn', label: 'Defence: play the new stepping-defence clips when the rig has them (0 = off)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/basketballTree.ts STEPPING_DEFENCE_ON',
    hint: '1: the slides, the sat-down slides and the beaten-diagonal turn-and-run play the clips named in HOOPS-GAP-PLAN 6b when the rig owns them, at their own stride; a missing clip plays today\'s. 0: today\'s clips.',
  },
  // hoops-step-route (2026-12-25): the defence loop follows the travel against the chest (anim/basketballTree routeDefence).
  {
    id: 'hoops.defFeet1v1On', label: '1v1: defenders step instead of skating (the stepping clips + the route, 1v1 only)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/basketballTree.ts DEF_FEET_1V1_ON',
    hint: 'Owner 2026-12-25: on in 1v1 only. While a 1v1 runs, the stepping-defence clips and the travel route (AI defenders) are on for that game, whatever the two knobs below say. Measured in 1v1 play: the rival\'s planted foot 2.08 → 1.14 cm a frame. 3v3 measured no better, so it is not included. 0 = the 1v1 as before, exactly.',
  },
  {
    id: 'hoops.slideStepsOne', label: 'Defence: rivals and teammates step the way they go, 1v1 and 3v3 (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/basketballTree.ts SLIDE_STEPS_ONE',
    hint: '1: in 1v1 and 3v3 a rival or a teammate on defence plays the stepping slides, takes the loop of his travel, turns his hips into it (his chest stays on the man) and keeps stepping with a hand up. In 3v3 the ones without the ball run the way they go too. Your own defender gets the stepping slides in 3v3; in 1v1 he does not change. Feet only: no speed, range or timing. Read when a game loads. 0: as before.',
  },
  {
    id: 'hoops.stepRouteOn', label: 'Defence: the loop follows the travel — slide only sideways, run forward, backpedal back (0 = off, 1 = AI defenders, 2 = you too)', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/basketballTree.ts STEP_ROUTE_ON',
    hint: '1: a moving AI defender (mates and rivals) plays the loop whose feet go the way he travels against his chest: the lateral slide only inside its cone and speed, the run going forward (a box-out that travels too), the backpedal going back, with hysteresis on the lines. 2: your own defender too (measured worse in play: see docs/FEEL-PANEL.md). 0: the loop is chosen from the man (retreat / approach / closeout), else the lateral slide, as before.',
  },
  // hoops-p04 (1v1/3v3 phase 4 "feet and transitions"): one blend + minimum-hold rule (anim/hoopsTransitions), the shot clips on their
  // release (hoops/releaseTiming). Every default is this lane's; the owner has felt none of them.
  {
    id: 'hoops.transitionRuleOn', label: 'Transitions: one blend + hold rule (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hoopsTransitions.ts TRANSITION_RULE_ON',
    hint: '1: every clip change a hoops body makes is floored and sibling loops held (anim/hoopsTransitions). 0: each state\'s own fade and the old dwell exactly.',
  },
  {
    id: 'hoops.gaitFadeSec', label: 'Transitions: gait loop to gait loop', def: 0.22, min: 0.05, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hoopsTransitions.ts GAIT_FADE_SEC',
    hint: 'The blend between the dribble / run loops (their legs are out of phase; time hides it).',
  },
  {
    id: 'hoops.defenseFadeSec', label: 'Transitions: defence loop to defence loop', def: 0.2, min: 0.05, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hoopsTransitions.ts DEFENSE_FADE_SEC',
    hint: 'The blend between the slides, the backpedal, the closeout, the crossover step.',
  },
  {
    id: 'hoops.crossFadeSec', label: 'Transitions: across groups / a settle', def: 0.2, min: 0.05, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hoopsTransitions.ts CROSS_FADE_SEC',
    hint: 'Offence to defence, and a loop after a beat or a hold.',
  },
  {
    id: 'hoops.beatFadeFloorSec', label: 'Transitions: shortest beat fade', def: 0.1, min: 0, max: 0.3, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hoopsTransitions.ts BEAT_FADE_FLOOR_SEC',
    hint: 'A move, a reach, a shot: the clip starts on the press, its weight comes in no faster than this.',
  },
  {
    id: 'hoops.priorityFadeSec', label: 'Transitions: shortest priority-cut fade', def: 0.08, min: 0, max: 0.3, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hoopsTransitions.ts PRIORITY_FADE_SEC',
    hint: 'A stagger, the floor, a dunk.',
  },
  {
    id: 'hoops.minHoldSec', label: 'Transitions: minimum loop hold', def: 0.22, min: 0, max: 0.6, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hoopsTransitions.ts MIN_HOLD_SEC',
    hint: 'A loop plays at least this long before a sibling loop replaces it (the old dwell, now for every loop group).',
  },
  {
    id: 'hoops.releaseToClipOn', label: 'Rival shots: release on the clip (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/hoops/releaseTiming.ts RELEASE_TO_CLIP_ON',
    hint: '1: the rival\'s jumper / finish clip is paced so the ball leaves on its release key. 0: the clip from its first frame at speed 1, as before.',
  },
  {
    id: 'hoops.jumperFromRiseOn', label: 'Jumper: enter at the rise (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/hoops/releaseTiming.ts JUMPER_FROM_RISE_ON',
    hint: '1: the hero\'s jumper skips its load dip (the ball rises on the press) and is paced from the rise to the green. 0: from its first frame.',
  },
  {
    id: 'hoops.plantReleaseFadeSec', label: 'Transitions: plant lock release fade', def: 0.12, min: 0, max: 0.4, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/basketballTree.ts PLANT_RELEASE_FADE_SEC',
    hint: 'A planted foot slides back to the clip over this when the cut lock ends, instead of in one frame. 0 = the old one-frame release.',
  },
  // hoops-p04b (1v1/3v3 phase 4b): the pops the rig traced to a layer
  {
    id: 'hoops.accentOffBeatsOn', label: 'Stop and start accent: off during a beat (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/locoAccent.ts ACCENT_OFF_BEATS_ON',
    hint: 'The stop and start sink is drawn on the dribble and run loops only, never over a gather or a move. 0 = it also drew over a beat started on its brake (the step-back thigh spike).',
  },
  {
    id: 'hoops.contactArmSwapSec', label: 'Contact poses: arm swap ease', def: 0.15, min: 0, max: 0.4, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/hoops/contactPoses.ts CONTACT_ARM_SWAP_SEC',
    hint: 'When the hand-check arm or the handler arm bar changes sides, or a handle move drops the bar, each arm eases over this. 0 = the one-frame swap.',
  },
  {
    id: 'hoops.carryArmSpeedSec', label: 'Ball carry: arm weights ease on a gear change', def: 0.12, min: 0, max: 0.4, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/ballCarry.ts CARRY_ARM_SPEED_SEC',
    hint: 'The dribble arm reach and the off arm swing follow the body speed eased over this, so a gear change does not move an arm in one frame. 0 = the frame speed, as before.',
  },
  // hoops-p05: the carry's let-go ends on the clip (the hero's last severe pop in the step-back gather)
  {
    id: 'hoops.carryLetGoToClipOn', label: 'Ball carry: the let-go ends on the clip (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/ballCarry.ts CARRY_LET_GO_TO_CLIP_ON',
    hint: 'When a shot or a pass takes the ball out of the dribble, the ball arm eases all the way back to the clip pose over the same fade. 0 = it eased part of the way and cut the rest in one frame.',
  },
  // hoops-p05b: the first bounce's palm rides the same fade as its ball (the gear stop into the sprint: the first top 12.8 cm off the palm)
  // movement-depth (owner 2026-12-16: "the arms look bent"): the running arms
  {
    id: 'hoops.offArmRun', label: 'Dribbling run: the free arm swings from the shoulder (0 = the old fixed spot)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/runArm.ts OFF_ARM_RUN',
    hint: 'On: the arm without the ball swings like a runner\'s, elbow near a right angle. 0 = the hand held beside the hip, which folded the arm up at speed.',
  },
  {
    id: 'anim.captureElbowOpen', label: 'Running captures: no elbow shuts past (0 = as recorded)', def: 78, min: 0, max: 110, step: 1, unit: '°', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/runArm.ts CAPTURE_ELBOW_MIN_DEG',
    hint: 'How open the elbows stay in the recorded runs and the backpedal (180 is a straight arm). Takes effect the next time the game loads. 0 = the recording\'s own arms.',
  },
  // lane/motion-clips (2026-12-28): two recorded clips that broke
  {
    id: 'anim.dribbleElbowOpen', label: 'Standing dribble: the ball arm opens to (0 = as recorded)', def: 42, min: 0, max: 90, step: 1, unit: '°', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/runArm.ts DRIBBLE_ELBOW_MIN_DEG',
    hint: 'How open the elbow of the ball hand stays at the top of the standing dribble (180 is a straight arm). The recording folded it to 18, the hand on his own shoulder. Takes effect the next time the game loads.',
  },
  {
    id: 'anim.flinchOnFeetOn', label: 'Hit flinch: he stays on his feet (0 = the old one, legs left in the air)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/authored/flinch.ts FLINCH_ON_FEET_ON',
    hint: 'A small hit rocks the head and chest back and he stands again. The old recording was the start of a fall, so he was left hanging with his feet over a metre up. Takes effect the next time the game loads.',
  },
  {
    id: 'hoops.carryStartHandOn', label: 'Ball carry: the first bounce palm follows the ball (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/ballCarry.ts CARRY_START_HAND_ON',
    hint: 'A dribble starts from where the hand held the ball, and that offset fades over the first bounce for the ball and the hand together, so the palm stays on the ball and the arm does not jump. 0 = only the ball took it (the palm sat up to 13 cm off it).',
  },
  // hoops-p05 (owner 2026-11-10: the hero's slide — fix it): stepping legs under the defensive beats
  {
    id: 'hoops.defenseLegsOn', label: 'Defense: legs keep stepping under a reach, a block or a hand up (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/basketballTree.ts DEFENSE_LEGS_ON',
    hint: 'While you reach, jump to block or hold a hand up on the move, your legs keep the slide or run they were in. 0 = the reach clip standing legs slid along the floor, as before.',
  },
  {
    id: 'hoops.backpedalReverseOn', label: 'Defense: the backpedal steps backward (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/basketballTree.ts BACKPEDAL_REVERSE_ON',
    hint: 'The retreat capture is a forward run. 1 plays it in reverse, so the feet plant while you back off. 0 = it ran forward on the spot while the body went backward, as before.',
  },
  {
    id: 'hoops.closeoutStepOn', label: 'Defense: the closeout steps at its pace (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/basketballTree.ts CLOSEOUT_STEP_ON',
    hint: 'A closeout plays chop steps that cover the ground you are covering, the high hand up. 0 = the old closeout, whose feet swung in place while the body slid.',
  },
  {
    id: 'hoops.loopInStepOn', label: 'Defense: a run into the stepping closeout stays in step (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/basketballTree.ts LOOP_IN_STEP_ON',
    hint: 'The stepping closeout starts on the same foot the run was on, so the crossfade does not sweep the legs. 0 = it started on its first frame wherever the run was.',
  },
  {
    id: 'hoops.hipSteerOn', label: 'Defense: hips turn toward the travel (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hipSteer.ts HIP_STEER_ON',
    hint: 'On defense the pelvis and legs turn toward where you are going while the chest stays on your man, so a diagonal slide or retreat steps along its travel. 0 = square hips, as before.',
  },
  {
    id: 'hoops.hipSteerAllLoopsOn', label: 'Defense: hips turn on every slide and run (0 = retreat and closeout only)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hipSteer.ts HIP_STEER_ALL_LOOPS_ON',
    hint: '0: the hips turn toward the travel only in the retreat and the closeout, where it measured better. 1: on every slide, crossover run and run too (it made a 3v3 bump slide more).',
  },
  {
    id: 'hoops.hipSteerMaxDeg', label: 'Defense: most the hips turn off the chest', def: 50, min: 0, max: 80, step: 5, unit: '°', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hipSteer.ts HIP_STEER_MAX_DEG',
    hint: 'The cap on the pelvis turn. Higher follows a diagonal further and twists the waist more.',
  },
  {
    id: 'hoops.hipSteerSec', label: 'Defense: hip turn ease', def: 0.14, min: 0, max: 0.5, step: 0.01, unit: 's', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hipSteer.ts HIP_STEER_SEC',
    hint: 'How fast the pelvis follows a change of direction. 0 = at once.',
  },
  {
    id: 'hoops.hipSteerFromMps', label: 'Defense: hip turn starts at', def: 0.8, min: 0, max: 3, step: 0.1, unit: 'm/s', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hipSteer.ts HIP_STEER_FROM_MPS',
    hint: 'No pelvis turn under this ground speed.',
  },
  {
    id: 'hoops.hipSteerFullMps', label: 'Defense: hip turn is full at', def: 1.8, min: 0.5, max: 5, step: 0.1, unit: 'm/s', group: 'Hoops · transitions',
    source: 'lib/babylon/anim/hipSteer.ts HIP_STEER_FULL_MPS',
    hint: 'All of the pelvis turn from this ground speed.',
  },
  // hoops-p05 (phase 5, the ball lives in the hand)
  {
    id: 'hoops.passFromHandOn', label: '3v3: a teammate pass leaves from the ball (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/hoops/ballHandoff.ts PASS_FROM_HAND_ON',
    hint: 'A teammate pass starts its flight where the ball is in his hands. 0 = it started at his chest height over his feet, wherever the ball was: a jump out of the hand on the release.',
  },
  // hoops-p05b (phase 5): the pass lands on the receiver
  {
    id: 'hoops.passHomeOn', label: '3v3: a pass lands on the receiver (0 = off)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · transitions',
    source: 'lib/babylon/hoops/ballHandoff.ts PASS_HOME_ON',
    hint: 'A chest or bounce pass in flight bends onto where the receiver really is, so it arrives at his chest. Same flight time. 0 = it landed on the point it was aimed at, wherever he was, and the ball was drawn into his hand from up to 1.5 m away.',
  },
  // AF-1 (ANIM-FEEL-SPEC 2026-10-28): inertialized clip transitions, default OFF — off is the linear crossfade, unchanged.
  {
    id: 'anim.carryPushedBounce', label: 'Dunk runway dribble: pushed bounce on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/ballCarry.ts CARRY_PUSHED_BOUNCE_ON',
    hint: 'On: the dunk run-up dribble uses the pushed bounce the hoops modes use (the ball fastest at the floor, the hand meets it slowing). Off: the old bounce, fastest at the hand, which snapped the ball arm 35 to 60 degrees in a frame at every bounce.',
  },
  {
    id: 'anim.inertial', label: 'Inertial clip transitions on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_ON',
    hint: 'On: a clip switch cuts to the new clip at once and the old pose\'s difference decays out (no mid-blend pose). Takes effect on the next spawn.',
  },
  {
    id: 'anim.inertialHalfLifeK', label: 'Inertial offset half-life × fade time', def: 0.5, min: 0.1, max: 1.5, step: 0.05, unit: '×', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_HALF_LIFE_K',
    hint: 'How long the old pose takes to wash out, as a fraction of each clip switch\'s fade time. Only read when inertial transitions are on.',
  },
  // SWITCH-ON (2026-11-10): the inertial offset keeps the body's speed across a switch (Holden's v0 = v_old - v_new). Read only while anim.inertial is on.
  {
    id: 'anim.inertialMatchVel', label: 'Inertial: keep the speed across a switch on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_MATCH_VEL_ON',
    hint: 'On: the old pose\'s difference decays out starting at the speed the body had, minus the new clip\'s own speed, so a clip that starts fast (a strike) does not stack its speed on the old motion. Off: the first inertial version (one axis, the old speed only).',
  },
  {
    id: 'anim.inertialMinHalfLifeSec', label: 'Inertial: shortest half-life', def: 0.045, min: 0, max: 0.15, step: 0.005, unit: 's', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_MIN_HALF_LIFE_SEC',
    hint: 'A switch\'s old-pose offset never decays faster than this half-life (a 0.04 s fade gave 0.02 s: most of the offset went in one frame). 0 = the half-life × fade time alone. Read only while inertial transitions are on.',
  },
  {
    id: 'anim.inertialModesOn', label: 'Inertial transitions in karate, karate VS, showdown, mixed combat, duel, skateboard on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_MODES_ON',
    hint: 'On: those six modes use the inertial blend on the hero (the rig measured fewer hard pops in each). Off: the linear crossfade there, exactly as before. Every other mode follows the knob above. Takes effect on the next spawn.',
  },
  {
    id: 'anim.inertialAllBones', label: 'Inertial: every bone keeps its history on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_ALL_BONES_ON',
    hint: 'On: a switch onto a clip that moves a bone the last clip did not (guard to run: the legs) starts that bone from where it was. Off: the first inertial version, where those bones jumped in one frame (knee 32 to 62 degrees). Read only while inertial transitions are on.',
  },
  // GAMEPLAY-CLEAN-7 (2026-11-11): two more hero-only opt-ins, measured on the rig (GAMEPLAY-CLEAN-AUDIT section 4i), one knob each
  {
    id: 'anim.inertialFootballOn', label: 'Inertial transitions on the football runner on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_FOOTBALL_ON',
    hint: 'On: the football runner uses the inertial blend by default (the rig measured fewer hard pops). Off: the linear crossfade on the runner, exactly as before. Takes effect on the next spawn.',
  },
  {
    id: 'anim.inertialSurfOn', label: 'Inertial transitions on the surfer on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_SURF_ON',
    hint: 'On: the surfer uses the inertial blend by default (the rig measured fewer hard pops). Off: the linear crossfade on the surfer, exactly as before. Takes effect on the next spawn.',
  },
  // GAMEPLAY-CLEAN-7 (2026-11-11): the made-shot celebration's elbow swing re-keyed under a speed cap when the clip is built (the file untouched)
  {
    id: 'anim.celebrateEase', label: 'Made-shot celebration: arm swing eased on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/clipDesnap.ts CELEBRATE_EASE_ON',
    hint: 'On: the arms-up celebration after a made shot or a dunk turns the upper arms at most about 20 degrees a frame (its own capture swung them 28 to 32 degrees a frame as the elbows came out). Off: the clip exactly as captured. Takes effect on the next spawn.',
  },
  // GAMEPLAY-CLEAN-7 (2026-11-11): a dribble hand change crossfades linearly even on an inertial body
  {
    id: 'anim.inertialTwinLinear', label: 'Inertial: hand changes in the dribble crossfade on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_TWIN_LINEAR_ON',
    hint: 'On: when a basketball body switches the ball to the other hand, that one switch uses the plain crossfade even with inertial transitions on (the inertial one flipped both upper arms about 128 degrees in a frame). Off: the inertial switch there too. Only matters while inertial transitions are on for that body.',
  },
  // GAMEPLAY-CLEAN-7 (2026-11-11): the inertial blend finds a spawned body's hips (named Hips_c<n>) and carries their position too
  {
    id: 'anim.inertialHipsPos', label: 'Inertial: hip height carried across a switch on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_HIPS_POS_ON',
    hint: 'On: with inertial transitions, the hips height and sway ease into the new move like the rotations do. Off: the old behaviour, on every in-game body the hips jumped to the new move height in one frame (the blend looked for the hips by a name the spawned bodies do not have). Read only while inertial transitions are on.',
  },
  // GAMEPLAY-CLEAN-7 (2026-11-11): after a move that ran to its end, the bones the next clip does not move hold still (linear's behaviour)
  {
    id: 'anim.inertialEndedHold', label: 'Inertial: bones hold after a finished move on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/inertialize.ts ANIM_INERTIAL_ENDED_HOLD_ON',
    hint: 'On: when a hit react or knockdown has finished and the idle takes over, the legs the idle does not move stay where they are, as with the plain crossfade. Off: the old behaviour, they swung back to the rest pose (thighs up to 25 degrees a frame for about 20 frames). Read only while inertial transitions are on.',
  },
  // CLIP-SMOOTH (2026-11-03, owner: "Yes, smooth them"): the karate captures' own single-frame snaps re-keyed, default ON.
  // GAMEPLAY-CLEAN P3 (2026-11-03): the foot planter's leg solve eases in and out instead of stepping (anim/FootPlanting)
  {
    id: 'anim.plantEngageSec', label: 'Foot plant: solve blend time', def: 0.1, min: 0, max: 0.4, step: 0.02, unit: 's', group: 'Anim · transitions',
    source: 'lib/babylon/anim/FootPlanting.ts PLANT_ENGAGE_SEC',
    hint: 'How long the foot planter takes to take a leg over when it starts holding a foot, and to hand it back. 0 = the old one-frame step (the derby batter thigh jumped 25 degrees in a frame standing still).',
  },
  {
    id: 'anim.plantReleaseSec', label: 'Foot plant: release blend time', def: 0.1, min: 0, max: 0.4, step: 0.02, unit: 's', group: 'Anim · transitions',
    source: 'lib/babylon/anim/FootPlanting.ts PLANT_RELEASE_SEC',
    hint: 'How long a leg the foot planter lets go of takes to ease back onto the clip, in rotation. 0 = the old release, a target fade that rebuilt the leg in one frame when the body jumped or landed (football hurdle, 41 to 70 degrees a frame).',
  },
  {
    id: 'anim.plantReplantEase', label: 'Foot plant: a replant keeps easing on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/FootPlanting.ts PLANT_REPLANT_EASE_ON',
    hint: 'On: a foot that plants again while its leg is still easing off the last plant keeps easing. Off: the old behaviour, the leg snapped onto the new plant in one frame (a body sliding in a wide stance popped a thigh about 33 degrees at every re-plant).',
  },
  {
    id: 'anim.glideKneeOn', label: '1v1 and 3v3: a moved foot may flip the knee behind him for a frame (0) / the knee stays on the side the move has it (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/footGlide.ts GLIDE_KNEE_ON',
    hint: 'The last two foot layers lift or hold a foot and bend the leg to it. 0: with the leg near straight the thigh can spin 100 to 150 degrees and back in two frames (the end of a hesitation, the stumble after an ankle breaker). 1: the knee keeps the side the clip has it on. The foot lands where it did, to the centimetre; the body and every press are the same.',
  },
  {
    id: 'anim.guideArmOn', label: '1v1 and 3v3 layups: the free arm is pulled to the ball past its own shoulder (0) / turns to it at the shoulder and elbow (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/animPolish.ts GUIDE_ARM_ON',
    hint: 'On a layup the free hand goes to the side of the ball. 0: its wrist is pulled there in a straight line, past the shoulder, and the arm can spin 60 to 146 degrees in one frame (the reverse layup, the gather). 1: shoulder and elbow turn to the ball over the same ten frames, the elbow on the side a real one has. Drawn only: the ball, the shot and every press are the same.',
  },
  {
    id: 'anim.easePaceOn', label: '1v1 and 3v3: an arm that was held back for a frame catches up in a jump (0) / at the pace of the move (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/animPolish.ts EASE_PACE_ON',
    hint: 'The drawing pass holds a bone that jumps and lets it catch up. 0: the arm that has just let go of the ball is held for one frame and then catches up at 50 to 90 degrees a frame. 1: it catches up at the pace the move has, plus 12 degrees a frame. Drawn only: the ball, the shot and every press are the same.',
  },
  {
    id: 'anim.shoulderClipsOn', label: '1v1 and 3v3: hook shots, post-up and ankle slip with one arm wrung round at the shoulder (0) / with the elbow where a real one is (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/cleanClips.ts SHOULDER_CLIPS_ON',
    hint: 'Read when a body spawns (a new game). 0: in both hook shots the arm that does not shoot turns 179 degrees about its own length, in the post-up 141, in the slip after an ankle breaker 152. 1: 90 at most, mended in Blender. The hands, the timing and the release are the same.',
  },
  {
    id: 'anim.riseFirstOn', label: '1v1 and 3v3: into a block the legs jump as the body has stood up (0) / the body stands up on its legs (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/riseFirst.ts RISE_FIRST_ON',
    hint: 'These moves have no hip height of their own, so the fade into them stands the body up. 0: the hips are raised after the legs were solved for a lower body, and both legs jump up to 90 degrees when the fade ends. 1: the hips are raised first. The height, the time it takes and the jump are the same.',
  },
  {
    id: 'anim.legReachOn', label: '1v1 and 3v3: a held leg turns to the front of the body and snaps straight in a sprint (0) / keeps its own knee and its reach (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/legSink.ts LEG_REACH_ON',
    hint: 'Three layers hold a foot on the floor. 0: they turn the knee to the front of the body, so the thigh spins in the frame a foot is taken or let go, and in a sprint a held leg snaps straight for one frame. 1: the knee stays where the move has it, and a foot is held only as far as the leg reaches.',
  },
  {
    id: 'anim.pelvisEaseOn', label: '1v1 and 3v3: from a steal straight into a move the body stands up in one frame (0) / over a tenth of a second (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/moveLegs.ts PELVIS_EASE_ON',
    hint: 'A reach keeps the low hips of the defensive step under it. 0: a move that starts in the middle of the reach lets go of them at once, 31 cm in one frame. 1: the hips and the legs go over to the new move. The move starts on the same frame.',
  },
  {
    id: 'anim.takeBallOn', label: '1v1 and 3v3: the arm that takes the ball jumps to it in one frame (0) / goes to it over two to five frames (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/animPolish.ts TAKE_BALL_ON',
    hint: '0: as the ball is taken the arm turns 60 to 160 degrees in one frame. 1: it goes there over two to five frames, and the ball is drawn where the game has it (when the ball jumps with the arm it goes along in the hand); no arm is drawn faster than 45 degrees a frame. Drawing only: the ball, the release and the press are the same.',
  },
  {
    id: 'anim.dribbleArmOn', label: '1v1 and 3v3: the dribbling arm is pulled past its own shoulder to the ball (0) / turns to it as an arm does (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/animPolish.ts DRIBBLE_ARM_ON',
    hint: '0: the free ball pulls the wrist in a straight line, so in a spin, a hesitation or a pick-up the upper arm can turn half round and back in two frames. 1: the arm turns at most 60 degrees off its move and no faster than the guide arm. Drawing only: the ball, the dribble and the press are the same.',
  },
  {
    id: 'anim.armClipsOn', label: '1v1 and 3v3: hang layup, spin layup and drop step with an arm through the chest or behind the back (0) / in front of it (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/cleanClips.ts ARM_CLIPS_ON',
    hint: 'Read when a body spawns (a new game). 0: the free hand is held to a ball it cannot reach, the elbow locks and the arm goes through the chest; in the spin both hands go behind the back. 1: the free arm is bent in front of the chest, and the ball is tucked there through the spin. The release, the landing, the timing and the body are the same.',
  },
  {
    id: 'anim.plantHandBackOn', label: '1v1 and 3v3, a dribble cut: the planted foot snaps back once when the cut lets go (0) / goes on with the step (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/FootPlanting.ts PLANT_HAND_BACK_ON',
    hint: 'On a crossover, an in-and-out or a move behind the back the planted foot is held for 0.18 s and let go over 0.12 s. 0: about 0.3 s into the move that foot jumps back to where the cut was, for one frame. 1: it carries on with the step. The hold, its time and the speed of the move are the same.',
  },
  {
    id: 'anim.plantSeatedOff', label: 'Foot plant: off for a seated pilot on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/FootPlanting.ts PLANT_SEATED_OFF_ON',
    hint: 'On: a body its mode seats in a vehicle (the Aero Aces pilot) holds no foot plant. Off: the old behaviour, the seated feet were pinned to the ground as the plane flew and the knees snapped 50 to 60 degrees in a frame.',
  },
  {
    id: 'anim.footUndo', label: 'Feet and hands: a layer turns them for one frame only on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/footUndo.ts FOOT_UNDO_ON',
    hint: 'On: the turn the crouch and foot layers give an ankle or a hand is taken back before the next frame. Off: the old behaviour, the turns piled up until the soles faced the camera and the hands turned over at the wrist (1v1, 3v3).',
  },
  {
    id: 'anim.wristOnceOn', label: 'Wrists: a flex counts once under a crouch on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/WristLayer.ts WRIST_ONCE_ON',
    hint: 'On: the bend of a wrist is added once a frame. Off: the old behaviour, it was added again each time a crouch began or ended and stayed, so a hand could stand 109 degrees round for the rest of a 1v1.',
  },
  {
    id: 'anim.fadeHoldEnded', label: 'Crossfade: hold a move that ends mid-blend on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/CharacterAnimator.ts FADE_HOLD_ENDED_ON',
    hint: 'On: a strike or hit react that reaches its last frame while it is still blending out is held on that frame until the blend ends. Off: the old behaviour, it vanished mid-blend and the whole body jumped in one frame (Showdown hit react into guard, arms about 30 degrees).',
  },
  {
    id: 'anim.fadeKeepAll', label: 'Crossfade: a blend cut short keeps every move in it on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/CharacterAnimator.ts FADE_KEEP_ALL_ON',
    hint: 'On: when a body changes its mind while it is still blending, every move in the blend fades out together. Off: the old behaviour, one of them vanished and the body jumped toward a stale pose for a few frames (a false start stood the crouched sprinters upright).',
  },
  {
    id: 'anim.hipYawFold', label: 'Posture hip strip folds past 90 degrees on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/PostureLayer.ts HIP_YAW_FOLD_ON',
    hint: 'On: a window that keeps part of the hips turn (football spin) reads a turn past 90 degrees folded back, so the hips never flip 180 degrees in a frame at the half-turn. Off: the old wrapped read.',
  },
  {
    id: 'anim.clipSmooth', label: 'Smooth the snaps inside clips on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · clips',
    source: 'lib/babylon/anim/clipDesnap.ts CLIP_SMOOTH_ON',
    hint: 'On: a clip step that snaps a bone 25° or more in one frame is spread over the frames either side (the poses before and after kept). Off: the clips exactly as captured. Takes effect on the next spawn.',
  },  // CAMERA TIP (2026-10-29): the dunk contest's camera fixes (QA items 1-3, 8), default OFF — off is today's framing (2K High feel).
  {
    id: 'cam.dunkFraming', label: 'Dunk camera fixes on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Camera · dunk',
    source: 'lib/babylon/core/dunkCamFraming.ts CAM_DUNK_FRAMING_ON',
    hint: 'On: the phone slam cut pulls back and aims between the dunker and the rim, the reset camera stays out of the hoop and pole, the run-up camera sits higher and further back, and the phone idle view comes closer.',
  },
  // AF-11 (ANIM-FEEL-SPEC 2026-10-28): the shot holds its last frame (gather deferred to AF-11b) instead of wrapping, default OFF — off is the loop, unchanged.
  {
    id: 'anim.holdLast', label: 'Shot holds last frame on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/basketballTree.ts ANIM_HOLD_LAST_ON',
    hint: 'On: the jumpshot freezes on its last frame while the shot lasts, instead of wrapping.',
  },
  // PASS-2 (Dec 2 gameplay audit, "plant the feet"): footGlide's stop plant, default OFF — off is footGlide exactly as before.
  {
    id: 'anim.stopPlant', label: 'Feet: plant through a stop on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Anim · transitions',
    source: 'lib/babylon/anim/footGlide.ts STOP_PLANT_ON',
    hint: 'On: through a stop one foot stays on the floor. A held foot waits for the other to come down before it steps, and a foot that creeps while the body brakes is held where it stood. Off: footGlide as before.',
  },
  // VENUE-SMOOTH-1 (2026-10-30): forge rivals on each crowd stand's front row, the Meshy bodies behind. Default OFF (PM).
  {
    id: 'crowd.forgeFront', label: 'Forge rivals in the crowd front row on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Crowd',
    source: 'lib/babylon/visual/crowd/crowdFront.ts CROWD_FORGE_FRONT_ON',
    hint: 'On: the front row of every stand is forge rivals (about 31k triangles each), the five Meshy fans sit behind. Off: the Meshy crowd in every row, no forge body loads. Read when the crowd bakes (next venue).',
  },
  // BAT-GRIP-2 (2026-11-10): the baseball bat is drawn only while both fists can be on it (modes/baseballBat.ts). NEW numbers.
  {
    id: 'baseball.batGripLostM', label: 'Bat hides when the fists are this far apart', def: 0.4, min: 0.25, max: 2, step: 0.05, unit: 'm', group: 'Baseball · bat',
    source: 'lib/babylon/modes/baseballBat.ts BAT_GRIP_LOST_M',
    hint: 'The bat is not drawn while the batter fists are further apart than this (the batter coming back to the stance from a run or a strikeout). 2 = never hides: the old behaviour, a bat strung between two far-apart hands.',
  },
  {
    id: 'baseball.batGripBackM', label: 'Bat comes back when the fists are this close', def: 0.3, min: 0.1, max: 0.4, step: 0.05, unit: 'm', group: 'Baseball · bat',
    source: 'lib/babylon/modes/baseballBat.ts BAT_GRIP_BACK_M',
    hint: 'A hidden bat is drawn again once the fists close to this. Lower = it appears later in the blend into the stance, with the hands nearer together.',
  },
  // lane/bat-elbow (2026-12-29): the lead elbow pointed behind him, through the chest (anim/authored/batArms.ts)
  {
    id: 'anim.batElbowOn', label: 'Batter: lead arm through his chest (0) / in front of it (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Baseball · bat',
    source: 'lib/babylon/anim/authored/batArms.ts BAT_ELBOW_ON',
    hint: 'Read when a body spawns (a new game): Derby and the three innings, stance and swing. 0: the lead upper arm goes across through the chest, 15 cm deep, and the shoulder folds in. 1: both elbows turned about the line from shoulder to fist. The fists, the bat, the timing and the ball are the same in every frame.',
  },
  {
    id: 'anim.batEndOn', label: 'Batter: the bat flips over after the swing (0) / comes round (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Baseball · bat',
    source: 'lib/babylon/modes/baseballBat.ts BAT_END_ON',
    hint: 'Read every frame: Derby and the three innings. 0: in the first frame after the swing the barrel jumps to the other side. 1: it comes round behind him to the stance. Nothing changes before 0.42 s of the swing (contact is at 0.30 s), nor in the stance.',
  },
  {
    id: 'anim.batHandsOn', label: 'Batter: open hands on the bat (0) / closed round it (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Baseball · bat',
    source: 'lib/babylon/anim/batHands.ts BAT_HANDS_ON',
    hint: 'Read every frame: Derby and the three innings. 1: both fists close on the handle, one above the other, and the arms reach for it. The bat, the ball and the result do not change: the hands are put on the bat after it is placed and taken back after the picture. Best with anim.batEndOn at 1.',
  },
  // VENUE-QUALITY v1 (box overlay 2026-10-31, switch-on 2026-11-03)
  {
    id: 'venue.veniceHoopsV1', label: 'Venice sand for 1v1 / 3v3 on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Venue · quality',
    source: 'lib/babylon/scene/venueQualityV1.ts VQ',
    hint: 'On: 1v1, 3v3 and carnival use the dunk Venice boardwalk (sand, no kit palms / bushes / lawn tufts). Off: the lawn.',
  },
  {
    id: 'venue.kitSurfaceV1', label: 'Scenery surfaces and varied trees on (1) / flat colours, identical copies (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Venue · quality',
    source: 'lib/babylon/visual/kitSurfaces.ts KIT_SURFACE_V1',
    hint: 'On: bark, leaves, rock, canvas, steel and concrete have a grain and relief, and no two trees in a row match. Off: the flat look before 2026-12-17.',
  },
  {
    id: 'venue.structuresV1', label: 'Built scenery round each venue on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Venue · quality',
    source: 'lib/babylon/visual/venueStructures.ts VENUE_STRUCTURES_V1',
    hint: 'On: water tanks on the rooftop, stone lanterns at the shrine, scoreboards at the ballparks and so on. Off: the sets before 2026-12-17.',
  },
  {
    id: 'arena.moveWeightV1', label: 'Weight in the feet on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaMove.ts ARENA_MOVE_WEIGHT_V1',
    hint: 'On: a quick first step, a sprint that builds, longer stops and cuts at speed, a heavy landing, and a dunk that leaves the floor at the ring. Off: the feet before 2026-12-17.',
  },
  {
    id: 'combat.fightWeightV1', label: 'Fighters start, stop and back off with weight on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/core/fightFootwork.ts FIGHT_WEIGHT_V1',
    hint: 'On: backing off and side steps are slower than closing, and the walk starts and stops over a few frames. Off: the walk before 2026-12-17.',
  },
  {
    id: 'boards.styleV1', label: 'Board style: trick book, SPECIAL meter, mixed lines on (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Boards',
    source: 'lib/babylon/core/boardStyle.ts BOARD_STYLE_V1',
    hint: 'On: a trick pays more the first time it lands in a run, clean landings fill a SPECIAL meter that opens bigger tricks, and mixing spins, flips, grabs and rails pays more. Off: the scoring before 2026-12-21.',
  },
  {
    id: 'venue.iblEnvV1', label: 'Prefiltered .env sky light on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Venue · quality',
    source: 'lib/babylon/scene/venueQualityV1.ts VQ',
    hint: 'On: each mood lights from a prefiltered CC0 .env (public/env). Off: the procedural environment light.',
  },
  {
    id: 'venue.stageLmV1', label: 'AO-baked arena stage pieces on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Venue · quality',
    source: 'lib/babylon/scene/venueQualityV1.ts VQ',
    hint: 'On: mini-arena wall / column / statue / banner / block / gate load the AO-baked copies in public/models/props/mini-arena-lm-v1. Off: the originals.',
  },
  {
    id: 'venue.freezeV1', label: 'Freeze static venue meshes on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Venue · quality',
    source: 'lib/babylon/scene/venueQualityV1.ts VQ',
    hint: 'On: static venue meshes freeze their world matrices. Off: as before.',
  },
  // ── hoops-p06 (1v1 / 3v3 ten-phase pass, phase 6 "flow and pace") ──
  {
    id: 'hoops.boardBounceOn', label: 'Board race: the bounce decides (1) / the dice (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · flow and pace',
    source: 'lib/babylon/hoops/rebound.ts BOARD_BOUNCE_ON',
    hint: 'On: a swat, a block or a stalled board goes to the body nearest where the ball comes down (a seal and a jump that is up count). Off: distance plus a 2.6 m random term, as before.',
  },
  {
    id: 'hoops.boardTakeYM', label: 'Board race: the height a board is taken at', def: 2.4, min: 1.2, max: 3.4, step: 0.05, unit: 'm', group: 'Hoops · flow and pace',
    source: 'lib/babylon/hoops/rebound.ts BOARD_TAKE_Y_M',
    hint: 'The race is run to the spot where the ball next comes down to this height.',
  },
  {
    id: 'hoops.boardJumpEdgeM', label: 'Board race: a jump that is up is worth', def: 0.5, min: 0, max: 1.5, step: 0.05, unit: 'm', group: 'Hoops · flow and pace',
    source: 'lib/babylon/hoops/rebound.ts BOARD_JUMP_EDGE_M',
    hint: 'A body still in his jump when the race is called counts as this much nearer the ball.',
  },
  {
    id: 'hoops.replayCapSec', label: 'Big-play replay: longest on screen', def: 2.5, min: 0, max: 10, step: 0.1, unit: 's', group: 'Hoops · flow and pace',
    source: 'lib/babylon/court/hoopsMoments.ts REPLAY_CAP_SEC',
    hint: 'A dunk, block or ankle-breaker replay holds the game at most this long (the window around the moment). 0 = the old 4.8 to 10 s replay.',
  },
  // ── hoops-flow (owner 2026-11-12): the 3v3 game clock, and any press skips a replay ──
  {
    id: 'hoops.replaySkipOn', label: 'Replay: any press skips it (1) / buttons only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · flow and pace',
    source: 'lib/babylon/core/replaySkip.ts REPLAY_SKIP_ON',
    hint: 'On: during a hoops replay (1v1, 3v3, the 3-point money ball, the dunk and duel cuts) a flick, a trigger, a stick push or a tap on the court skips it and the ball comes back; the press is not also a shot or a move. Off: only a button or d-pad press skips it, as before.',
  },
  {
    id: 'hoops.threeGameSec', label: '3v3 game clock', def: 240, min: 60, max: 600, step: 10, unit: 's', group: 'Hoops · flow and pace',
    source: 'lib/babylon/modes/threevthreeOvertime.ts THREE_GAME_SEC',
    hint: 'First to 21 or the leader when this clock runs out (a tie goes to overtime). Read when the game starts. 90 = the old clock.',
  },
  {
    id: 'hoops.rivalSizeUpSec', label: '1v1 rival: sizes you up at the top for', def: 4, min: 0, max: 8, step: 0.1, unit: 's', group: 'Hoops · flow and pace',
    source: 'lib/babylon/hoops/rivalOffense.ts RIVAL_SIZE_UP_SEC',
    hint: 'After the check he works you beyond the arc (probe moves, no commitment) this long before he attacks; a probe that beats you or a reach that misses sends him now. 0 = he attacks off the check, as before.',
  },
  {
    id: 'hoops.teamSizeUpSec', label: '3v3 rivals: the first touch sizes up longer by', def: 1.5, min: 0, max: 4, step: 0.1, unit: 's', group: 'Hoops · flow and pace',
    source: 'lib/babylon/hoops/teamOffense3v3.ts TEAM_SIZE_UP_SEC',
    hint: 'A fresh possession (not a swing catch) probes this much longer at the top, with one more probe move. The same lever as the 3v3 probe knob, first touch only. 0 = as before.',
  },
  {
    id: 'hoops.handChangeCatchLeadSec', label: 'Hand change: the catching hand reaches early by', def: 0.45, min: 0.06, max: 0.6, step: 0.01, unit: 's', group: 'Hoops · flow and pace',
    source: 'lib/babylon/anim/ballCarry.ts HAND_CHANGE_CATCH_LEAD_SEC',
    hint: 'On a dribble hand change the other hand starts to come and meet the ball this long before it catches it, instead of swinging to it in four frames. 0.06 = as before.',
  },
  {
    id: 'hoops.guardHandRestGapSec', label: 'Outside hand at rest: at most one cross per', def: 1.5, min: 0, max: 4, step: 0.1, unit: 's', group: 'Hoops · flow and pace',
    source: 'lib/babylon/modes/hoopsFlow.ts GUARD_HAND_REST_GAP_SEC',
    hint: 'Standing guarded, the automatic outside hand crosses the ball no more than once in this long (it crossed about once a second). On the move it is the rule as before. 0 = as before.',
  },
  {   // ── hoops-play (owner 2026-11-21: gameplay could still be improved greatly; docs/HOOPS-PLAY-AUDIT.md) ──
    id: 'hoops.rivalChaseBoardOn', label: '1v1 rival: goes and gets a loose board (1) / holds his seal (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · flow and pace',
    source: 'lib/babylon/hoops/boardChase.ts RIVAL_CHASE_BOARD_ON',
    hint: 'On: while a 1v1 rebound is loose the rival runs to the ball, as every 3v3 body already does. Off: he holds his box-out seal on your miss and crashes at a walk on his own, as before (a quarter of boards sat loose until the 4 s stall teleported both of you).',
  },
  {
    id: 'hoops.introPressPlaysOn', label: 'Opening intro: the press that skips it starts play at once (1) / after the camera hand-over (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · flow and pace',
    source: 'lib/babylon/court/mount/hoopsBroadcast.ts INTRO_PRESS_PLAYS_ON',
    hint: 'On: in 1v1 and 3v3 the first press that skips the broadcast intro moves you on the next frame while the camera eases back exactly as before. Off: the game waited for the whole 0.35 s camera hand-over, so the first stick press of every game moved you after 383 ms (later presses 33 ms).',
  },  // ── hoops-p08 (clean screen and phone budget, docs/HOOPS-AAA-GAP-SHOW.md) ──
  {
    id: 'hud.mcSubsWithVoice', label: 'MC subtitles while his voice plays: on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · screen',
    source: 'lib/babylon/ui/micSubtitles.ts MC_SUBS_WITH_VOICE',
    hint: 'Off: a line the MC is saying out loud shows no subtitle (the player can still turn subtitles on with CC; with the voice off the words always show). 1 = every line subtitled, as before.',
  },
  {
    id: 'hud.hintPlays', label: 'Control hint: shown for the first plays', def: 3, min: 0, max: 20, step: 1, unit: 'plays', group: 'Hoops · screen',
    source: 'lib/babylon/ui/hudHints.ts HINT_PLAYS',
    hint: 'The one-line control hint shows for this many plays of a mode in a session (a score, a shot or the next ball ends a play), then stops. 0 = always, as before.',
  },
  {
    id: 'venue.halfCourtCrowdCards', label: 'Flat cut-out crowd behind the 1v1 / 3v3 / 3-Point rim: on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · screen',
    source: 'lib/babylon/nexus/veniceBoardwalk.ts HALF_COURT_CROWD_CARDS',
    hint: 'Off: the twelve flat crowd cards stand only behind the dunk rim. 1 = also behind the half-court rim at Venice, as before.',
  },  {
    id: 'perf.phoneInkTrim', label: 'Phone: no ink line on hidden body parts (1) / every part (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/scene/phoneCasters.ts PHONE_INK_TRIM',
    hint: 'On a phone the contour line skips the eyes, the shoe soles, the socks and the accessories (each is inside a bigger part). Two draws a part. 0 = every part inked, as before.',
  },
  {
    id: 'perf.phoneSockCast', label: 'Phone: socks cast a shadow (1) / not (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/scene/phoneCasters.ts PHONE_SOCK_CAST',
    hint: 'On a phone the sock under the shoe stays out of the shadow map (its shadow is inside the leg). 1 = it casts, as before.',
  },
  {
    id: 'perf.phoneFarPropTex', label: 'Phone: parked bus, sedan and ball texture size (half court)', def: 512, min: 256, max: 1024, step: 256, unit: 'px', group: 'Hoops · phone budget',
    source: 'lib/babylon/scene/phoneTextureCap.ts PHONE_FAR_PROP_MAX',
    hint: 'In 1v1, 3v3 and 3-Point on a phone the far parked bus and sedan and the ball (24 cm: never 512 px on a phone) upload their maps at this edge. 1024 = as before.',
  },  {
    id: 'perf.propMergeOn', label: 'Venue props: one draw per material per model (1) / per part (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/visual/VenueProps.ts PROP_MERGE_ON',
    hint: 'A prop model whose parts share a material (the far pier: fifteen parts, two materials) is drawn as one mesh per material. Same picture. 0 = one draw per part, as before.',
  },  {
    id: 'venue.veniceLookV2', label: 'Venice hub: fences, benches, light poles, name boards, lit grounds (1) / V1 look (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/courtsDressing.ts VENICE_LOOK_V2',
    hint: 'The park furniture round the four courts (one draw each: merged fences and posts, thin-instanced benches and poles, one board atlas) and PBR grounds and sea. 0 = V1, with its floating name signs.',
  },  {
    id: 'venue.veniceLife', label: 'Venice hub: gulls, and watchers at the run on desktop (1) / an empty park (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/hubLife.ts VENICE_LIFE',
    hint: 'A few gulls over the sea (one thin-instanced draw; a phone flies half) and, on desktop and up only, people standing at Court 2 and by the other courts (the shipped crowd bodies). A phone gets no people: its crowd policy is cut-out cards. 0 = V1, an empty park.',
  },  {
    id: 'venue.venicePhoneWatchers', label: 'Venice hub: a few real people at the courts on a phone (1) / gulls only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/hubLife.ts VENICE_PHONE_WATCHERS',
    hint: 'V2 (owner 2026-11-18): six real baked-animation people (the crowd bodies, never its cut-out cards) on a phone: four at the run, two by Court 1. 0 = a phone gets the gulls only.',
  },  {
    id: 'venue.veniceCourtLife', label: 'Venice hub: people shooting around and a jogger (1) / empty courts (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/courtLife.ts VENICE_COURT_LIFE',
    hint: 'V2, desktop and up: a shooter and a rebounder on Court 4 and on Court 1, and a jogger on the bike path. Shipped hoops clips; the ball arcs to the rim. A phone gets none (measured over its draw budget). 0 = no court life.',
  },  {
    id: 'venue.veniceCamCollide', label: 'Venice hub: the camera keeps out of poles, boards, palms, the boardwalk (1), the fences too (2) / passes through (0)', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/courtsDressing.ts VENICE_CAM_COLLIDE',
    hint: 'V2: one invisible proxy of the park\'s solids and name boards that the shared camera\'s own occlusion probe pulls in on. No camera distance or lag changes. 2 adds the chain-link fences. Ships at 0 (reverted): the director\'s pull-in jumped 3.9 m in a frame to straight overhead at the boardwalk row, and swung off the player at a fence; easing it is a shared-camera change for the owner.',
  },  {
    id: 'venue.veniceSound', label: 'Venice hub: beach bed, far games, the run, footsteps (1) / the harness crowd bed only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/hubSound.ts VENICE_SOUND',
    hint: 'The ocean bed, dribbles and shots from pickup games down the beach, the run cheering now and then near Court 2, and your steps (concrete vs sand). Through SoundKit: mute and volume apply. 0 = V1 (the mood crowd bed on first input).',
  },  {
    id: 'venue.veniceSolids', label: 'Venice hub: hoops, fences, benches, poles, palms and the boardwalk row are solid (1) / walk through (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/hubSolids.ts VENICE_SOLIDS',
    hint: 'Block pieces for the props round the courts (the movement sim\'s own wall rule; no movement number changes). The walk-up side of each fence stays open. 0 = V1, where the player walked through them.',
  },  {
    id: 'venue.walkupV2', label: 'Venice hub: the card on the court or in its ring, after a short dwell (1) / a 28 m box round the court (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/hubSolids.ts WALKUP_V2',
    hint: 'The court card comes up when you stand on the court or in its gold ring for a quarter second, and stays until you are a metre past. 0 = V1 (anywhere in a box round the court, behind its fence too, at once).',
  },  {
    id: 'venue.veniceWayfinding', label: 'Venice hub: first-visit hint, mini-map, Enter / X / Y on the card (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/hubUi.ts VENICE_WAYFINDING',
    hint: 'A one-time line saying what to do, a small north-up map of the four courts with you on it, and keys for the card (Enter or X plays, Y plays with your party). 0 = V1.',
  },  {
    // lane/venice-arrival (owner 2026-12-01: Venice "loses the player on arrival"): sideways, the hint and the card covered the player
    id: 'venue.veniceSidewaysPanels', label: 'Venice hub, sideways phone: the hint and the court card in the top-left corner (1) / in the middle, over the player (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/hubUi.ts VENICE_SIDEWAYS_PANELS',
    hint: 'On a phone held sideways the screen is short, and the first-visit hint and the court card sat in its middle, where the camera keeps the player. 1 = they sit in the top-left corner on a sideways phone only. 0 = as before.',
  },  {
    id: 'venue.storyDoor', label: 'Venice hub: the story gate east of the courts (1) / no gate (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/storyDoor.ts VENICE_STORY_DOOR',
    hint: 'A stone gate on the sand east of the courts: step into its ring and the card opens the story; the story says Back to Venice and lands you at the gate. 0 = no gate and no card.',
  },  {
    id: 'story.endCard', label: 'Story: the end card when a chapter finishes (1) / straight into the hub (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · flow',
    source: 'lib/babylon/adventure/story/progress.ts STORY_END_CARD',
    hint: 'When a chapter ends, a card says what it gave you and what comes next (or to be continued), with Keep exploring and the way out. 0 = the chapter ends straight into the hub, as before.',
  },  {
    id: 'story.foeFallBack', label: 'Story: a foe that falls out of the world goes back to its spawn (1) / falls for ever (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · flow',
    source: 'lib/babylon/adventure/world/story/runtime.ts STORY_FOE_FALL_BACK',
    hint: 'A camp monster or boss knocked off an edge is put back where it spawned, so the camp can still be cleared. 0 = it falls for ever and the camp never clears, as before.',
  },  {
    id: 'story.shutGateLine', label: 'Story: a hub gate that leads nowhere yet says so on the objective line (1) / says nothing (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · flow',
    source: 'lib/babylon/adventure/story/progress.ts STORY_SHUT_GATE_LINE',
    hint: 'In free roam, standing in a gate with no chapter behind it, the objective line reads This gate is still asleep. 0 = nothing on screen, as before.',
  },  {
    id: 'story.showDraftTags', label: 'Story: show the PLACEHOLDER and DRAFT tags for review (1) / players see plain words (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Story · flow',
    source: 'lib/babylon/adventure/story/shown.ts STORY_SHOW_DRAFT_TAGS',
    hint: 'The data keeps its PLACEHOLDER and DRAFT marks. At 0 players see the words plainly, with no tag or tag chip on the HUD, the dialogue box, the start screen or the end card. 1 = shown, for the owner to review the drafts.',
  },  {
    id: 'story.startProgress', label: 'Story: the start screen shows where you are and Continue (1) / Start and chapter 1 (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · flow',
    source: 'lib/babylon/adventure/story/progress.ts STORY_START_PROGRESS',
    hint: 'The start screen names the chapter and the step you stopped at, and its button says Continue (or Explore the court once every chapter is played). 0 = Start and the first chapter title, as before.',
  },  {
    id: 'venue.coastDoor', label: 'Venice hub: the boat to the coast at the landing (1) / no boat (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/coastDoor.ts VENICE_COAST_DOOR',
    hint: 'A jetty and a boat west of the courts: step into its ring and the card takes the boat to the Coast and Islands; coming back lands you at the boat. 0 = no boat and no card.',
  },  {
    id: 'venue.deferScenery', label: 'Venice hub: paint and far scenery after you can move (1) / during the load (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/courtsView.ts VENICE_DEFER_SCENERY',
    hint: 'The hub loads the courts in their plain colour and you first; the painted courts, the palms and the boardwalk row arrive once you can walk. 0 = all of it during the load, as V1.',
  },  {
    id: 'perf.veniceSharedCourt', label: 'Venice hub: one court mesh for the four courts (1) / one per court (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/courtsView.ts VENICE_SHARED_COURT',
    hint: 'The hub draws one court mesh at all four courts. Same picture. 0 = a mesh, material and detail map per court, as the prototype did (about 4 MB more on a phone, measured).',
  },  {
    id: 'perf.sharedGroundOn', label: 'Venice boardwalk: shared ground and sign materials (1) / one per plane (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/nexus/veniceBoardwalk.ts SHARED_GROUND_ON',
    hint: 'The tiled grounds share one painted tile per kind (tiling in the UVs) and the sands one grain; the aprons, sands, seas, surf strips, posts and flags are one mesh each. Same picture. 0 = a texture copy, a material and a draw per plane, as before.',
  },  {
    id: 'perf.phoneRailBodies', label: 'Phone: people on the boardwalk rail', def: 2, min: 0, max: 5, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/nexus/veniceBoardwalk.ts PHONE_RAIL_BODIES',
    hint: 'On a phone the half-court Venice rail (1v1, 3v3, 3-Point) keeps this many of its five onlookers, spread along it (two: the ends). Each is nine draw parts and about 10 MB of maps. 5 = all five, as before.',
  },  {
    id: 'perf.coveredSkyOff', label: 'Phone: drop the backdrop dome the court sky covers (1) / keep it (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/core/NexusVenue.ts COVERED_SKY_OFF',
    hint: 'On a phone the basketball courts drop the look stack backdrop dome and ring: the venue own opaque sky sphere sits inside them and hides them completely. Same picture. 0 = kept, as before.',
  },
  // ── lane/hoops-perf (owner 2026-11-12: join each body into one mesh; cut the heap churn) ──
  {
    id: 'perf.meterWgslOn', label: 'WebGPU try: the shot meter drawn by its WebGPU shader (1) / not drawn (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/visual/ShotMeter3D.ts METER_WGSL_ON',
    hint: 'Only under the owner WebGPU try (?engine=webgpu). 1 = the 3D shot meter has a WebGPU version of its shader. 0 = as before (missing under WebGPU). WebGL is the same either way.',
  },
  {
    id: 'perf.bodyMergeOn', label: 'Bodies: parts drawn by a few meshes (1 phone, 2 every tier) / one mesh per part (0)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/core/bodyMerge.ts BODY_MERGE_ON',
    hint: 'Every mode: once a body holds still, its parts that the renderer treats alike share one mesh (one sub-mesh per part, the same shaders, draw order and ink). Any change puts the parts back that frame. Same picture, fewer active meshes. 1 = the phone tier (measured identical there), 2 = every tier, 0 = one mesh per part, as before.',
  },
  // ── lane/hoops-followups (coordinator 2026-11-18: the 3v3 worst frame after the body merge was the first shadow bake at tip-off) ──
  {
    id: 'perf.shadowBakeAtStart', label: 'Phone shadows: the first bake at the START press (1) / after its full warm-up (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/scene/ShadowCache.ts SHADOW_BAKE_AT_START',
    hint: 'Every mode on the phone tier. The shadow cache watches the scene for a second after loading, then bakes the still scenery once. Pressing START before that second is up used to leave about a second of play drawing every shadow each frame, then the bake mid-play (the 3v3 worst frame). 1 = the press ends the watch and the bake happens on the first frame of play, under the intro camera. 0 = as before.',
  },
  // ── lane/trim-3v3 (owner 2026-12-01: the hoops 3v3 is over its phone row, "Trim it back under the limit", no visible change) ──
  {
    id: 'perf.bodyShadowJoin', label: 'Phone shadows: body parts that draw alike share a draw (1; 2 = the shoes too) / a draw per part (0)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/core/bodyMerge.ts BODY_SHADOW_JOIN',
    hint: 'Every mode where bodies are merged (the phone tier). Fewer shadow draws for the same picture: the shadow map draws a body part by part with one depth shader, so the parts that read the same there (on a 3v3 rival the skin, the top and the shorts) are one draw; the hair (alpha-tested) keeps its own. 2 = the shoes join too, drawn two-sided (measured: 15 pixels changed by 1/255 in one of six frozen frames, none in the rest). 1 = only exact joins (0 pixels changed in every frame). On the 3v3 phone frame the shadow pass went from 29 to 14 draws (2) or 19 (1). 0 = a draw per part, as before.',
  },
  // ── lane/trim-meshes (owner 2026-12-02: the hoops 3v3's active meshes are over its phone row, "Trim it back under 98", no visible change) ──
  {
    id: 'perf.thinLodProps', label: 'Venice palms: every copy drawn as one batch per detail level (1 phone, 2 every tier) / each copy its own mesh (0)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/scene/thinLodBatch.ts THIN_LOD_ON',
    hint: 'Every mode with the Venice baked palms (1v1, 3v3, Dunk, the Venice hub). The 34 palms were one master and 33 copies per part, and every copy in view was its own active mesh (the 3v3 phone frame: 30 of 106 upright, 44 of 129 sideways). Now each part draws its copies in view as one batch per detail level: the same copies, the same detail level, the same draws, the same pixels (measured on frozen frames), and at most six active meshes. Shadows are untouched. 1 = the phone tier, 2 = every tier, 0 = each copy its own mesh, as before.',
  },
  // ── lane/art-pipeline (owner 2026-12-04: "Full detail on desktop/TV, auto-scaled for phones"; art plan phase 2, the LOD pipeline) ──
  {
    id: 'perf.autoLod', label: 'Bodies on a phone: the lighter LOD files (1: you LOD1, others LOD2, far bodies LOD3) / the full files (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/core/autoLod.ts AUTO_LOD_ON',
    hint: 'Every mode, the phone tier only; desktop and TV always load the full body. The kit bodies and the 24 rivals each have three lighter files made by scripts/art/lod-build.mts (meshoptimizer for the triangles, KTX2 for the maps): LOD1 about half the triangles, LOD2 a quarter, LOD3 a tenth. On a phone you wear LOD1, every other body LOD2, and a body smaller than 4 % of the screen\'s height wears LOD3\'s triangles. 0 (shipped) = every body loads as before (the kit body\'s phone file, the rivals\' full files). Ships 0: on the phone rig the 1v1 row\'s draws and active meshes went up with it on (101 to 110, 53 to 62); texture memory dropped on every row measured.',
  },
  {
    id: 'art.clothSway', label: 'Kit: the jersey tail and the shorts legs sway with the body (1) / stay still (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Kit · garments',
    source: 'lib/babylon/core/clothSway.ts CLOTH_SWAY_ON',
    hint: 'Owner 2026-11-13: cloth motion as a sway in the renderer, no rig change (KIT-FIT-PLAN phase 4). Every tier. The bottom third of each jersey and short trails the hips: up to 4 cm, about 3 cm at a sprint, one small swing past rest when you stop or cut, still again in about half a second. It only ever moves the cloth outward, away from the body, so it cannot push into the skin. Off as shipped until you have seen it. 0 = the garments stay where the fit puts them, as before.',
  },
  // ── lane/kit-mac-jobs (owner 2026-11-18: the clothes look poofy; the two Blender jobs, the one-piece short and the new jerseys) ──
  {
    id: 'kit.onePieceShorts', label: 'Kit body short: one piece, fitted (1) / three pieces, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Kit · garments',
    source: 'lib/babylon/core/kitGarmentSet.ts ONE_PIECE_SHORTS',
    hint: 'The kit bodies wear the one-piece court short made in Blender (a real crotch, fitted to the legs and seat) in place of the three-piece short whose legs crossed into each other. Applies to the next body loaded. 0 = the three-piece short.',
  },
  {
    id: 'kit.newJerseys', label: 'Kit body tops: the new basketball and football jerseys (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Kit · garments',
    source: 'lib/babylon/core/sportKitDefaults.ts NEW_JERSEYS',
    hint: 'The kit bodies carry the basketball jersey (the basketball modes default top) and the football jersey (in place of the Meshy football pack), both cut from the free MakeHuman tees and fitted close. Applies to the next body loaded. 0 = the tops as before.',
  },
  // ── hoops-p09 (1v1 / 3v3 phase 9 "one rulebook": the play audit's sinkers 2 to 6 and 10) ──
  {
    id: 'hoops.skillShotOn', label: 'Shots: the release decides (1) / a rate and a draw (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts SKILL_SHOT_ON',
    hint: 'On: a release inside the green goes in and one outside it misses; the contest and the distance shrink the green. Off: the grade sets a make rate and the ring draws, as before.',
  },
  {
    id: 'hoops.jumpGreenScale', label: 'Jump shot green: share of the old width', def: 1, min: 0.5, max: 1, step: 0.01, unit: 'x', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts JUMP_GREEN_SCALE',
    hint: 'The jumper and fadeaway green is this share of its old width. Ships at 1 (as before). The proposal to try: 0.62, about 70 ms on an open jumper. Finishes keep their own bars.',
  },
  {
    id: 'hoops.freeFinishContest', label: 'Finish: goes in untimed below this contest', def: 0.3, min: 0, max: 1, step: 0.05, unit: '', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts FREE_FINISH_CONTEST',
    hint: 'With the release deciding: a layup or other finish nobody is contesting this much goes in however it was timed. 0 = every finish needs the green.',
  },
  {
    id: 'hoops.finishContestNarrow', label: 'Finish: a full contest narrows its green by', def: 0.5, min: 0, max: 0.8, step: 0.05, unit: '', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts FINISH_CONTEST_NARROW',
    hint: 'With the release deciding: a contested layup or other finish has a narrower green, by this share at a full contest. 0 = only the meter narrowing.',
  },
  {
    id: 'hoops.aiSharedShotOn', label: 'AI shoots on the same meter (1) / its own table (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts AI_SHARED_SHOT_ON',
    hint: 'On: the 1v1 rival, the 3v3 rivals and your 3v3 teammates release on your meter with a hand per level, and the same rule decides. Off: their own make tables, as before.',
  },
  {
    id: 'hoops.aiTimingRookieMs', label: 'AI hand: ROOKIE timing spread', def: 75, min: 10, max: 150, step: 1, unit: 'ms', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts AI_TIMING_ROOKIE_MS',
    hint: 'How far off the green centre a ROOKIE release lands, typically (one standard deviation). Bigger = misses more.',
  },
  {
    id: 'hoops.aiTimingProMs', label: 'AI hand: PRO timing spread', def: 38, min: 10, max: 150, step: 1, unit: 'ms', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts AI_TIMING_PRO_MS',
    hint: 'The same for PRO (also staked, ranked and head-to-head runs).',
  },
  {
    id: 'hoops.aiTimingEliteMs', label: 'AI hand: ELITE timing spread', def: 28, min: 10, max: 150, step: 1, unit: 'ms', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts AI_TIMING_ELITE_MS',
    hint: 'The same for ELITE.',
  },
  {
    id: 'hoops.aiTimingMateMs', label: 'AI hand: your 3v3 teammates timing spread', def: 38, min: 10, max: 150, step: 1, unit: 'ms', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts AI_TIMING_MATE_MS',
    hint: 'The same for your 3v3 teammates, at every difficulty.',
  },
  {
    id: 'hoops.moveReadOn', label: 'Moves and fakes: read the man (1) / a roll (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts MOVE_READ_ON',
    hint: 'On: a dribble move, the jab, the pump fake, the pass fake and off the head beat him only when he is off balance, coming at you or moving the wrong way (no roll); a set man holds. Off: the odds and the roll, as before.',
  },
  {
    id: 'hoops.moveLeanMps', label: 'Read: moving the wrong way faster than', def: 0.6, min: 0.2, max: 2, step: 0.05, unit: 'm/s', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts MOVE_LEAN_MPS',
    hint: 'A defender moving across you this fast, the other way from the move, is beaten by it.',
  },
  {
    id: 'hoops.moveCommitMps', label: 'Read: coming at you faster than', def: 1.4, min: 0.5, max: 4, step: 0.05, unit: 'm/s', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts MOVE_COMMIT_MPS',
    hint: 'A defender coming at you this fast has committed: a move, a jab or a pump fake beats him.',
  },
  {
    id: 'hoops.passFakeLaneCos', label: 'Pass fake: he bites when this square to the lane', def: 0.6, min: 0.2, max: 1, step: 0.05, unit: '', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts PASS_FAKE_LANE_COS',
    hint: 'With the read on: a pass fake moves a defender who stands at least this squarely in the lane to the man you showed.',
  },
  {
    id: 'hoops.gatherCloseoutOn', label: 'AI closes out on a jump shot gather (1) / holds (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts GATHER_CLOSEOUT_ON',
    hint: 'On: after his reaction time (ROOKIE 420, PRO 220, ELITE 120 ms) the man on you steps up when you gather for a jumper. Off: he holds his arm length spot, as before.',
  },
  {
    id: 'hoops.gatherCloseoutM', label: 'Closeout on the gather: steps up to', def: 0.8, min: 0.4, max: 1.4, step: 0.05, unit: 'm', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts GATHER_CLOSEOUT_M',
    hint: 'How far off the shooter the closeout on the gather finishes.',
  },
  {
    id: 'hoops.pressFloorOn', label: 'Dunk press never pays less than no press (1) / old table (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · one rulebook',
    source: 'lib/babylon/hoops/rulebook.ts PRESS_FLOOR_ON',
    hint: 'On: a showtime flush or a trick dunk pressed at the wrong moment goes in at least as often as not pressing. Off: early 42, late 50 against 70 untimed, as before.',
  },
  // ── hoops-sound (phase 11a, 2026-11-12): recorded CC0 sound beside the synths, the dribble heard, the pass heard ──
  {
    id: 'hoops.sampleSfxOn', label: 'Recorded sounds on (1) / synth only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/samples.ts SAMPLE_SFX_ON',
    hint: 'On: in 1v1, 3v3 and 3-Point the swish, rim, squeak, cheer, crowd bed, dribble and catch play CC0 recordings. Off: every sound is the synth, as before.',
  },
  {
    id: 'hoops.dribbleSoundOn', label: 'Ball on the floor is heard (1) / silent (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/dribbleSound.ts DRIBBLE_SOUND_ON',
    hint: 'On: the ball is heard each time it hits the floor: every dribble (yours and the AI), a bounce pass, a rebound. Off: silent, as before.',
  },
  {
    id: 'hoops.dribbleSoundVol', label: 'Dribble: volume', def: 0.6, min: 0, max: 1.5, step: 0.05, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/dribbleSound.ts DRIBBLE_SOUND_VOL',
    hint: 'Your dribble at a full speed bounce. A softer bounce plays quieter, a hard pound louder.',
  },
  {
    id: 'hoops.dribbleSoundAiK', label: 'Dribble: AI handlers share', def: 0.5, min: 0, max: 1, step: 0.05, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/dribbleSound.ts DRIBBLE_SOUND_AI_K',
    hint: 'An AI dribble as a share of yours, so your ball stays the one you hear.',
  },
  {
    id: 'hoops.passCatchSoundOn', label: 'Pass is heard in the hands (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/dribbleSound.ts PASS_CATCH_SOUND_ON',
    hint: 'On: a 3v3 pass is heard in the hands when it is caught. Off: no catch sound, as before.',
  },
  {
    id: 'hoops.passCatchVol', label: 'Catch: volume', def: 0.7, min: 0, max: 1.5, step: 0.05, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/dribbleSound.ts PASS_CATCH_VOL',
    hint: 'How loud a caught pass is.',
  },
  // ── hoops-items (2026-11-18): three sound leftovers of hoops-sound, each NEW, its off value the sound as before (audio/hoopsSfx.ts)
  {
    id: 'hoops.passThrowQuietOn', label: 'Pass: no menu click on the throw (1) / the click as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/hoopsSfx.ts PASS_THROW_QUIET_ON',
    hint: 'On: a 3v3 pass is heard only in the hands that catch it (and a sling pass whooshes). Off: the throw plays the menu click, as before.',
  },
  {
    id: 'hoops.driftSqueakOn', label: 'Drift: a shoe squeak (1) / the net swish as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/hoopsSfx.ts DRIFT_SQUEAK_ON',
    hint: 'On: the DRIFT slide squeaks like the hardest cut. Off: it plays the net swish, as before.',
  },
  {
    id: 'hoops.glassSoundOn', label: 'Backboard kiss: its own sound (1) / the floor thud as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/hoopsSfx.ts GLASS_SOUND_ON',
    hint: 'On: a banked ball off the glass sounds like a ball on a board. Off: it plays the body-on-the-floor thud, as before.',
  },
  // ── hoops-builder (owner 2026-11-12): what the five hoops ratings and the playing height change, casual runs only. Every band is
  //    the change at rating 90 (at 40 it moves the other way by a quarter of it); rating 50 is today at any band, and 0 = no effect.
  {
    id: 'hoops.ratingsOn', label: 'Hoops ratings change play (1) / everyone plays the same (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts RATINGS_ON',
    hint: 'Off: every athlete plays the standard numbers in every run, exactly as before the builder. Ranked, staked, arena, challenge and online runs are always standard.',
  },
  {
    id: 'hoops.rateSpeedBand', label: 'Speed 90: top speed and first step plus', def: 0.06, min: 0, max: 0.15, step: 0.01, unit: 'x', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts RATE_SPEED_BAND',
    hint: 'Share added to top speed (6.4 m/s) and acceleration at Speed 90.',
  },
  {
    id: 'hoops.rateHandleBand', label: 'Handle 90: handle points over the standard 50', def: 20, min: 0, max: 40, step: 1, unit: '', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts RATE_HANDLE_BAND',
    hint: 'The handle the moves read at Handle 90 is 50 plus this: each point is 0.0052 s more combo window and a tighter dribble. Moves stay unlocked for everyone.',
  },
  {
    id: 'hoops.rateReadBand', label: 'Handle 90: lean needed to beat a man, minus', def: 0.15, min: 0, max: 0.4, step: 0.01, unit: 'x', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts RATE_READ_BAND',
    hint: 'Share taken off the moving-the-wrong-way line (0.6 m/s) a move needs at Handle 90.',
  },
  {
    id: 'hoops.rateGreenBand', label: 'Shooting 90: jump shot green wider by', def: 0.1, min: 0, max: 0.25, step: 0.01, unit: 'x', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts RATE_GREEN_BAND',
    hint: 'Share added to the jump shot green at Shooting 90 (casual runs only).',
  },
  {
    id: 'hoops.rateFinishBand', label: 'Finishing 90: contest on a finish minus', def: 0.15, min: 0, max: 0.4, step: 0.01, unit: 'x', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts RATE_FINISH_BAND',
    hint: 'Share taken off the contest a defender puts on a layup or a dunk at Finishing 90.',
  },
  {
    id: 'hoops.rateSlideBand', label: 'Defense 90: slide speed plus', def: 0.06, min: 0, max: 0.15, step: 0.01, unit: 'x', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts RATE_SLIDE_BAND',
    hint: 'Share added to the defensive slide at Defense 90.',
  },
  {
    id: 'hoops.rateStealReachBand', label: 'Defense 90: steal reach plus', def: 0.05, min: 0, max: 0.15, step: 0.01, unit: 'x', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts RATE_STEAL_REACH_BAND',
    hint: 'Share added to the hero poke range (1.6 m) at Defense 90.',
  },
  {
    id: 'hoops.rateBlockReachM', label: 'Defense 90: block reach plus', def: 0.04, min: 0, max: 0.12, step: 0.01, unit: 'm', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts RATE_BLOCK_REACH_M',
    hint: 'Metres added to the block reach at Defense 90.',
  },
  {
    id: 'hoops.heightReachMPerIn', label: 'Playing height: reach per inch over the standard', def: 0.015, min: 0, max: 0.04, step: 0.001, unit: 'm', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts HEIGHT_REACH_M_PER_IN',
    hint: 'Metres of reach (the hero block reach and his release height against a block) per inch of playing height over the standard frame; under it, the same off.',
  },
  {
    id: 'hoops.heightLookPerIn', label: 'Playing height: drawn taller per inch over the standard', def: 0.01, min: 0, max: 0.01, step: 0.001, unit: 'x', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts HEIGHT_LOOK_PER_IN',
    hint: 'How much bigger the hero is drawn per inch of playing height (6ft 8 at 104 percent, 6ft 0 at 96). Drawing only, casual runs only. 0 = the standard body.',
  },
  // ── hoops-gather G1 (owner 2026-11-12, "good gathers and pick ups"; docs/HOOPS-GATHER-ESCAPE-PLAN.md): the pick-up reads the bounce ──
  {
    id: 'hoops.pickupReadOn', label: 'Pick-up reads the bounce (1) / takes it where it is (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/anim/ballCarry.ts PICKUP_READ_ON',
    hint: 'On: a shot pressed while the ball is low keeps it on its bounce and the hand goes down to meet it. Off: the ball flies up to a still hand, as before.',
  },
  {
    id: 'hoops.pickupWaitMaxSec', label: 'Pick-up: longest wait for the bounce', def: 0.2, min: 0.05, max: 0.35, step: 0.01, unit: 's', group: 'Hoops · gathers',
    source: 'lib/babylon/anim/ballCarry.ts PICKUP_WAIT_MAX_SEC',
    hint: 'The most the hand waits for a low ball to come up before it takes it as before.',
  },
  {
    id: 'hoops.pickupReachM', label: 'Pick-up: hand goes down to meet it by', def: 0.3, min: 0, max: 0.5, step: 0.01, unit: 'm', group: 'Hoops · gathers',
    source: 'lib/babylon/anim/ballCarry.ts PICKUP_REACH_M',
    hint: 'How far under the dribbling palm the hand reaches to meet the rising ball.',
  },
  {
    id: 'hoops.pickupRateMax', label: 'Pick-up: last bounce up to this much faster', def: 2, min: 1, max: 3, step: 0.1, unit: 'x', group: 'Hoops · gathers',
    source: 'lib/babylon/anim/ballCarry.ts PICKUP_RATE_MAX',
    hint: 'A harder last dribble so a low ball meets the hand inside the wait.',
  },
  {
    id: 'hoops.pickupRateFloorHz', label: 'Pick-up: at speed, count that from at least', def: 2, min: 0, max: 3, step: 0.1, unit: 'Hz', group: 'Hoops · gathers',
    source: 'lib/babylon/anim/ballCarry.ts PICKUP_RATE_FLOOR_HZ',
    hint: 'At a drive or a sprint the bounce slows to one a stride, so a low ball could not be met in time and was yanked up. 0 = count from that slow bounce (as at G2).',
  },
  {
    id: 'hoops.pickupTopGapM', label: 'Pick-up: take it at once within', def: 0.1, min: 0, max: 0.3, step: 0.01, unit: 'm', group: 'Hoops · gathers',
    source: 'lib/babylon/anim/ballCarry.ts PICKUP_TOP_GAP_M',
    hint: 'A ball this close to the top of its bounce is taken at once.',
  },
  {
    id: 'hoops.pickupContactM', label: 'Pick-up: taken when the ball is this close to the palm', def: 0.04, min: 0, max: 0.15, step: 0.01, unit: 'm', group: 'Hoops · gathers',
    source: 'lib/babylon/anim/ballCarry.ts PICKUP_CONTACT_M',
    hint: 'How near the palm (past the ball\'s radius) the rising ball must be to be taken.',
  },
  {
    id: 'hoops.pickupOverrunSec', label: 'Pick-up: extra time to rise to the hand', def: 0.1, min: 0, max: 0.2, step: 0.01, unit: 's', group: 'Hoops · gathers',
    source: 'lib/babylon/anim/ballCarry.ts PICKUP_OVERRUN_SEC',
    hint: 'When the hand did not get all the way down, the ball rises on to it for at most this long.',
  },
  {
    id: 'hoops.releaseSnapEaseSec', label: 'Release: wrist snap ease', def: 0.03, min: 0.01, max: 0.15, step: 0.01, unit: 's', group: 'Hoops · gathers',
    source: 'lib/babylon/anim/ballCarry.ts RELEASE_SNAP_EASE_SEC',
    hint: 'How smoothly the shooting wrist snaps through at the release. 0.03 = as before (it turns about 58 deg in one frame).',
  },
  {
    id: 'hoops.bufferFreshPressOn', label: 'Shot press: only a new press waits out a move (1) / a held one too (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/pressBuffer.ts BUFFER_FRESH_PRESS_ON',
    hint: 'On: a pump fake holds; press again to step through. Off (as before): the press that made the pump is replayed when it ends, so every pump steps through at once.',
  },
  {
    id: 'hoops.pumpBallHandOn', label: 'Pump fake: the ball stays in the hands (1) / back to the dribble at once (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/pumpHold.ts PUMP_BALL_HAND_ON',
    hint: 'On: the ball stays in the hands while the pump plays, and the step-through takes it from there. Off (as before): the dribble restarts the frame after the pump and the ball drops loose.',
  },
  {
    id: 'hoops.escapeReadOn', label: 'Step-back escape reads the man (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts ESCAPE_READ_ON',
    hint: 'On: a step-back beats a man on his heels or off balance (he is late), never a set man or one coming at you. Off: as before.',
  },
  {
    id: 'hoops.escapeRead3v3On', label: '3v3 step-back reads the man, his backpedal runs on (1) / reads nobody, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts ESCAPE_READ_3V3_ON',
    hint: 'On: in 3v3 a step-back beats a man on his heels or off balance like 1v1, and he carries the backpedal he was in before he recovers. Off: as before.',
  },
  {
    id: 'hoops.escapeLateCarry', label: '3v3 step-back: a beaten man carries this share of his speed', def: 0.7, min: 0, max: 1, step: 0.05, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts ESCAPE_LATE_CARRY',
    hint: 'Through the late window the man the 3v3 step-back beat keeps backpedalling at this share of his speed. 0 = he brakes at once and stands.',
  },
  {
    id: 'hoops.trapReadOn', label: 'Trap: a cross splits an open gap, is stripped on the closed side (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts TRAP_READ_ON',
    hint: 'On: a crossover in a double team splits the two men when a body fits between them, and is a steal thrown into a man on the closed side (the owner rule). Off: as before.',
  },
  {
    id: 'hoops.escapeLateSec', label: 'Escape: a beaten man is late by', def: 0.7, min: 0.1, max: 1, step: 0.05, unit: 's', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts ESCAPE_LATE_SEC',
    hint: 'How long a defender who bit stays where the escape left him before he recovers.',
  },
  {
    id: 'hoops.trapGapMinM', label: 'Trap: extra room a split needs', def: 0, min: 0, max: 1, step: 0.05, unit: 'm', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts TRAP_GAP_MIN_M',
    hint: 'Beyond the room a body needs to pass between the two trappers (2.2 m apart). Tighter than that, the trap is shut.',
  },
  {
    id: 'hoops.escapeStripReachM', label: 'Trap: a cross into a man this close is stripped', def: 1.5, min: 0.8, max: 2.2, step: 0.05, unit: 'm', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts ESCAPE_STRIP_REACH_M',
    hint: 'A crossover thrown toward a trapper inside this, with the gap shut, is a steal (the owner rule).',
  },
  {
    id: 'hoops.trapSqueezeOn', label: 'Trap: the handler can squeeze between the two men (1) / the full body standoff (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts TRAP_SQUEEZE_ON',
    hint: 'On: a split lets the handler shoulder through two trappers about 1.6 m apart. Off: they must be 2.2 m apart.',
  },
  {
    id: 'hoops.trapSqueezeM', label: 'Trap squeeze: body to body through the gap', def: 0.8, min: 0.55, max: 1.1, step: 0.05, unit: 'm', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts SQUEEZE_STANDOFF_M',
    hint: 'How close the handler passes each trapper on a split (the trap must be twice this apart).',
  },
  {
    id: 'hoops.trapSqueezeSec', label: 'Trap squeeze: lasts', def: 0.6, min: 0.2, max: 1.2, step: 0.05, unit: 's', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/escapeRead.ts SQUEEZE_SEC',
    hint: 'How long after the split cross the handler can slip between the two men.',
  },
  {
    id: 'hoops.dunkGatherOn', label: 'Drive dunk: gather the ball, then go up (1) / up on the press (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/dunkGather.ts DUNK_GATHER_ON',
    hint: 'On: the press gathers the last dribble into the hands, then the plant and the take-off. Off: up on the press, the ball flown to the palm.',
  },
  {
    id: 'hoops.dunkGatherMaxSec', label: 'Drive dunk: longest gather before the take-off', def: 0.3, min: 0.1, max: 0.5, step: 0.05, unit: 's', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/dunkGather.ts DUNK_GATHER_MAX_SEC',
    hint: 'The take-off waits for the ball at most this long after the press.',
  },
  {
    id: 'hoops.pumpEndsDribbleOn', label: 'Pump fake ends the dribble (1) / dribble again after (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/hoops/response/pumpHold.ts PUMP_ENDS_DRIBBLE_ON',
    hint: 'On: after a pump the ball stays in the hands and the feet are set: shoot, pass or step through. Off: the dribble comes back when the pump ends.',
  },
  {
    id: 'hoops.comboDunkOn', label: 'Euro step and hop step can end in a dunk (1) / never (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · gathers',
    source: 'lib/babylon/core/ComboFinish.ts COMBO_DUNK_ON',
    hint: 'On: the turbo held, fast, and the last step inside dunk range, the euro or the hop takes off into a dunk. Off: they end in a layup or floater, as before.',
  },
  {
    id: 'hoops.comboDunkMinMps', label: 'Footwork dunk: fastest drive needed', def: 3.4, min: 2, max: 6, step: 0.1, unit: 'm/s', group: 'Hoops · gathers',
    source: 'lib/babylon/core/ComboFinish.ts COMBO_DUNK_MIN_MPS',
    hint: 'How fast the drive must be at the press for a euro or hop to become a dunk.',
  },
  // ── lane/kit-tight (owner 2026-11-18: "make the clothes appear to be skin tight and not baggy ... right now it looks poofy") ──
  {
    id: 'kit.inseamShade', label: 'One-piece short: darker inseam panel (0 = none)', def: 0.55, min: 0, max: 1, step: 0.05, unit: '', group: 'Kit · fit',
    source: 'lib/babylon/core/inseamShade.ts INSEAM_SHADE',
    hint: 'How much darker the cloth between the legs is, so its stretch in a stride reads as a gusset panel. 0 = as before (no panel).',
  },
  {
    id: 'kit.layerGap', label: 'Shorts kept under the top (metres; 0 = off)', def: 0.006, min: 0, max: 0.03, step: 0.001, unit: 'm', group: 'Kit · fit',
    source: 'lib/babylon/core/fitTight.ts LAYER_GAP',
    hint: 'Where the top covers the shorts, the shorts are held at least this far under it, so they never show through the top. 0 = as before; ships 0.006 (owner 2026-12-01), which removes the dark marks on the new jersey lower back.',
  },
  {
    id: 'kit.setLiftScale', label: 'New garments: lift off the body (share of today)', def: 0.5, min: 0, max: 1, step: 0.05, unit: '', group: 'Kit · fit',
    source: 'lib/babylon/core/fitTight.ts SET_LIFT_SCALE',
    hint: 'Only the Blender-made one-piece short and new jerseys. 1 = today (13 mm tops, 20 mm shorts, plus the edge flare). Lower sits them closer to the body.',
  },
  {
    id: 'kit.fitTightness', label: 'Clothes fit: as before (0) to skin-tight (1)', def: 0, min: 0, max: 1, step: 0.05, unit: '', group: 'Kit · fit',
    source: 'lib/babylon/core/fitTight.ts FIT_TIGHTNESS',
    hint: 'How close the worn tee and shorts sit on the body. 0 = as before (about 3 cm off the skin). 1 = 8 mm off it everywhere but the hems, cuffs and leg openings.',
  },
  // ── coast-islands (2026-11-18, NEW): the Coast & Islands zone, phase A (docs/COAST-ISLANDS-PLAN.md). New behaviour only: no
  //    shipped number moves. coast.streamOn 0 is the measuring control (every piece at full detail), not a way to play.
  {
    id: 'coast.streamOn', label: 'Coast zone: stream the 64 m pieces (1) / draw every piece in full (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneView.ts COAST_STREAM_ON',
    hint: 'On: fine ground and every prop only round you, coarse ground and the tall props further out. Off: everything in full, the phone budget control.',
  },
  {
    id: 'coast.streamFull', label: 'Coast zone: full-detail ring (pieces)', def: 1, min: 0, max: 3, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneLayout.ts COAST_STREAM_FULL',
    hint: 'How many 64 m pieces out from yours are drawn in full. 1 = the 3 by 3 round you (the phone plan).',
  },
  {
    id: 'coast.streamLod', label: 'Coast zone: low-detail ring (pieces)', def: 2, min: 0, max: 5, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneLayout.ts COAST_STREAM_LOD',
    hint: 'Out to this many pieces the ground is coarse and only palms and sea stacks stand. 2 = the 5 by 5 (the phone plan).',
  },
  {
    id: 'coast.streamKeep', label: 'Coast zone: keep a piece this far past its ring', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneLayout.ts COAST_STREAM_KEEP',
    hint: 'Hysteresis: a piece drops its detail only this many pieces after leaving its ring, so walking along an edge does not flicker.',
  },
  {
    id: 'coast.deepWaterTurnBack', label: 'Coast zone: deep water turns you back (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneWorld.ts COAST_DEEP_WATER_TURN_BACK',
    hint: 'A jump that ends over water deeper than you can wade puts you back where you could stand. Off = the raw movement sim, for probes.',
  },
  // ── coast-b (2026-11-18, NEW): the Coast zone, phase B — the partner, the creatures, the log. No shipped number moves.
  {
    id: 'coast.partnerOn', label: 'Coast zone: one partner walks with you (1) / you walk alone (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zonePartner.ts COAST_PARTNER_ON',
    hint: 'Your Adventure partner follows you through the zone (a player with none gets the default creature on loan). Off = phase A.',
  },
  {
    id: 'coast.partnerCatchupM', label: 'Coast zone: partner catches up past', def: 24, min: 8, max: 64, step: 1, unit: 'm', group: 'Coast · zone',
    source: 'lib/adventure/coast/zonePartner.ts COAST_PARTNER_CATCHUP_M',
    hint: 'Left this far behind (you outrun it on a long sprint), the partner reappears a few steps behind you on your path.',
  },
  {
    id: 'coast.partnerStuckSec', label: 'Coast zone: a blocked partner comes back after', def: 1, min: 0.3, max: 5, step: 0.1, unit: 's', group: 'Coast · zone',
    source: 'lib/adventure/coast/zonePartner.ts COAST_PARTNER_STUCK_SEC',
    hint: 'A partner held up by something (a deck side, a rock) for this long, while more than 6 m behind, reappears on your path.',
  },
  {
    id: 'coast.creaturesOn', label: 'Coast zone: creatures live in the zone (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneCreatures.ts COAST_CREATURES_ON',
    hint: 'The placeholder creatures wander near home and can be logged. Off = an empty zone, as in phase A.',
  },
  {
    id: 'coast.logSeenM', label: 'Coast zone: a creature is seen within', def: 16, min: 4, max: 40, step: 1, unit: 'm', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneCreatures.ts COAST_LOG_SEEN_M',
    hint: 'Coming this close puts a creature in your log as seen.',
  },
  {
    id: 'coast.logMeetM', label: 'Coast zone: a creature is met within', def: 3, min: 1, max: 8, step: 0.5, unit: 'm', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneCreatures.ts COAST_LOG_MEET_M',
    hint: 'Walking right up to a creature marks it as met in your log.',
  },
  // ── coast-d (2026-11-18, NEW): the Coast zone, phase D — the harbour town, the sports spots, the side quests.
  {
    id: 'coast.streamSliced', label: 'Coast zone: crossing into a piece spreads its building over frames (1) / does it all at once (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneView.ts COAST_STREAM_SLICED',
    hint: 'The fine ground of the pieces you walk into and the palms and rocks there arrive one job a frame (the coarse ground meanwhile), so a crossing is not one long frame. Off by default: no measured win on the rig; try on a real phone.',
  },
  {
    id: 'coast.zoneGrow', label: 'Coast zone: the four pieces past Reef Rock, the sandbank and Gull Key (1) / phase A zone (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneLayout.ts COAST_ZONE_GROW',
    hint: 'A 2 by 2 block of 64 m pieces north-west of Reef Rock: open sea, a sandbank you can wade from Reef Rock, and a small palm islet. 0 = the 6 by 6 zone of phases A to D.',
  },
  {
    id: 'coast.prewarmLate', label: 'Coast zone: compile the shaders of models that land after the load as they land (1) / on first sight (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneView.ts COAST_PREWARM_LATE',
    hint: 'The palms and rocks, the market and each townsperson: their shaders compile when they arrive, not on the frame you first see them mid-walk. Ships 0: on the rig it doubled the compile time and the worst frame was no better.',
  },
  {
    id: 'coast.townOn', label: 'Coast zone: the harbour town (1) / the bare beach (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneTown.ts COAST_TOWN_ON',
    hint: 'Houses, a market strip and townsfolk beside the dock. Off = phase B, and no quests.',
  },
  {
    id: 'coast.townsfolk', label: 'Coast zone: townsfolk in town', def: 4, min: 0, max: 4, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneTown.ts COAST_TOWNSFOLK',
    hint: 'Each is a full body with its own textures (a phone cost, measured). Fewer = fewer quest givers.',
  },
  {
    id: 'coast.townLoadAfterSec', label: 'Coast zone: seconds after you can move before the market and townsfolk load', def: 0.5, min: 0, max: 10, step: 0.5, unit: 's', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneTown.ts COAST_TOWN_LOAD_AFTER_SEC',
    hint: 'Keeps the two big town downloads out of the wait before you can move. 0 = load them with the zone.',
  },
  {
    id: 'coast.sportsOn', label: 'Coast zone: sports spots open their games (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneTown.ts COAST_SPORTS_ON',
    hint: 'Surf, beach volleyball, golf and the kart, one tap each, and back to the same spot after.',
  },
  {
    id: 'coast.questsOn', label: 'Coast zone: townsfolk give quests (1) / only say hello (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneQuests.ts COAST_QUESTS_ON',
    hint: 'Three small quests, saved with your Adventure progress.',
  },
  // ── lane/open-world-2 (2026-12-08), open-world pass phase 2: riding the partner on the Coast. Ships OFF (nobody has seen it yet). ──
  {
    id: 'coast.rideRule', label: 'Coast zone: riding — off (0) / its creature stage decides (1) / any creature partner carries you (2)', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneRide.ts COAST_RIDE_RULE',
    hint: 'The Ride button beside your partner (D-pad down / 2). A ridden mount swims: ride straight across the sea between the islands. You get off only where you can stand.',
  },
  {
    id: 'coast.wayfinding', label: 'Coast zone: the mini-map and your quest goal (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneWayfinding.ts COAST_WAYFINDING',
    hint: 'A map of the land, the shallows, the dock, the bridge and the spots, north up, top centre. Your quest goal is the gold ring, with a line to it from you.',
  },
  {
    id: 'coast.richGround', label: 'Coast zone: richer ground colour, paths and more dressing (1) / as shipped (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneDressing.ts COAST_RICH_GROUND',
    hint: 'On: the sand and grass vary, a tide line, worn paths between the places, pale wading lines with marker rocks, reef patches, undergrowth and a back grove. Reload to apply.',
  },
  {
    id: 'coast.assetDetail', label: 'Coast zone: detailed houses, boat, deck lanterns and sports markers (1) / as shipped (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneAssets.ts COAST_ASSET_DETAIL',
    hint: 'On: windows, flower boxes, steps, awnings and chimneys on the houses; windows, rails, a mast and fenders on the boat; a lantern on every third post; a board rack, net strings, tee markers, start lights. Reload to apply.',
  },
  {
    id: 'coast.postsInDeck', label: 'Coast zone: the dock and bridge posts drawn inside the decks one mesh (1) / as their own draw (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneView.ts COAST_POSTS_IN_DECK',
    hint: 'Quality wave 11. Frees one draw on the Coast (the place counts 87 of 87, with no room for the activity marker). The same posts in the same places, tinted dark instead of a flat brown. Reload to apply. Unseen.',
  },
  {
    id: 'coast.creatureAware', label: 'Coast zone: the creatures notice you (1) / wander past you (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneCreatures.ts COAST_CREATURE_AWARE',
    hint: 'On: the Shellhopper comes over to you, the Ember Gull and the Palm Glider watch you walk up but bolt if you run at them, the Reef Stone turns to keep you in view. Reload to apply.',
  },
  {
    id: 'coast.gulls', label: 'Coast zone: gulls wheeling overhead', def: 8, min: 0, max: 16, step: 1, unit: 'gulls', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneAmbient.ts COAST_GULLS',
    hint: 'How many gulls circle over the Landing, the islands and the surf. One draw and two triangles a gull. 0 is the shipped empty sky. Reload to apply.',
  },
  {
    id: 'coast.seaGlass', label: 'Coast zone: twenty pieces of sea glass to find (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneFinds.ts COAST_SEA_GLASS',
    hint: 'On: a small teal gem floats at twenty places across the beach, the town, the back land, the three islands and both wading lines. Walk over one to keep it. The count is saved with the creature log. Reload to apply.',
  },
  // lane/world-change (owner 2026-12-28, magical attacks that change the environment). Ships 0 until the owner has seen a film.
  {
    id: 'world.change', label: 'Coast zone: magic and slams change the ground (1) / nothing does (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneChangeOn.ts WORLD_CHANGE',
    hint: 'On: the Coast lends you four spells and a slam. Ice freezes a path over the sea, earth raises a wall (standing), a ramp (running) or a pillar (in the air), fire scorches and melts ice, light grows flowers, and a slam leaves a crater. It all mends by itself: stone 20 s, ice 30 s, craters 3 minutes. Houses, people, animals and the games grounds are never touched. Read when the place loads.',
  },
  {
    id: 'world.changeStory', label: 'Story worlds: your spells change the open ground between chapters (1) / they do not (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · roaming (pass 18)',
    source: 'lib/adventure/change/story/storyChangeOn.ts WORLD_CHANGE_STORY',
    hint: 'Needs fx.magicOne. On, with no chapter running, on World 1\'s field and last arena: your earth spell with no foe locked raises a wall, a ramp when you run or a pillar when you jump, for 20 seconds; the others leave their mark. Restless foes walk round stone, and break it if you shut yourself in. No craters there. Read when the place loads.',
  },
  {
    id: 'world.changeReact', label: 'Changes act on each other, the dark hides you, and light wakes the old lamps on Palm Key (1) / they do not (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/change/reactOn.ts WORLD_CHANGE_REACT',
    hint: 'Works with world.change, world.changeStory or world.changeSoft. On: water puts out scorch and a burning bush, fire dries a puddle, wind sweeps marks away, lightning runs through puddles that touch. In the story a foe loses you while you stand in a dark patch 5 m off or more. On the Coast five old lamps stand on Palm Key: light wakes them, and a lit one gives back energy. Read when the place loads.',
  },
  {
    id: 'world.changeShared', label: 'Your party stands on the same changed ground (1) / each player has their own (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/change/shared/sharedOn.ts WORLD_CHANGE_SHARED',
    hint: 'Needs a party server started with NETD_GROUND_ON=1; with any other you play alone, quietly. On, the ice, stone, craters and marks your party makes are there on every member\'s page, on the Coast and (with world.changeSoft) in Venice and Lanternside. Party only, never strangers, never recorded. What you break and the colour you bring back stay your own. Read when the place loads.',
  },
  {
    id: 'world.restore', label: 'Coast zone: three grey hollows that light brings back to colour (1) / all in colour (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneGrey.ts WORLD_RESTORE',
    hint: 'Needs world.change. On: the southern dunes, Reef Rock and Gull Key have lost their colour and no brush grows there. Touch one with light and the colour runs out from that spot, bushes spring up and flowers open. It stays for good, in the Adventure save. Read when the place loads.',
  },
  {
    id: 'world.breaks', label: 'Coast zone: rocks, palms, bushes, crates and an old ring of stones break (1) / they stand (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneBreaks.ts WORLD_BREAKS',
    hint: 'Needs world.change. On: a slam shatters rocks, fire or a slam fells a palm, fire burns a bush and passes to the next one, and it grows back after five minutes. New crates give back energy. A ring of old stones on Palm Key opens to a slam. Wood and stone stay broken until you leave and come back. Read when the place loads.',
  },
  {
    id: 'coast.playedProof', label: 'Coast zone: a game counts as played only from its end screen (1) / any arrival at the spot (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/spotReturn.ts COAST_PLAYED_PROOF',
    hint: 'On: the beach net quest needs a match played to its end screen, then Back to the coast. Off: opening the coast with a spot in the address counts, as before. Reload to apply.',
  },
  {
    id: 'coast.richSound', label: 'Coast zone: a sound for each event, and birdsong under the palms (1) / the sea and steps only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneSound.ts COAST_RICH_SOUND',
    hint: 'On: a cue when you find or meet a creature, finish a quest, step into a spot, get on or off your partner, or pick up sea glass; birds sing near the palms. Needs the ocean bed on. Reload to apply.',
  },
  // ── lane/kit-numbers (2026-11-19): the player's number and name printed on the new court jerseys ──
  {
    id: 'kit.jerseyDecals', label: 'Court jerseys: print the number and name (1) / blank (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Kit · fit',
    source: 'lib/babylon/core/jerseyDecals.ts JERSEY_DECALS',
    hint: 'On: the new basketball and football jerseys carry the player number on the chest and back and the name across the back. Off: a blank jersey, as before.',
  },
  // ── lane/improve-hoops-2 (2026-11-22, docs/IMPROVE-10-PHASE-AUDIT.md phase 3): the bodies' clips, built faster at load ──
  {
    id: 'perf.poseClipFast', label: 'Load: a solved arm or leg recomputes only that limb (1) / the whole body (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/anim/poseClip.ts POSE_CLIP_FAST',
    hint: 'How the bodies build their moves while a game loads. The moves come out the same either way; on is faster. Off: as before.',
  },
  {
    id: 'perf.poseClipShare', label: 'Load: bodies with the same build share their solved moves (1) / each solves its own (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/anim/poseClip.ts POSE_CLIP_SHARE',
    hint: 'A second body with the same skeleton copies the first one\'s moves instead of working them out again. Off: every body works out its own, as before.',
  },
  {
    id: 'perf.onlookerClipsOnly', label: 'Load: people watching build only their idle and cheer (1) / every move (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/visual/onlookerClips.ts ONLOOKER_CLIPS_ONLY',
    hint: 'The crowd on the rail only ever stands and cheers, so on it skips building the rest. They look the same. Off: as before.',
  },
  // ── lane/improve-hoops-2 (2026-11-22, phase 4): hoops rules, one way in both modes ──
  // ── lane/rig-bar-whistle (2026-12-25): the whistle stops the play, both modes, both teams ──
  {
    id: 'hoops.whistleStopsPlay', label: 'A whistle stops the play: no shot or dunk until the ball is handed over (1) / play went on under it (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rules',
    source: 'lib/babylon/hoops/whistle.ts WHISTLE_STOPS_PLAY',
    hint: 'After a charge, three seconds, a hand check or a reach the ball changes hands a moment later. Until now a player could still jump in that moment, and lost the ball while hanging on the rim. On: nothing starts after the whistle, a body in the air lands first, and a basket by the team that was called does not count.',
  },
  // ── lane/rig-bar-dead (2026-12-25): from a counted basket to the check-up nothing is called, both modes, both teams ──
  {
    id: 'hoops.dunkNoTurn', label: 'A dunker keeps looking the way he took off (1) / he turns half round under the ring (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/hoops/dunkTurn.ts DUNK_NO_TURN',
    hint: '1v1 and 3v3, both sides, every body. A dunker passes right under the ring and always turned to face it, so he spun half round while he hung. On: he looks along the line he jumped on until he lands. Where he flies, the ball and the odds are the same.',
  },
  {
    id: 'hoops.madeBallClear', label: 'A dunked ball leaves the net past the player who lands under it (1) / toward the court, through him (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/hoops/madeBallWay.ts MADE_BALL_CLEAR',
    hint: '1v1 and 3v3. After a finger body hung, the ball drifts as fast as before, only to the other side of the ring from the nearest body. After a dunk without a hang, on every body, it goes straight away from him and nearly three times as fast (2.6 m/s, was 0.9), or it falls on his arms. It falls at the same speed. The points, the rebound and who gets the ball do not change.',
  },
  {
    id: 'hoops.slamReach', label: 'A dunk takes the ball over the ring in the hand: the reach is on time, the wrist lays back, the body goes as high as the arm needs (1) / the hand lets go under the ring (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/hoops/slamOver.ts SLAM_REACH',
    hint: '1v1 and 3v3, both teams, standing and running, every dunk, with a hang on the rim or without. Not the Dunk Contest. The arm trailed behind its own clip and today\'s jump leaves even a straight arm short of the ring. On: the hand arrives with the dunk and the body rises by what the arm lacks, 35 cm at the most; no bone is stretched. The time and the make chance stay as they are.',
  },
  {
    id: 'hoops.slamOver', label: 'A dunked ball goes straight through the ring (1) / it floats above the ring for a third of a second first (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/hoops/slamOver.ts SLAM_OVER',
    hint: '1v1 and 3v3. Once the hand has let go, the ball crossed the lip at 1 m/s and sat above the ring for up to 28 frames. On: at the pace of a slam. Goes with hoops.slamReach.',
  },
  {
    id: 'hoops.dunkBounceLow', label: 'A dunked ball bounces up to about 2.3 m (1) / it bounces back up over the ring (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/hoops/madeBallWay.ts DUNK_BOUNCE_LOW',
    hint: '1v1 and 3v3. Out of the net at 8.2 m/s instead of 11.5, so it comes up to about 2.3 m instead of 3.5. A poster and a showtime slam keep their own speeds. Not the Dunk Contest.',
  },
  {
    id: 'hoops.slamBounceLow', label: 'After a poster or a showtime slam the ball bounces up to about 2.3 m (1) / it flies up out of the picture (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/hoops/madeBallWay.ts SLAM_BOUNCE_LOW',
    hint: '1v1 and 3v3. The speed through the net stays, 80 mph for a poster. Only what the floor gives back is held: it was up to 24 m over the ring. Not the Dunk Contest.',
  },
  {
    id: 'hoops.mateDunk', label: 'A teammate dunks a lob or a putback for real, from the hand through the ring (1) / he hops and the ball leaves where he caught it (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/hoops/slamOver.ts MATE_DUNK',
    hint: '3v3 only. He flies as the rival does and the ball goes down with his hand; goes with hoops.slamReach. The make chance stays as it is. The points come when he lands, about half a second later than today, and the next possession a second after that. From farther out than 3.4 m he keeps the hop.',
  },
  {
    id: 'hoops.standDunkHolds', label: 'A standing dunk keeps the ball in his hands and flies from where he stands (1) / a tap of the stick can take the ball out of them (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/hoops/standDunk.ts STAND_DUNK_HOLDS',
    hint: '1v1 and 3v3. A short lean of the stick with the dunk button was also read as a jab in the squat before the flight: the ball stayed behind in the air while he went up without it, and he jumped back to where he had pressed. On: no jab while he shoots, gathers, spins or dunks, and the flight begins where he stands.',
  },
  {
    id: 'hoops.noCallAfterBasket', label: 'After a basket no foul is called until the check-up (1) / the referee could still take the ball away (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rules',
    source: 'lib/babylon/hoops/whistle.ts NO_CALL_AFTER_BASKET',
    hint: 'Between a basket that counted and the check-up the play is over. Until now a charge, a reach, three seconds or a line call in that moment still gave the ball to the other side. On: the bodies still bump, nobody whistles, and the ball goes where the basket sends it.',
  },
  {
    id: 'hoops.makeBeatHoldsShot', label: '1v1: no shot in the beat after your make (1) / a shot can start (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rules',
    source: 'lib/babylon/hoops/oneRule.ts MAKE_BEAT_HOLDS_SHOT',
    hint: 'After you score, the ball is yours under the rim for a moment before the check. On: a shot pressed then waits for the check. Off: it went up and could not count.',
  },
  {
    id: 'hoops.rivalChaseAroundBody', label: '1v1 rival: chase a loose ball round a body in the way (1) / straight at it (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rules',
    source: 'lib/babylon/hoops/boardChase.ts RIVAL_CHASE_AROUND_BODY',
    hint: 'When someone stands between him and a rebound and he makes no ground for half a second, he steps round them. Off: he keeps pushing straight.',
  },
  {
    id: 'hoops.driveByHandOn', label: '3v3: the drive-by steal must reach the ball (1) / any pass-by poke (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rules',
    source: 'lib/babylon/hoops/steals.ts DRIVE_BY_HAND_ON',
    hint: 'Your feel call. On: running past the driver with a poke only steals if your hand can get to his ball, like any poke. Off: as before. Ships ON (owner 2026-12-01).',
  },
  {
    id: 'hoops.spinShotCutsHalf', label: 'Both modes: a shot can cut the spin from its half (1) / waits for the spin (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · rules',
    source: 'lib/babylon/hoops/oneRule.ts SPIN_SHOT_CUTS_HALF',
    hint: 'Your feel call. On: shoot in the second half of a spin and the shot goes at once, in 1v1 and 3v3 alike. Off: the shot waits for the spin to finish.',
  },
  // ── lane/improve-hoops-2 (2026-11-22, phase 10): online 3v3. NOTE: the session gate keeps overrides OFF in online runs, so the default is what plays ──
  {
    id: 'net.remoteOffence', label: 'Online 3v3: a friend on a seat passes and shoots with their own buttons (1) / the AI decides (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Online play',
    source: 'lib/net/knobs.ts NET_REMOTE_OFFENCE',
    hint: 'On: the body a friend plays brings the ball up, passes where they point and shoots when they press. Off: they move and defend, the AI picks the passes and shots.',
  },
  // ── lane/improve-screens (2026-11-22, docs/IMPROVE-10-PHASE-AUDIT.md phases 1, 2, 6): the game shell and the screens ──
  {
    id: 'ui.stageFitsHeader', label: 'Phone upright: the game takes the screen the header leaves (1) / sized for a one-row header (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/stageFit.ts STAGE_FITS_HEADER',
    hint: 'On: the stage reads the real height of the header above it, so the bottom of the game and the move stick stay on the screen. Off: the old 100dvh less 3.25rem box, which ran off the bottom of an upright phone.',
  },
  {
    id: 'ui.touchTargets44', label: 'Touch: Venice hint above the buttons, 44 px taps on the dunk chips, story SKIP, workout ticks (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/touchTargets.ts TOUCH_TARGETS_44',
    hint: 'On: the Venice first-visit hint sits under the mini-map, clear of DASH and JUMP; the dunk MIX, MC and CC chips, the story SKIP and choices and the workout tick boxes each get a tap box of at least 44 px (same look, same words). Off: each as before.',
  },
  // ── lane/look-screens (2026-11-24, docs/LOOK-PASS-AUDIT.md lane A; owner: "Let's do a pass where we improve how things look.") ──
  {
    id: 'ui.compactGameHeader', label: 'Phone upright: one-row game header, its tools in the dots menu (1) / the wrapping header (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/compactHeader.ts COMPACT_GAME_HEADER',
    hint: 'Phase A1. On a phone held upright the game header is one row (back, title, pause); BODY, the PRQ line, the graphics choice and full screen move into the dots menu on the stage, and the PRQ line there says Not measured yet instead of a NOT MEASURED badge. Sideways, desktop and the stream view are unchanged. Off: the header wraps to three rows, as before.',
  },
  {
    id: 'ui.hudZonesUpright', label: 'Phone upright, hoops: one HUD layout - lines under the score, the hint in the deck, the rest in the dots menu (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/hudZones.ts HUD_ZONES_UPRIGHT',
    hint: 'Phase A2. On a phone held upright the hoops HUD keeps off the players and the rim: the call, the MC line and the shot meter hang under the score row; in 1v1 the hint sits in the deck where the empty d-pad was (gone in 1v1 and 3v3: those modes read no d-pad); the Dunk field board, its prop, specials and signature chips and the MIX, MC and CC switches move into the dots menu. Sideways and desktop unchanged. Off: the upright HUD as before.',
  },
  {
    id: 'ui.deckFadeOverBody', label: 'Phone upright: the action buttons drawn see-through (opacity; 1 = solid, as before)', def: 0.5, min: 0.35, max: 1, step: 0.05, unit: '', group: 'Screens · phone',
    source: 'lib/ui/hudZones.ts DECK_FADE_OVER_BODY',
    hint: 'Phase A2, ships at 0.5 (owner 2026-12-01; was 1). Below 1 the upright touch deck draws its action buttons (the diamond and TURBO) at this opacity so a player behind them shows through. It does not know where the players are, so it fades always: a look call for the owner. 1 = the solid deck, as before.',
  },
  {
    id: 'ui.placeLoadingCard', label: 'Venice, the Coast and the arena load on the branded card (1) / on a black screen with one line (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/placeLoading.ts PLACE_LOADING_CARD',
    hint: 'Phase A3. While Venice, the Coast or the Physics Arena builds, the start screen look every hoops game has: the venue art that ships, the place name, the loading line word for word and a bar. Drawn by the shared play layout until the place is ready, or steps aside for its error line. Off: the black screen and one line, as before.',
  },
  {
    id: 'ui.firstRunCard', label: 'Try page birth date on the sign-up card: crest, panel and glow (1) / the bare form (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/firstRun.ts FIRST_RUN_CARD',
    hint: 'Phase A3, ships ON (owner 2026-12-01). Same words, same age rule. A look call for the owner: on the phone rig the page first painted a little later with it (median 24 percent, inside the run to run noise of the other pages but over the 10 percent bar). Not a play page, so the panel cannot change it: the shipped value, changed by a commit.',
  },
  {
    id: 'ui.compactAppHeader', label: 'Phone: the app top bar level ring only with a number; Play doors in two columns (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/firstRun.ts COMPACT_APP_HEADER',
    hint: 'Phase A3. The PRQ ring is drawn once it has a number (never an empty ring and a dash), and the Play screen six doors are an even two-column grid on a phone. Wider screens unchanged. Not a play page: the shipped value, changed by a commit.',
  },
  {
    id: 'ui.oneStartCard', label: 'Start card: title, one start button, the rest under Settings (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/firstRun.ts ONE_START_CARD',
    hint: 'Quality plan Q6. ON since the owner answer of 2026-12-26 (Yes, switch it on). At 1 the controls table and every picker fold under one Options button, the start button is the one cyan and the mode colour is on its title. 0 = the card as it was. Not a physics number.',
  },
  {
    id: 'ui.cardOverlapFixes', label: 'USB line in the dots menu upright, end title balanced, home fits sideways, sign-in glow not cut (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/firstRun.ts CARD_OVERLAP_FIXES',
    hint: 'Phase A3. Before play on an upright phone the USB controller line sat on the loading card venue line: it is in the dots menu there (same words). The results card title wraps balanced, so no word is left alone. The home page fits a phone held sideways (PLAY NOW on the first screen) and the sign-in card glow is no longer cut. Off: as before.',
  },
  {
    id: 'try.prefetchDunk', label: 'Try page: load the first dunk while the birth date is asked (1) / only after the answer (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/try/prefetchDunk.ts TRY_PREFETCH_DUNK',
    hint: 'On: the dunk code and its first files are fetched into the browser cache while a guest gives the birth date (plain file requests, no cookies, nothing about the visitor). Ships ON (owner 2026-12-01; the measured cut was about 12 percent). Off: nothing is requested until the answer, as before. The try page has no feel panel: change it by a commit.',
  },
  // ── lane/physics-arena (2026-11-23, owner: "a live physics play arena for the sport modes ... And POV"; docs/PHYSICS-ARENA-PLAN.md): all NEW ──
  {
    id: 'arena.on', label: 'Physics Arena chip on Play (1) / hidden (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_ON',
    hint: 'On: the Play screen shows the Physics Arena chip. Off: no chip; the arena still answers its own address.',
  },
  {
    id: 'arena.physicsHoops', label: 'Arena basketball on physics (1) / the shipped 1v1 (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_PHYSICS_HOOPS',
    hint: 'On: the arena plays 1v1 with a real ball, rim and glass. Off: the arena hoops door opens the shipped 1v1.',
  },
  {
    id: 'cam.pov', label: 'Arena camera button gives first person POV (1) / the usual toggle (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena · POV',
    source: 'lib/babylon/arena/arenaConfig.ts CAM_POV',
    hint: 'On: SELECT or C in the arena switches to your own eyes and back. Off: the camera button does what it does elsewhere.',
  },
  {
    id: 'arena.stepHz', label: 'Arena physics steps a second', def: 120, min: 60, max: 240, step: 30, unit: 'Hz', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_STEP_HZ',
    hint: 'More steps cost phone time; fewer let a fast ball skip further between checks.',
  },
  {
    id: 'arena.floorBounce', label: 'Arena ball bounce off the floor', def: 0.78, min: 0.5, max: 0.95, step: 0.01, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts FLOOR_BOUNCE',
    hint: 'Share of speed kept by a floor bounce. 0.78 passes the rule book drop test.',
  },
  {
    id: 'arena.rimBounce', label: 'Arena ball bounce off the iron', def: 0.55, min: 0.2, max: 0.9, step: 0.01, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts RIM_BOUNCE',
    hint: 'Lower is a softer rim: more rattles go in.',
  },
  {
    id: 'arena.boardBounce', label: 'Arena ball bounce off the glass', def: 0.62, min: 0.3, max: 0.9, step: 0.01, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts BOARD_BOUNCE',
    hint: 'Share of speed kept off the backboard.',
  },
  {
    id: 'arena.jumpVy', label: 'Arena jump shot take-off speed', def: 3.1, min: 2, max: 4.5, step: 0.05, unit: 'm/s', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts JUMP_VY',
    hint: 'How high and how long the jump is: the top of it is the release that flies true.',
  },
  {
    id: 'arena.shotArcDeg', label: 'Arena shot launch angle', def: 52, min: 40, max: 65, step: 1, unit: '°', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts SHOT_ARC_DEG',
    hint: 'The arc the hand throws at. Higher drops in steeper.',
  },
  {
    id: 'arena.backspinRps', label: 'Arena shot backspin', def: 2.2, min: 0, max: 5, step: 0.1, unit: 'turns/s', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts BACKSPIN_RPS',
    hint: 'Spin the ball leaves with. More spin, softer off the iron.',
  },
  {
    id: 'arena.bodyCarry', label: 'Arena timing: share of the body rise or fall the ball keeps', def: 0.3, min: 0, max: 1, step: 0.05, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts BODY_CARRY',
    hint: 'The timing: let go rising and the shot goes long, falling and it goes short. 0 = timing never matters.',
  },
  {
    id: 'arena.runCompensate', label: 'Arena shot on the move: drift the hand cancels', def: 0.85, min: 0, max: 1, step: 0.05, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts RUN_COMPENSATE',
    hint: '1 = a moving shot flies like a still one. Lower, the drift carries the ball.',
  },
  {
    id: 'arena.releaseNoise', label: 'Arena hand scatter', def: 0.05, min: 0, max: 0.3, step: 0.01, unit: 'm/s', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts RELEASE_NOISE',
    hint: 'The tremor of a human hand on every throw.',
  },
  {
    id: 'arena.aimAssist', label: 'Arena POV aim help', def: 0.8, min: 0, max: 1, step: 0.05, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts AIM_ASSIST',
    hint: 'POV only. 1 = every shot goes at the rim, 0 = exactly where you look.',
  },
  {
    id: 'cam.povEyeM', label: 'POV eye height when no head is found', def: 1.72, min: 1.4, max: 2.1, step: 0.01, unit: 'm', group: 'Physics arena · POV',
    source: 'lib/babylon/arena/arenaConfig.ts POV_EYE_M',
    hint: 'Where the eyes sit above the feet.',
  },
  {
    id: 'cam.povFovDeg', label: 'POV field of view across the screen', def: 82, min: 60, max: 110, step: 1, unit: '°', group: 'Physics arena · POV',
    source: 'lib/babylon/arena/arenaConfig.ts POV_FOV_DEG',
    hint: 'Wider sees more court, narrower feels closer.',
  },
  {
    id: 'cam.povBobM', label: 'POV head bob', def: 0, min: 0, max: 0.06, step: 0.005, unit: 'm', group: 'Physics arena · POV',
    source: 'lib/babylon/arena/arenaConfig.ts POV_BOB_M',
    hint: '0 = off, the default. Up and down with each stride when moving.',
  },
  {
    id: 'cam.povLookDegS', label: 'POV look speed', def: 150, min: 60, max: 360, step: 10, unit: '°/s', group: 'Physics arena · POV',
    source: 'lib/babylon/arena/arenaConfig.ts POV_LOOK_DEG_S',
    hint: 'How fast the right stick turns your view.',
  },
  {
    id: 'arena.dunks', label: 'Arena dunks and layups at the rim (1) / jump shots only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_DUNKS',
    hint: 'On: a run at the ring with the ball is a dunk the iron decides, a close shot a soft layup. Off: every shot a jump shot.',
  },
  {
    id: 'arena.physicsHands', label: 'Arena physics hands (1) / capsules only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_PHYSICS_HANDS',
    hint: 'On: every body has two solid hands that move where the hands are, so blocks and pokes happen by contact. Off: the capsules and the old poke. ON: owner 2026-12-01.',
  },
  {
    id: 'arena.physicsArms', label: 'Arena physics arms: none (0) / ball and bodies (1) / ball only (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_PHYSICS_ARMS',
    hint: 'Needs the physics hands. An upper arm and a forearm join each hand to the shoulder (solid capsules on IK). 1: they meet the ball and the other bodies (doubles the fouls). 2: the ball only. Hoops 1v1 and 3v3.',
  },
  {
    id: 'arena.floorGather', label: 'Arena loose ball on the floor can be gathered (1) / only off the floor (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_FLOOR_GATHER',
    hint: 'A bug fix (ON): a ball rolling or bouncing low within reach of the feet is picked up. Off: the old catch, which needed the ball 0.3 m up, so a rolling ball was nobody and the play chased it out.',
  },
  // ── lane/owner-calls-2 (a bug fix found when the arms shipped at 2) ──
  {
    id: 'arena.checkResetSec', label: 'Arena 3v3: a check pass knocked loose is checked again after (s; 0 = never)', def: 4, min: 0, max: 10, step: 0.5, unit: 's', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts CHECK_RESET_SEC',
    hint: 'A bug fix. Nobody moves during the check, so a check pass knocked loose by an arm or a hand was never gathered: it rolled off the floor and the game stood still. After this long the check is set again from the same side. 0 = never (the old stuck game).',
  },
  {
    id: 'arena.looseBallFair', label: 'Arena loose-ball foul only when clear (1) / on the closing speed alone (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_LOOSE_BALL_FAIR',
    hint: 'On: a loose-ball foul needs the runner at the foul speed AND a set player gone through or a player hit from behind; two players both going at the ball is a scramble. Off: any hard meeting over a loose ball.',
  },
  {
    id: 'arena.dunkJumpVy', label: 'Arena dunk take-off speed', def: 4.3, min: 3, max: 5.5, step: 0.05, unit: 'm/s', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts DUNK_JUMP_VY',
    hint: 'How high a dunk goes: too low and the ball never gets over the ring.',
  },
  {
    id: 'arena.knockdowns', label: 'Arena knockdowns (1) / bodies only push (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_KNOCKDOWNS',
    hint: 'On: a body run into hard enough goes down for a moment and drops the ball. Off: bodies only push. ON: owner 2026-12-01.',
  },
  {
    id: 'arena.fouls', label: 'Arena fouls called (1) / no whistle (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_FOULS',
    hint: 'On: foul-speed contact is whistled by the shared referee rules (charge, blocking foul, shooting foul, loose-ball foul); the ball goes to the check.',
  },
  {
    id: 'arena.knockMps', label: 'Arena knockdown: the speed of the body running in', def: 5, min: 3, max: 9, step: 0.1, unit: 'm/s', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts KNOCK_MPS',
    hint: 'How fast a body must run into another to put it down (a sprint is 6, a jog 4.4). A body in the air goes down at 72% of it.',
  },
  {
    id: 'arena.downSec', label: 'Arena time on the floor after a knockdown', def: 1.3, min: 0.6, max: 3, step: 0.05, unit: 's', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts DOWN_SEC',
    hint: 'How long a knocked-down body is out of the play, the get-up included.',
  },
  {
    id: 'arena.soccer', label: 'Arena soccer tab (1) / hoops only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_SOCCER',
    hint: 'On: the Physics Arena has a Soccer tab — 1v1 in a small cage on real ball physics (curl, drag, posts). Off: hoops only.',
  },
  {
    id: 'arena.soccer3v3', label: 'Arena soccer: 3v3 with keepers (1) / 1v1 (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_SOCCER_3V3',
    hint: 'On: the Soccer tab opens 3v3 with a keeper each side (saves by the gloves\' contact). Off: the 1v1.',
  },
  {
    id: 'arena.soccerApron', label: 'Arena soccer floor past the boards (1) / the pitch alone (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_SOCCER_APRON',
    hint: 'On: a dark floor runs from the boards to the horizon (fills the void past the boards; hides the low sunset). Off: the pitch stands on its own 3 m margin. ON: the owner palette call, 2026-12-01.',
  },
  {
    id: 'arena.bodyLod', label: 'Arena soccer 3v3 bodies at a phone cost (1) / every body inked and casting (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_BODY_LOD',
    hint: 'Phone tier only. On: a body over 14 m from the camera draws no ink line, and only your man and the 3 bodies nearest the ball cast the sun shadow (all keep the contact shadow).',
  },
  {
    id: 'arena.teamRings', label: 'Arena 3v3 team-colour rings at the feet (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_TEAM_RINGS',
    hint: 'On: a ring in the side colour under every body in the soccer and hoops 3v3 (teal yours, red theirs): the kits do not say whose side a body is on.',
  },
  {
    id: 'arena.setV1', label: 'Arena set: the cage, lamps and benches round the court (1) / the court alone (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_SET_V1',
    hint: 'On: the shipped streetball cage, lamp poles and benches stand round the arena court, and the ground runs to the horizon. Off: the court alone (the look before 2026-12-01). ON: owner 2026-12-01.',
  },
  {
    id: 'arena.surroundV1', label: 'Arena middle distance: palms and tents past the walls (1) / empty ground (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_SURROUND_V1',
    hint: 'On: textured palms and market tents stand between the arena walls and the horizon, in every arena sport. Off: empty ground (the look before 2026-12-17).',
  },
  // ── lane/depth-world (the depth pass, phase 7: docs/DEPTH-PASS-AUDIT.md finding 5) ──
  {
    id: 'arena.horizonV1', label: 'Arena horizon past the walls: none (0) / stadium (1) / coast (2) / clifftop links (3)', def: 3, min: 0, max: 3, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_HORIZON_V1',
    hint: 'All four sports. A shipped baked backdrop photo stood on a ring 120 m out, its top faded into the sky, a floor running out to it, both in the mood haze. 0 = nothing past the walls (today). Which picture is the owner call.',
  },
  {
    id: 'arena.materialsV1', label: 'Arena glass backboard, goal nets and grass (1) / the pale slab, pale panels, flat floors (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_MATERIALS_V1',
    hint: 'On: the backboard is see-through glass with a painted border and square; the soccer goals have a real cord lattice; the pitch takes the shipped grass grain and the court a light grain. 0 = today.',
  },
  {
    id: 'arena.xpOn', label: 'Arena games count for XP and progress (1) / practice only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/sessions/arenaScore.ts ARENA_XP_ON',
    hint: 'On: each finished game is posted and the server rebuilds its score from the plays, paying XP and progress (no Lab Credits). Off: a practice court.',
  },
  {
    id: 'arena.soccer3v3Tab', label: 'Arena soccer 3v3 on a tab of its own (1) / no such tab (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Physics arena',
    source: 'lib/babylon/arena/arenaConfig.ts ARENA_SOCCER_3V3_TAB',
    hint: 'On (with the soccer tab on): a Soccer 3v3 tab after Soccer opens 3v3 with a keeper each side, and the Soccer tab stays the 1v1. Its games are not posted yet. Off: the arena as before.',
  },
  // ── lane/improve-world (2026-11-22, the 10-phase pass, phase 5): sound in the story and on the coast ──
  {
    id: 'story.sfxOn', label: 'Story: footsteps, hits, spells, the partner, camps, bosses and birds (1) / the wind bed and voices only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · flow',
    source: 'lib/babylon/adventure/audio/storySfx.ts STORY_SFX_ON',
    hint: 'Sound effects from the shipped sound kit and three sounds made in code (no new files), driven by the story host\'s own events. Mute and volume apply. 0 = the story was silent in play but for the wind and the spoken lines, as before.',
  },
  {
    id: 'coast.oceanBed', label: 'Coast zone: the sea bed, waves, gulls and footsteps (1) / no bed asked for, so the stadium crowd plays (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneSound.ts COAST_OCEAN_BED',
    hint: 'The zone asks for the ocean bed in its load as Venice does, with waves on the nearest shore, a gull now and then and steps on sand, boards or in the shallows. 0 = the harness started its stadium crowd on the first press, as before.',
  },
  // ── lane/improve-world (phase 7): Chapter 1 looks finished ──
  {
    id: 'story.worldDressed', label: 'Story: textured ground and stone, edge trims, rail posts and the nature kit (1) / plain colour blocks (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · flow',
    source: 'lib/babylon/adventure/world/dress.ts STORY_WORLD_DRESSED',
    hint: 'View only: no piece moves or changes size. The shipped ground textures on the tops, stone on the sides and blocks, a lip on each edge, a cap on each block, posts under the rails, and grass, bushes, rocks and trees from the shipped kit kept clear of where you play. 0 = the plain colours, as before. Ships ON (owner 2026-12-01, with the story phone budget row raised to the dressed World 1): its load and frame time are within noise on the phone rig.',
  },
  // ── lane/look-world (look pass C1): the story's light ──
  {
    id: 'story.gradeV2', label: 'Story: surface colours read as painted (1) / lifted pale (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · flow',
    source: 'lib/babylon/adventure/world/grade.ts STORY_GRADE_V2',
    hint: 'The story ground, blocks, walls, gates and dressing give their colours as screen colours, but the shared light treats them as light values and lifts them a second time, so the dark slate hub floor draws near white. 1 reads them as painted, so the world palette shows; the sun, sky and exposure are unchanged. 0 = as before. Ships ON: the owner chose it (2026-12-01).',
  },
  // ── lane/look-world (look pass C2): the story's first screens ──
  {
    id: 'story.titleCard', label: 'Story: title card and creature silhouettes (1) / control table and dots (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · flow',
    source: 'lib/babylon/adventure/story/titleCard.ts STORY_TITLE_CARD',
    hint: 'The READY screen as a title card: the route name, where you are, the chapter title large and START, with the same control table one tap away under CONTROLS. The partner picker shows each creature as the silhouette of its body in the game, not a dot. Same words. 0 = the screens as before.',
  },
  // ── lane/look-world (look pass C3): the Closet held sideways ──
  {
    id: 'ui.closetSideways', label: 'Closet held sideways on a phone: walkthrough beside the athlete (1) / over the athlete (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/closetSideways.ts CLOSET_SIDEWAYS',
    hint: 'On a short sideways screen (a phone held sideways) the Studio walkthrough card sits at the top of the editor beside the stage, as on an upright phone, instead of over the 3D athlete. Same card and steps. Tablets and desktops unchanged. 0 = as before.',
  },
  // ── lane/look-world (look pass C4): the Coast sea ──
  {
    id: 'coast.oceanSurface', label: 'Coast: living sea and shore foam (1) / flat sheet (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/shoreFoam.ts COAST_OCEAN_SURFACE',
    hint: 'The sea borrows the surf break shading: small chop bending the light and a fade toward the sky with distance (the sun glitter on a desktop only), and a foam line breathes where the water meets the sand. The water height and wading are unchanged. 0 = the flat sheet, as before.',
  },
  {
    id: 'venue.veniceGroundV2', label: 'Venice: weathered park slab and sand (1) / flat tiled planes (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/venice/groundV2.ts VENICE_GROUND_V2',
    hint: 'From the hub high camera the slab and the sand were one texture tiled flat to the horizon. 1 draws them as a grid whose vertex colour carries slow worn patches on the concrete and damp drifts on the sand, so the repeat breaks up. No texture added, the same draws. 0 = the flat planes, as before.',
  },
  // ── lane/depth-world (the depth pass, phase 8: docs/DEPTH-PASS-AUDIT.md finding 9) ──
  {
    id: 'venue.hubMidgroundV1', label: 'Venice hub: planter islands and tents in the middle distance (1) / the open square (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/venice/midground.ts HUB_MIDGROUND_V1',
    hint: 'Shipped kits only: eight planters with a short palm and two bushes each on the open concrete east of the courts, off every walk, solid when the hub solids are on, a soft footprint under each; two market tents on desktop. One draw a model. Owner 2026-12-02: ON (was 0). 0 = the open square, as before.',
  },
  {
    id: 'look.zoneHaze', label: 'Venice hub and Coast air: the mood haze (0) / the zone own, thicker (1)', def: 0.5, min: 0, max: 1, step: 0.25, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/zoneHaze.ts ZONE_HAZE',
    hint: 'The same aerial haze and colour the rig already lays (scene/Atmosphere), thickened on these two zones only: half gone at 110 m on the hub and 80 m on the Coast, against 244 to 296 m today, so the far courts and islands sit back. Between 0 and 1 a blend. A density only, every tier.',
  },
  // ── lane/improve-world (phase 9): the zone cameras ──
  {
    id: 'venue.camClearView', label: 'Coast and story camera: keeps out of the boat, houses, trees, rocks and walls (1) / passes through them (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/babylon/adventure/host/camera.ts VENUE_CAM_CLEAR_VIEW',
    hint: 'After the shared camera places itself, if a solid stands between you and it, or holds it, it comes in along its own line to just short of the solid. No camera distance, height, lag or FOV changes. 0 = the camera could end up inside the boat, as before.',
  },
  // ── lane/look-venues (look pass B1–B3, docs/LOOK-PASS-AUDIT.md): the hoops venues, the light and the edges ──
  {
    id: 'look.phoneAA', label: 'Phone edge smoothing: off as before (0) / FXAA always (1) / 2x MSAA (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Look · venues',
    source: 'lib/babylon/scene/QualityTier.ts PHONE_AA_DEFAULT',
    hint: 'Phones only (desktop already runs 4x MSAA). 0 = as before: no anti-aliasing on a phone, edges stair-step. 1 = the FXAA pass at every screen density. 2 = 2x multisampling on the main target. Applies on the next game load. ?aa=0, 1 or 2 overrides it for one load.',
  },
  {
    id: 'crowd.varietyV2', label: 'Crowd: each fan and card its own height and shade (1) / all alike as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · venues',
    source: 'lib/babylon/visual/crowd/crowdStands.ts CROWD_VARIETY_V2',
    hint: 'The shipped crowd bodies only. Standing fans and cards up to 7 percent taller or shorter, seated fans 2.5 percent; each 3D fan a little lighter or darker with a slight warm or cool cast. 0 = every fan the same height and shade, as before. Phones show cards only, so there it changes heights only. Applies on the next game load.',
  },
  {
    id: 'venue.courtDetailV2', label: 'Court lines and ground grain sharp into the distance (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · venues',
    source: 'lib/babylon/visual/CourtSurface.ts COURT_DETAIL_V2',
    hint: 'The painted court and the Venice set ground (concrete, sand) sampled with 16x anisotropic filtering instead of 4x (the court) and 8x (the ground), so the lines and grain hold at the play camera angle. No new texture, no colour change. 0 = as before. Applies on the next game load.',
  },
  // ── lane/sanctuary (2026-11-25; owner: "improve the sanctuary to feel like the chao gardens" — a feel benchmark only;
  // docs/SANCTUARY-PLAN.md): the partner's home garden, /play/sanctuary (unlisted). Each off value restores the slice before it ──
  {
    id: 'sanctuary.residentsOn', label: 'Sanctuary: the other species live in the garden (1) / your partner only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/knobs.ts SANCTUARY_RESIDENTS_ON',
    hint: 'On: the two species you did not pick live in the garden as hatchlings, so it is never empty. Off: your partner, and any Coast creature you have met, only. Applies on the next visit.',
  },
  {
    id: 'sanctuary.noticeM', label: 'Sanctuary: a creature notices you this near', def: 7, min: 2, max: 15, step: 0.5, unit: 'm', group: 'Sanctuary',
    source: 'lib/sanctuary/life.ts SANCTUARY_NOTICE_M',
    hint: 'Walk this close and a creature looks up; one that likes you runs over, a shy one watches you. Not again for 25 seconds.',
  },
  {
    id: 'sanctuary.careOn', label: 'Sanctuary: feed, pet and play (1) / look only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/knobs.ts SANCTUARY_CARE_ON',
    hint: 'On: the care card (pet, play, feed), fruit to pick from the trees, mood, fullness and hearts saved on this device. Off: the garden without care. Applies on the next visit.',
  },
  {
    id: 'sanctuary.careR', label: 'Sanctuary: the care card shows this near a creature', def: 2.8, min: 1.5, max: 5, step: 0.1, unit: 'm', group: 'Sanctuary',
    source: 'lib/sanctuary/knobs.ts SANCTUARY_CARE_R',
    hint: 'How close you stand to a creature for its card (name, mood, hearts, the care buttons) to show.',
  },
  {
    id: 'sanctuary.fruitRegrowSec', label: 'Sanctuary: a picked fruit grows back after', def: 45, min: 5, max: 600, step: 5, unit: 's', group: 'Sanctuary',
    source: 'lib/sanctuary/knobs.ts SANCTUARY_FRUIT_REGROW_SEC',
    hint: 'Each fruit tree holds three. A picked one grows back after this long.',
  },
  {
    id: 'sanctuary.basketMax', label: 'Sanctuary: the most fruit you carry', def: 6, min: 1, max: 6, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/knobs.ts SANCTUARY_BASKET_MAX',
    hint: 'All three kinds together. A full basket picks nothing more until you feed someone.',
  },
  {
    id: 'sanctuary.growthLookOn', label: 'Sanctuary: the partner shows the line its care leans to (1) / no line marks (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/growth.ts SANCTUARY_GROWTH_LOOK_ON',
    hint: 'From stage 1, the partner body grows the mark of its line: horns and mass (strength, power), longer legs, ears and wings (speed, agility), or a glowing crest (the rest), and its card names the line. Off: no marks; the body still shows its stage size.',
  },
  {
    id: 'sanctuary.careTrainOn', label: 'Sanctuary: care trains the partner stats and stage (1) / care is the garden only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/growth.ts SANCTUARY_CARE_TRAIN_ON',
    hint: 'ON since the owner pick of 2026-12-01 (Turn it on). Each fruit, play and pet trains the partner through the Evolution Garden rules (red fruit power, blue agility, gold focus, play speed, a pet recovery; each species takes to some of these), at most 7 training XP a day: stage 1 in about four days of care, stage 2 in about a week more. 0 = care is the garden only, as before. Applies on the next visit.',
  },
  {
    id: 'sanctuary.careTrainScale', label: 'Sanctuary: how much one care action trains', def: 1, min: 0.1, max: 2, step: 0.1, unit: 'x', group: 'Sanctuary',
    source: 'lib/sanctuary/growth.ts SANCTUARY_CARE_TRAIN_SCALE',
    hint: 'With care training on: one care action as a fraction of a full training session in the Evolution Garden. The daily cap still holds.',
  },
  {
    id: 'sanctuary.careBondOn', label: 'Sanctuary: care raises the partner bond (1) / bond grows in the Adventure only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/growth.ts SANCTUARY_CARE_BOND_ON',
    hint: 'ON since the owner pick of 2026-12-01 (Turn it on). Each care action raises the bond by 0.5, at most 2 a day. The bond sets the fusion tier (the first tier at 10). 0 = bond grows in the Adventure only, as before. Applies on the next visit.',
  },
  {
    id: 'sanctuary.renameOn', label: 'Sanctuary: rename your partner on its card (1) / the name from the picker only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/custom.ts SANCTUARY_RENAME_ON',
    hint: 'The partner card (its species, stage, line, bond, top three stats and days together) opens from its care card; with this on, a new name goes through the same name check as the picker.',
  },
  {
    id: 'sanctuary.tintOn', label: 'Sanctuary: the partner wears its chosen tint (1) / its element colour (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/custom.ts SANCTUARY_TINT_ON',
    hint: 'ON since the owner pick of 2026-12-01 (Turn them on). Chosen on the partner card: four placeholder tints until the owner picks colours, each opened by hearts (one to four), never bought or rolled. The choice is saved on this device. 0 = the element colour and no colour row, as before. Applies on the next visit.',
  },
  {
    id: 'sanctuary.accessoriesOn', label: 'Sanctuary: the partner wears its chosen accessory (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/custom.ts SANCTUARY_ACCESSORIES_ON',
    hint: 'ON since the owner pick of 2026-12-01 (Turn them on). Chosen on the partner card: a scarf, a bow, a cap or a bell built from simple shapes, each opened by hearts (one to four), never bought or rolled. 0 = none and no accessory row, as before. Applies on the next visit.',
  },
  {
    id: 'sanctuary.doorsOn', label: 'Sanctuary: its doors show, on Play and in the partner picker (1) / reachable by its address only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/door.ts SANCTUARY_DOORS_ON',
    hint: 'ON since the owner pick of 2026-12-01 (Add a door now). The Play screen shows a Sanctuary chip beside Venice and the Physics Arena, and the partner picker offers to meet your new partner at the Sanctuary. 0 = no doors, the page reachable by its address only, as before.',
  },
  {
    id: 'sanctuary.rebirthOn', label: 'Sanctuary: a well-cared-for partner may start over as a baby (1) / no rebirth (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/rebirth.ts SANCTUARY_REBIRTH_ON',
    hint: 'ON since the owner pick of 2026-12-01 (Yes, build it). The partner card offers it to a partner at its last stage for 14 days, with 4 hearts, a happy mood and care on 4 of the last 14 days; only a confirmed press does it, after a warning that the partner is a baby in the story too. It keeps its name, bond, hearts, moves and 35 percent of its gains. 0 = no rebirth, as before. Applies on the next visit.',
  },
  // ── lane/depth-sets (depth pass phases 5-6, docs/DEPTH-PASS-AUDIT.md): the hoops sets stand on their ground ──
  {
    id: 'venue.propFootprints', label: 'Venice set: a soft contact shadow under every lamp, palm, stall, shop front and car (1) / none as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · venues',
    source: 'lib/babylon/nexus/veniceBoardwalk.ts PROP_FOOTPRINTS_ON',
    hint: 'Every tier, one extra draw. A soft dark pool at the foot of each standing thing on the Venice hoops set, sized from the model. 0 = the props meet the paving with nothing under them, as before. Applies on the next game load. ?lookon=footprints or ?lookoff=footprints flips it for one load.',
  },
  {
    id: 'venue.veniceTrunkShadows', label: 'Venice set on desktop: every palm trunk casts a shadow (1) / only the near rows as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · venues',
    source: 'lib/babylon/nexus/veniceBoardwalk.ts VENICE_TRUNK_SHADOWS',
    hint: 'Desktop and high tiers only; phones are never changed. 1 = the far palm rows cast their trunks too. 0 = the hero palms whole and the near rows trunks only, as before. Applies on the next game load.',
  },
  {
    id: 'venue.locationGroundV1', label: 'Blossom, Canopy and Rooftop courts: ground to the horizon, a concrete kerb and a worn court surface (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · venues',
    source: 'lib/babylon/nexus/courtLocations.ts LOCATION_GROUND_V1',
    hint: 'Every tier. Blossom and Canopy get an open ground disc fading into their own fog; all three get the court set in a kerb with a soft dark edge, the court paint grained and worn, and contact shadows under the trees, the hoop and the rooftop light posts. Venice and Orbit are untouched. 0 = as before (Blossom court floating in the sky). Applies on the next game load. ?lookon=locground or ?lookoff=locground flips it for one load.',
  },
  // ── lane/depth-light (depth pass phases 1–4, docs/DEPTH-PASS-AUDIT.md lane L): light and shadow ──
  {
    id: 'look.phoneFeetPool', label: 'Phone: a soft shadow pool under each player, darkness (0 = the faint disc as before)', def: 0.6, min: 0, max: 1, step: 0.05, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/visual/contactShadow.ts PHONE_FEET_POOL',
    hint: 'Phones only (desktop and high draw real shadows). The disc under each player becomes a darker pool with a soft rim, stretched and leaned away from the sun like a short shadow. The value is the pool darkness at its centre. Same single draw for every player. ON at 0.6 since 2026-12-01. 0 = the faint round disc, as before. Applies on the next game load.',
  },
  {
    id: 'look.discOverCourt', label: 'Shadow disc under each player drawn over the court, no dark star (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/visual/contactShadow.ts DISC_OVER_COURT',
    hint: 'Every tier. The soft disc under each player sat in the same plane as the painted Venice court, and the two fought for depth: dark wedges radiating from the feet like a star. On, the disc is drawn just over the court. No colour, size or darkness change. ON since 2026-12-01. 0 = as before. Applies on the next game load.',
  },
  {
    id: 'look.phoneShadowFit', label: 'Phone: shadow map spent on the court, metres around play (0 = whole venue as before)', def: 0, min: 0, max: 60, step: 1, unit: 'm', group: 'Look · light and shadow',
    source: 'lib/babylon/scene/phoneCasters.ts PHONE_SHADOW_FIT',
    hint: 'Phones only. Scenery farther than this from the play area stops casting a shadow on a phone (it still receives one), so the phone shadow map covers the court and the players get sharper shadows. 0 = every caster in the venue, as before. Applies on the next game load.',
  },
  {
    id: 'look.phoneShadowDepth', label: 'Phone: shadow depth range from the scene (1) / the camera range as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/scene/phoneCasters.ts PHONE_SHADOW_DEPTH',
    hint: 'Phones only. The phone shadow map measures depth over the casters own range instead of the camera 10 km range, so its depth test can tell a shoe from the court under it. 0 = as before. Applies on the next game load.',
  },
  {
    id: 'look.bodyFormLight', label: 'Players: share of the soft sky fill on bodies, for a light and a dark side (0 = full fill as before)', def: 0.6, min: 0, max: 1, step: 0.05, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/scene/bodyFill.ts BODY_FORM_LIGHT',
    hint: 'Every tier. The players (and only the players) take this share of the even sky fill, so the sun and the rim light shape the torso, arms and face: a lit side and a shaded side. With it on, the rim light also gets stronger when the camera is behind the players. Court, set and sky light unchanged. No colour change. Lower = a darker shaded side. The Physics Arena keeps 0.3 until this is moved. 0 = as before. Applies on the next game load.',
  },
  {
    id: 'look.venueProbeTiers', label: 'Shiny surfaces reflect the real place: high tier only as before (0) / and desktop (1) / and phones (2)', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/scene/QualityTier.ts VENUE_PROBE_TIERS',
    hint: 'The rim, the backboard frame, the ball and a glossy court reflect one picture of the venue taken at load, instead of a made-up sky gradient. 0 = the high tier only, as before. 1 = desktop too. 2 = phones too, with a smaller picture. One capture at load, nothing per frame. Applies on the next game load.',
  },
  {
    id: 'look.glossyCourtOnes', label: 'Desktop: 1v1 and 3v3 court mirrors the players like the Dunk (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/scene/GlossyFloor.ts GLOSSY_COURT_ONES',
    hint: 'Desktop and high only, phones never. The painted Venice court in 1v1 and 3v3 gets the soft mirror the Dunk court has: the players, the hoop and the set reflected faintly at their feet. 0 = as before. Applies on the next game load.',
  },
  {
    id: 'look.phoneSkySoft', label: 'Phone: softer sky with a haze band at the horizon (1) / the plain sky picture as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/scene/SkyDome.ts PHONE_SKY_SOFT',
    hint: 'Phones only. The cheap half of the desktop sky: the open sky softened so its pixels stop showing, and a light haze where the sky meets the set. No moving clouds, no sun glow (desktop keeps those). 0 = the sky picture as before. Applies on the next game load.',
  },
  {
    id: 'look.desktopPcss', label: 'Desktop: shadows sharp at the feet and softer further out, softening rate (0 = even softness as before)', def: 0, min: 0, max: 0.2, step: 0.01, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/scene/LightRig.ts DESKTOP_PCSS',
    hint: 'Desktop and high only, phones never. Contact-hardening shadows: a shadow is crisp where it touches what casts it (a shoe on the court) and softens with distance, so a landing player shadow tightens under them. The value is how quickly it softens. 0 = evenly soft, as before. Applies on the next game load.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'look.ringChevronFit', label: 'Player badge: the pointer under it drawn whole (1) / cut off into a dash, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/visual/PlayerRing.ts RING_CHEVRON_FIT',
    hint: 'The small triangle under the badge ran off its picture, leaving a flat dash. 1 draws the whole triangle inside it. Same size badge.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'look.phoneFeetPoolStrong', label: 'Phone: a darker, slightly wider shadow pool under each player (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · light and shadow',
    source: 'lib/babylon/visual/contactShadow.ts PHONE_FEET_POOL_STRONG',
    hint: 'The pool is at least 0.8 dark with a wider soft core. No extra drawing work. Desktop is unchanged, and so is look.phoneFeetPool.',
  },
  {
    id: 'hoops.passVariantsOn', label: 'Pass button: hold = lob, double tap = bounce (1) / every press is the pass as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · passing',
    source: 'lib/babylon/hoops/passVariants.ts PASS_VARIANTS_ON',
    hint: '3v3. On: a plain tap is the pass as today, a hold throws a lob, a second press inside the double-tap window throws a bounce pass. A plain tap then waits for the window to close before it is thrown. A hold no longer sells the pass fake. Off: every press throws on its own frame, as before.',
  },
  {
    id: 'hoops.passLobHoldMs', label: 'Pass: hold this long for a lob', def: 200, min: 120, max: 400, step: 10, unit: 'ms', group: 'Hoops · passing',
    source: 'lib/babylon/hoops/passVariants.ts PASS_LOB_HOLD_MS',
    hint: 'With the pass variants on: a press held this long throws the lob at that moment.',
  },
  {
    id: 'hoops.passDoubleTapMs', label: 'Pass: double-tap window (a plain tap waits this long)', def: 120, min: 80, max: 300, step: 10, unit: 'ms', group: 'Hoops · passing',
    source: 'lib/babylon/hoops/passVariants.ts PASS_DOUBLE_TAP_MS',
    hint: 'With the pass variants on: a second press this soon after the first is a bounce pass. A plain tap is thrown when this window closes, so every plain pass waits this long. Shorter = a quicker tap, a harder double tap.',
  },
  {
    id: 'hoops.lobPassSpeedMps', label: 'Lob pass: ball speed', def: 8, min: 5, max: 12, step: 0.5, unit: 'm/s', group: 'Hoops · passing',
    source: 'lib/babylon/hoops/passVariants.ts LOB_PASS_SPEED_MPS',
    hint: 'The chosen lob. Slower than the chest pass (14) so a man near the catch has time to get there.',
  },
  {
    id: 'hoops.lobPassApexM', label: 'Lob pass: how high it rises over the line', def: 2.0, min: 1.0, max: 3.0, step: 0.1, unit: 'm', group: 'Hoops · passing',
    source: 'lib/babylon/hoops/passVariants.ts LOB_PASS_APEX_M',
    hint: 'The chosen lob rises this far above the straight line at its middle, over a standing man (reach 2.4 m).',
  },
  {
    id: 'hoops.lobCatchFrom01', label: 'Lob pass: share of the flight from which it is coming down to the catch', def: 0.7, min: 0.5, max: 0.95, step: 0.05, unit: '', group: 'Hoops · passing',
    source: 'lib/babylon/hoops/passVariants.ts LOB_CATCH_FROM_01',
    hint: 'From here on a man near the ball can take the lob at the wider catch radius.',
  },
  {
    id: 'hoops.lobCatchPickM', label: 'Lob pass: a man this close at the catch takes it', def: 1.1, min: 0.5, max: 2.0, step: 0.05, unit: 'm', group: 'Hoops · passing',
    source: 'lib/babylon/hoops/passVariants.ts LOB_CATCH_PICK_M',
    hint: 'Coming down to the catcher, a defender this close to the ball steals the lob. The chest pass is 0.8 m.',
  },
  {
    id: 'hoops.bouncePassSpeedMps', label: 'Bounce pass (chosen): ball speed', def: 10, min: 6, max: 14, step: 0.5, unit: 'm/s', group: 'Hoops · passing',
    source: 'lib/babylon/hoops/passVariants.ts BOUNCE_PASS_SPEED_MPS',
    hint: 'The chosen bounce pass. The same speed as the auto bounce of today.',
  },
  {
    id: 'hoops.bouncePickM', label: 'Bounce pass (chosen): only a man this close takes it', def: 0.45, min: 0.2, max: 0.8, step: 0.05, unit: 'm', group: 'Hoops · passing',
    source: 'lib/babylon/hoops/passVariants.ts BOUNCE_PICK_M',
    hint: 'It goes under a high hand: only a defender this close to the ball, right on its line, takes it. The chest pass is 0.8 m.',
  },
  // ── lane/depth-screens (depth pass phases 9 and 10, docs/DEPTH-PASS-AUDIT.md): the menus and the cards in layers ──
  {
    id: 'ui.menuDepthV1', label: 'Play screen in layers: as before (0) / rows with their venue picture, lifted (1) / and the hero picture behind the list (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/depthScreens.ts MENU_DEPTH_V1',
    hint: 'Depth phase 9. 1: each game row on the Play shelf carries its venue picture under its icon (the same pictures the venue strip shows), and the rows sit on the shipped raised surface with its top light and soft drop. 2, the owner look call: the tab hero picture carries on behind the list, dimmed and blurred, drifting slower than the scroll (still under reduced motion; not drawn under reduced transparency or the Performance graphics choice). Not a play page: the shipped value, changed by a commit.',
  },
  {
    id: 'ui.cardDepthV1', label: 'Loading and end cards in layers: as before (0) / picture drifting, vignette, panels lifted (1) / and the venue photograph (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/depthScreens.ts CARD_DEPTH_V1',
    hint: 'Depth phase 10. Ships at 2 (owner pick, round 2, after a speed check). 1: the start card picture is its own layer with a vignette over it, drifting slowly once READY is up (never while the game loads; still under reduced motion), the matchup and controls panels lifted; the place loading card the same, held still; the results card panel lit from above with a deeper drop. Measured clean but the change is subtle on a phone. 2, the owner look call: the start card picture is the venue photograph where one ships. Words, layout and timing unchanged.',
  },
  {
    id: 'ui.courtHeaderName', label: 'Hoops game header names the court picked: Canopy, Blossom, Orbit, Rooftop (1) / always Venice Beach Court (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/courtHeader.ts COURT_HEADER_NAME',
    hint: 'Handed over by lane V. Ones, Threes, Flight Night, Prove It and Downtown are built on the court the player picked, but the header under the title always said Venice Beach Court. On: it names the picked court (Venice still reads Venice Beach Court). Every other mode unchanged. Off: as before.',
  },
  {
    // quality plan phase 3 (2026-12-26): shipped 0; 1 since the owner's "Yes, on for the four" (2026-12-26). It sits ABOVE lane/fel-quality-phase1's
    // rows because that lane's test holds its own rows to the end of this group.
    id: 'ui.inGameKit', label: 'In a game: one pause menu with the controls in one typeface, one countdown (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/inGameKit.ts IN_GAME_KIT',
    hint: 'Quality plan phase 3. In Ones, Threes, Downtown and Flight Night, and in Prove It, Breakaway, Velocity Kart, Aero Aces, the three board games and Game Night, and since 2026-12-29 in Spot the Scene and Free Run. Pause shows Resume, Restart and Quit to games with the controls under them, nothing cut off; the countdown uses the scoreboard typeface. Other games keep their screens. Not a physics number.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'ui.hudSafeZones', label: 'Phone upright: hint lines and the boost gauge drawn above the touch controls (1) / under them, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/hudSafeZones.ts HUD_SAFE_ZONES',
    hint: 'Every mode but the dunk. The lines move up by the height of the controls. A screen with no room above them is left as it was.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'hud.strayIconFix', label: 'Player badge: no basketball outside the hoops games, no badge without its ring (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/babylon/visual/strayIcon.ts HUD_STRAY_ICON_FIX',
    hint: 'A skater or fighter shows that sport\'s own badge, and the ride modes no longer leave a badge floating beside the rider in play.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'ui.placeholderSweep', label: 'City names drawn with no working-note tag at either end (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/placeholderTags.ts PLACEHOLDER_SWEEP',
    hint: 'The city map, the street signs and the "leave this room" card drop a tag at the end of a name too, not only at the start.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'ui.pauseSheet', label: 'Pause shows one menu, Resume / Restart / Quit to games (1) / tap to resume, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Screens · phone',
    source: 'lib/ui/pauseSheet.ts PAUSE_SHEET',
    hint: 'In 1v1, the karate duels, the kart and the three board games. Other games keep tap to resume.',
  },  // ── lane/trim-threepoint (owner 2026-12-03: "3-Point is well over its phone limits when sideways" -> "Trim it back under the limits") ──
  {
    id: 'perf.threePointTrim', label: '3-Point on a phone: the balls drawn into the shadow map as movers and the racks batched (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/modes/ThreePointMode.ts THREE_POINT_TRIM',
    hint: '3-Point only, the phone tier. The worst phone frames were the shadow map re-made from scratch each time a ball was shown, taken or thrown (up to 77 extra draws in one frame); every ball is now drawn into it as a moving thing from the start, so nothing re-makes it for a ball, and the shadows are the same. The 25 rack balls and the five stands draw as one batch per look (the same balls, the same pixels), so sideways the racks are a handful of active meshes, not 27. 0 = as before.',
  },
  // ── lane/phase1-finish (owner card v14, 2026-12-03: 3-Point sideways, "Do the two safe cuts, then raise to the measured number") ──
  {
    id: 'perf.bodyIndexJoin', label: 'Bodies on a phone: the sock drawn in one mesh with the eyes and the sole (1) / in its own mesh (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/core/bodyMerge.ts BODY_INDEX_JOIN',
    hint: 'Every mode with a merged body (perf.bodyMergeOn: the phone tier). A court body was 3–4 meshes: the skin, the clothes and hair, the eyes and the sole, and the sock alone, because the sock\'s triangle list is stored wider (32-bit). The width does not change what is drawn, so the sock joins the eyes\' mesh: one active mesh fewer per body, the same shader and the same pixels (checked every time: the two compiled shaders must be the same text). 0 = the sock keeps its own mesh, as before.',
  },
  {
    id: 'perf.threePointSetBatch', label: '3-Point on a phone: the two lamp posts and the two boats each drawn as one batch (1) / each its own mesh (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/modes/ThreePointMode.ts THREE_POINT_SET_BATCH',
    hint: '3-Point only, the phone tier. The set pieces that stand twice in the sideways view, alike in shape and look (the two lamp posts and their heads, the two boats\' hulls and masts), draw as one batch each: the same matrices, the same shader, the same pixels, one active mesh where there were two. The sails differ and stay apart. 0 = as before.',
  },
  {
    id: 'perf.dunkWarmClear', label: 'Dunk: the shader-warm bursts under the court cleared once drawn (1) / left to live out their life (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/modes/dunkContestDefer.ts PRELOAD_WARM_CLEAR',
    hint: 'The Dunk\'s preload fires one burst of each kind (dust, net, sparks, confetti) 60 m under the court so their shaders compile before play. Once a burst has been drawn its shader is in, so its particles are cleared the next frame. Left alone they lived out their life out of sight (up to 1.4 s) and were the Dunk\'s worst particle frame on a phone (12–14 live against the row\'s 12; the phone ceiling is 8). Every pixel on screen is the same (measured in the same frame). 0 = as before.',
  },
  // MQ-VEN (the Venice dunk quality pass, VENICE-DUNK-10-PHASE.md): one switch per phase, every one OFF by default — off is today's dunk
  {
    id: 'mqVenice.p1InputLedger', label: 'Venice dunk input ledger on (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Venice · quality pass',
    source: 'lib/babylon/core/mqVenice/flags.ts MQ_VEN_P1_INPUT_LEDGER',
    hint: 'P1 (fel.mq.venice.p1.inputLedger). On: every press on the dunk path is written down with what it did (taken, held for the slam window, refused with its words, already spent, or silent) for the probes and tests. Nothing changes in play. Never on in a staked, ranked or challenge run. Off: no ledger at all.',
  },
  // ── lane/art-p1 (owner 2026-12-04: "The models should be console grade"; docs/PLAN-ART-10PHASE.md phase 1, players in-engine) ──
  // Each is read once, when a body spawns or a scene mounts (every one changes a shader); each also takes `?art.<name>=0|1` for one load.
  {
    id: 'art.skinScatter', label: 'Skin: light scatters under the skin on desktop and TV (1) / translucency only, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/artPlayers.ts SKIN_SCATTER',
    hint: 'Desktop and TV only (the screen-space subsurface pass: the skin\'s lit colour is softened by a skin profile, red furthest, in millimetres on screen). Phones keep today\'s skin. 0 = translucency only, as before. Shipped 0: on the test rig the pre-pass cost the desktop its 4x MSAA (stepped brows and hairlines); try it on a real screen.',
  },
  {
    id: 'art.eyeLife', label: 'Eyes: wet, a catch-light, a lid shadow, and they follow the ball (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/artPlayers.ts EYE_LIFE',
    hint: 'Every body, every tier. The eyes get a wet clear-coat and a small catch-light, a soft shadow under the upper lid, and turn toward what the head watches (the ball in 1v1 and 3v3), with small glances when it watches nothing. 0 = the eyes as before.',
  },
  {
    id: 'art.hairFlow', label: 'Hair: a highlight that runs across the strands (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/artPlayers.ts HAIR_FLOW',
    hint: 'Desktop and TV only: the hair\'s shine becomes a band across the strands, broken strand by strand (anisotropy steered by a generated flow map), on the Creator\'s hair and the hair cards. Phones as before. 0 = as before.',
  },
  {
    id: 'art.heroBrows', label: 'Brows and lashes on the hero body (1) / none, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/artPlayers.ts HERO_BROWS',
    hint: 'Desktop and TV only: the kit body (every guest\'s and player\'s hero) gets brows (the rivals\' brow shape, fitted to the face and following its morphs) and upper lashes. Phones keep today\'s face (no room in the body rows). 0 = none.',
  },
  {
    id: 'art.rivalFit', label: 'Rivals: the headband sits on the head (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/artPlayers.ts RIVAL_FIT',
    hint: 'The headband is measured on the head\'s own skin at the brow (not on the face, ears or the hair\'s crown) so it no longer floats off the head of a forge rival. 0 = as before.',
  },
  {
    id: 'art.inkHeadOff', label: 'Sports modes: the ink outline OFF on the head (1) / round the whole body, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/visual/AnimeInk.ts INK_HEAD_OFF',
    hint: 'Owner 2026-12-04: off on heads in the sports modes. The contour line stays on the body and fades out up the neck; the party modes keep the full anime line. 0 = the line round the head again.',
  },
  {
    id: 'art.storyInk', label: 'The story and the city: the line round people as before (0) / thin and dark (1) / none (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/visual/AnimeInk.ts STORY_INK',
    hint: 'lane/story-people, for the owner to see first. In the story, the Coast, the Sanctuary, the hub and the city everybody wears the thick anime line, purple in the evening. 1 = the line of the sports: about a pixel, none on the head, nearly black. 2 = no line. A fight’s glowing edge stays. Read at mount.',
  },
  {
    id: 'art.bandFit', label: 'Headband: the shape of the head that wears it (1) / a stiff ring (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/headLoop.ts BAND_FIT',
    hint: 'lane/story-people. 1 = the band lies on the forehead and over the hair at the back. 0 = the ellipse that stood off the temples. Karate Endless, the Physics Arena, the Dunk Contest and the Dunk Duel keep the ring.',
  },
  // ── lane/touch-2k (owner card v14, 2026-12-03 22:38 UTC: "1v1 touch at the 2K bar"; docs/CONSOLE-1V1-AUDIT.md §4). Every switch ships ON
  // (the owner picked each one); each 0 is the deck and the game before this lane. ──
  {
    id: 'hoops.retreatScreenRead', label: 'Right runs right: the backpedal by screen direction (0 off, 1 touch, 2 every device)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_RETREAT_SCREEN',
    hint: '1v1 ball handler. 1 = on a touch screen the backpedal is a pull toward the bottom of the screen, so a push left or right turns and runs the same speed both ways (before, screen-right backed off at 3 m/s while left sprinted at 6.4). 2 = the same on a pad and the keys. 0 = the backpedal read against the facing, as before.',
  },
  {
    id: 'touch.sprintRing', label: 'Phone: sprint by pushing the move stick past its ring (1) / the TURBO button (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts TOUCH_SPRINT_RING',
    hint: '1v1 and 3v3. 1 = push the left stick past the outer ring to sprint (it sends what TURBO sent); inside the ring the same push is the same speed. The TURBO button leaves the right thumb. 0 = the TURBO button, no ring.',
  },
  {
    id: 'touch.sprintRingK', label: 'Phone: the sprint ring, times the stick full-speed radius', def: 1.25, min: 1.05, max: 1.6, step: 0.05, unit: '×', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts SPRINT_RING_K',
    hint: 'How far past full speed the thumb must go to sprint. 1.25 = 90 px from where the thumb landed (full speed is 72 px). Lower = easier to sprint by accident.',
  },
  {
    id: 'touch.dribbleZone', label: 'Phone: floating dribble zone (1) / fixed dribble stick (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts TOUCH_DRIBBLE_ZONE',
    hint: '1v1 and 3v3. 1 = the dribble stick appears under the thumb, so landing never throws a move, and a second finger cannot steal it. 0 = the fixed 96 px stick.',
  },
  {
    id: 'touch.dribbleZoneRadiusPx', label: 'Phone: dribble zone full flick distance', def: 40, min: 28, max: 64, step: 2, unit: 'px', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts DRIBBLE_ZONE_RADIUS_PX',
    hint: 'The thumb travel to a full flick, from where it landed. A move fires at 72 percent of it (29 px at 40). Smaller = shorter flicks fire.',
  },
  {
    id: 'touch.layoutSettingsOn', label: 'Phone: stick size and left-handed settings apply (1) / ignored (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts TOUCH_LAYOUT_SETTINGS_ON',
    hint: '1v1 and 3v3. 1 = the CONTROLS card shows a stick-size slider and a left-handed switch, kept on this device. 0 = the settings are hidden and ignored.',
  },
  {
    id: 'touch.passSwipe', label: 'Phone pass: tap = pass, swipe up = lob, swipe down = bounce (1) / as the pad (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts TOUCH_PASS_SWIPE',
    hint: '3v3 on a touch screen. 1 = the PASS button reads a swipe: a tap is the pass with no double-tap wait, up throws a lob, down a bounce pass. The pad and the keys keep the hold / double tap. 0 = the touch PASS is the pad A button.',
  },
  {
    id: 'touch.passSwipePx', label: 'Phone pass: swipe distance', def: 22, min: 12, max: 48, step: 2, unit: 'px', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts PASS_SWIPE_PX',
    hint: 'How far the thumb travels up or down on PASS to make it a lob or a bounce pass.',
  },
  {
    id: 'touch.passTapMs', label: 'Phone pass: a still press is the pass after', def: 90, min: 40, max: 200, step: 10, unit: 'ms', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts PASS_TAP_MS',
    hint: 'A press that has not swiped by now throws the pass (a lift throws it sooner). Longer = more time to swipe, a slower pass.',
  },
  {
    id: 'hoops.passMarkBoost', label: '3v3 pass target: the ring beats while you hold the ball (1) / steady (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts PASS_MARK_BOOST',
    hint: 'The ring under the man your pass will reach is bigger and beats while you have the ball. 0 = the steady ring as before.',
  },
  {
    id: 'touch.deckContext', label: 'Phone 1v1: labels follow the play, POST UP / SIT DOWN, GLASS, BOX OUT buttons (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts TOUCH_DECK_CONTEXT',
    hint: '1v1 touch. 1 = SHOOT becomes STEAL on defence; the empty slot is POST UP with the ball and SIT DOWN on defence (tap on, tap off); GLASS shows inside the bank band; BOX OUT while the ball is off the rim. 0 = SHOOT, BLOCK, CHARGE and an empty slot, always.',
  },
  {
    id: 'hoops.threesDeck', label: '3v3: phone buttons follow the play, and the pass fake (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/threesDeck.ts HOOPS_THREES_DECK',
    hint: '3v3. 1 = on a phone the four buttons change as in 1v1: POST UP with the ball, GLASS within 4.5 m of the rim where the board can be used (SCREEN is hidden there), SIT DOWN, STEAL and CHARGE on defense, BOX OUT while a shot is up; a button never changes under a finger. On every device: TRIANGLE / Y (I on the keys) with the ball, or a sideways swipe of PASS, fakes a pass; a held pass stays a lob. A momentum drift keeps its speed while L2 stays down. 0 = the 3v3 as it was. The phone buttons also need touch.deckContext 1.',
  },
  {
    id: 'touch.footballSling', label: 'Phone football: TRUCK becomes SLING when the slingshot is full (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Touch',
    source: 'lib/babylon/ui/footballSling.ts FOOTBALL_SLING_BUTTON',
    hint: 'Kickoff return on a phone. The slingshot is L1 on a controller and had no button on a phone. 1 = while the meter is full the TRUCK button reads SLING and fires it; one press and it is TRUCK again. 0 = no button, and the phone\'s meter only says SLINGSHOT.',
  },
  {
    id: 'touch.wideDiamond', label: 'Phone: wider button diamond (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touch2k.ts TOUCH_WIDE_DIAMOND',
    hint: '1v1 and 3v3. 1 = the four buttons 176 px across, 15 px (2.5 mm) apart. 0 = 148 px, where BLOCK overlapped SHOOT and CHARGE.',
  },
  // ── lane/cam-impact (owner card 2026-12-03, 1v1 on a phone: the upright camera to try side by side, slow-mo on the biggest plays, the kickoff) ──
  {
    id: 'hoops.highCamUprightPreset', label: '1v1 camera, phone upright: closer, lower preset (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_UPRIGHT_PRESET',
    hint: 'Owner: "Build it to try side by side" (ships OFF). On a phone held upright the 1v1 high camera stands closer, lower and more behind the play (the three knobs below), so the athlete is drawn larger; the rim and the rival are still kept on screen by the same fit. Sideways and wide screens never change. 0 = as before.',
  },
  {
    id: 'hoops.highCamUprightDistM', label: '1v1 camera upright preset: distance back', def: 8.5, min: 5, max: 11.2, step: 0.1, unit: 'm', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_UPRIGHT_DIST_M',
    hint: 'Only with the upright preset on. The ground distance from the play back to the camera (the normal view: 11.2 m). Closer = a bigger athlete.',
  },
  {
    id: 'hoops.highCamUprightHeightM', label: '1v1 camera upright preset: height', def: 4.2, min: 3, max: 6.8, step: 0.1, unit: 'm', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_UPRIGHT_HEIGHT_M',
    hint: 'Only with the upright preset on. The camera height (the normal view: 6.8 m). Lower flattens the court a little (it looks down about 21 degrees, the normal view 27), which is what lets the rim and both players fit without backing away.',
  },
  {
    id: 'hoops.highCamUprightSideDeg', label: '1v1 camera upright preset: swing toward the sideline', def: 12, min: 0, max: 32, step: 1, unit: '°', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_UPRIGHT_SIDE_DEG',
    hint: 'Only with the upright preset on. 0 = straight behind the play, toward the rim (the normal view: 32°). Less swing stacks the rim, the rival and you up the narrow screen, which is what lets the camera come closer. (A side effect: a push to the right runs right instead of backing off.)',
  },
  {
    id: 'hoops.highCamUprightLift', label: '1v1 camera upright preset: keep the players above this much of the screen bottom', def: 0.28, min: 0.1, max: 0.5, step: 0.01, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_UPRIGHT_LIFT',
    hint: 'Only with the upright preset on. The share of the screen height at the bottom (the touch buttons) the players are kept out of; the normal view keeps 0.34. At 0.34 a closer camera only backed away again to the same size; 0.28 lets it stay close (the buttons are drawn see-through over a body).',
  },
  {
    id: 'hoops.highCamGuardUprightM', label: '1v1 camera on defence: eye height on an upright phone', def: 6.8, min: 4.2, max: 10, step: 0.1, unit: 'm', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_GUARD_UPRIGHT_M',
    hint: 'Only with the camera behind the play on. The eye rises while the rival has the ball, so your own player shows over him. With the ball it is 4.2 m.',
  },
  {
    id: 'hoops.highCamGuardWideM', label: '1v1 camera on defence: eye height on a wide screen', def: 8.0, min: 6.8, max: 11, step: 0.1, unit: 'm', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_GUARD_WIDE_M',
    hint: 'The same on a computer or a phone on its side. With the ball it is 6.8 m.',
  },
  {
    id: 'hoops.highCamPunchBoost', label: '1v1 high camera: extra punch on big plays', def: 0.35, min: 0, max: 0.75, step: 0.05, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HIGH_CAM_PUNCH_BOOST',
    hint: 'Owner: stronger camera punch on phones. The high view took a quarter of the follow camera\'s punch, so a poster barely moved it; this adds to that quarter (0.25 + 0.35 = 0.6). 1v1 only, none under reduced motion. 0 = as before.',
  },
  {
    id: 'hoops.kickoffCamClean', label: 'Hoops kickoff: the intro hands over to the high camera with a clean cut (2) / an ease to its real look (1) / as before (0)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts KICKOFF_CAM_CLEAN',
    hint: 'The first press used to ease the intro toward a stale look: you were off the right edge for a third of a second, then the view snapped 36 degrees in one frame. 1: the ease goes to where the high camera really looks, so there is no snap at its end. 2: the press cuts straight to the high camera (the letterbox still opens). 0 = as before.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'hoops.cam2kHigh', label: 'Hoops high camera: behind the play, looking down the court at the rim (1) / swung to the sideline, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · camera',
    source: 'lib/babylon/core/HighSidelineCam.ts HOOPS_CAM_2K_HIGH',
    hint: '1v1, and 3v3 but on a phone held upright (six players would be drawn 41 % smaller there). The camera keeps its height, distance and fit; only its swing toward the sideline becomes 0.',
  },
  {
    id: 'hoops.bigPlaySlowMo', label: '1v1 big plays: slow motion (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/core/bigPlay.ts BIG_PLAY_SLOW_MO',
    hint: 'Owner: "Yes." A poster (yours or his), a dunk blocked at the rim and an ankle-breaker that drops him play a beat of slow motion: the whole game, bodies and ball together. Your next press ends it at once, so it never costs you a shot. Off under reduced motion. 0 = none, as before.',
  },
  {
    id: 'hoops.bigPlaySlowSec', label: '1v1 big plays: slow motion length', def: 0.25, min: 0.1, max: 0.5, step: 0.05, unit: 's', group: 'Hoops · big plays',
    source: 'lib/babylon/core/bigPlay.ts BIG_PLAY_SLOW_SEC',
    hint: 'How long the slow motion lasts, in real seconds (the owner card: about a quarter second).',
  },
  {
    id: 'hoops.bigPlaySlowScale', label: '1v1 big plays: slow motion speed', def: 0.4, min: 0.2, max: 0.8, step: 0.05, unit: '×', group: 'Hoops · big plays',
    source: 'lib/babylon/core/bigPlay.ts BIG_PLAY_SLOW_SCALE',
    hint: 'The game\'s speed during the slow motion (0.4 = a little under half speed).',
  },
  {
    id: 'hoops.bigPlayBuzz', label: '1v1: phone buzz on the big plays and the handle cues (1) / pad only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · big plays',
    source: 'lib/babylon/core/bigPlay.ts BIG_PLAY_BUZZ',
    hint: 'A phone that can vibrate (Android) buzzes on a cross\'s catch, an ankle-breaker and the biggest plays (they buzzed a gamepad only). iPhones have no vibration in the browser: they get a soft white edge flash on the biggest plays instead. Off under reduced motion. 0 = as before.',
  },
  {
    id: 'perf.hoopsShaderWarm', label: '1v1 load: compile the court shaders before play (1) / on first sight (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/hoops/shaderWarm.ts HOOPS_SHADER_WARM',
    hint: 'The 1v1 compiled about nine shaders after play began (the bodies, their kit, the props first coming into view), each a hitch on its first frame. On: the load asks every mesh that will draw for its shader and waits (at most 2.5 s) until they are ready. A shader not ready by then compiles on first sight, as before. 0 = as before.',
  },  // ── lane/ai-defender (owner 2026-12-04 "Start the next jobs"; the card's "1v1: a rival who actually defends", "Build it now"): the 1v1
  // rival on the player's possessions — every switch's 0 is the rival before, exactly (hoops/aiDefender) ──
  {
    id: 'hoops.aiRecoverOn', label: '1v1 rival: a beaten man sprints back and contests (1) / jogs to a spot (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_RECOVER_ON',
    hint: 'Beaten on a drive, he runs a real recovery path on his own legs: back in front of you on your line to the rim if he can still get there first (the contest at the rim), else beside you where you are going (the chase-down). PRO and ELITE. 0 = he ran to a fixed spot and arrived late, every time.',
  },
  {
    id: 'hoops.aiRecover3v3On', label: '3v3 defenders: a beaten man sprints back and contests (1) / jogs to a spot (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_RECOVER_3V3_ON',
    hint: 'In 3v3, a defender you beat on the ball runs the same recovery path as the 1v1 rival: back in front of you on your line to the rim if he can get there first, else beside your hip (the chase-down), with the same burst. PRO and ELITE only; needs the 1v1 switch above on. 0 = the 3v3 defence before, exactly.',
  },
  {
    id: 'hoops.aiRecoverBurstX', label: '1v1 rival: his sprint while he recovers', def: 1.3, min: 1, max: 1.6, step: 0.05, unit: '×', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_RECOVER_BURST_X',
    hint: 'His top speed × this while he is beaten and recovering (1.3: 4.3 → 5.6 m/s; your turbo is 6.4). Only with the recovery on. 1 = his normal sprint.',
  },
  {
    id: 'hoops.aiRecoverLeadSec', label: '1v1 rival: the chase aims this far ahead of you', def: 0.35, min: 0, max: 0.8, step: 0.05, unit: 's', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_RECOVER_LEAD_SEC',
    hint: 'When he cannot get back in front, he runs at where you will be this long from now, beside your hip on his side. More = he cuts the corner harder.',
  },
  {
    id: 'hoops.aiRecoverRookie', label: '1v1 ROOKIE defends like this too (1) / ROOKIE as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_RECOVER_ROOKIE',
    hint: 'The audit kept ROOKIE as it was. 1 gives the rookie everything in this group (the recovery, the chase-down, the lean, the cut-off, the habit read). Measured with it on, the rookie stopped 3.3 possessions in 10 and blocked 5 shots in 22: harder than ELITE.',
  },
  {
    id: 'hoops.aiChaseJumpOn', label: '1v1 rival: reads your shot late and chases down layups (1) / never (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_CHASE_JUMP_ON',
    hint: 'A man you shook keeps reading your shot: the moment he is back on his feet and in reach he gets his hand up, and on a layup with time left he can jump at it from behind. His hand still has to meet the ball. 0 = a man stunned at your gather never read the shot again.',
  },
  {
    id: 'hoops.aiChaseMinLeadSec', label: '1v1 rival: a chase-down needs this long before your release', def: 0.12, min: 0, max: 0.4, step: 0.01, unit: 's', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_CHASE_MIN_LEAD_SEC',
    hint: 'Later than this before you let go, he cannot get off the floor in time, so he only puts a hand up. Less = more chase-downs.',
  },
  {
    id: 'hoops.aiBlockLeanM', label: '1v1 rival: his block jump leans toward the ball', def: 0.25, min: 0, max: 0.5, step: 0.05, unit: 'm', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_BLOCK_LEAN_M',
    hint: 'A shot-blocker jumps at the ball, not straight up: his shoulder carries this far toward your release. The block is still his hand on the ball. 0 = straight up (a well-timed jump missed by 0.15 to 0.5 m from the bodies\' standoff).',
  },
  {
    id: 'hoops.aiCutoffLeadSec', label: '1v1 rival: he cuts off where your drive is going', def: 0.2, min: 0, max: 0.5, step: 0.05, unit: 's', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_CUTOFF_LEAD_SEC',
    hint: 'On a moving handler he aims where you will be this long from now (at most 1.2 m ahead), so he gets in front of a drive instead of chasing its corner. 0 = where you are (as before).',
  },
  {
    id: 'hoops.aiHabitReadOn', label: '1v1 rival: reads your favourite move (1) / never (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · AI defender',
    source: 'lib/babylon/hoops/aiDefender.ts AI_HABIT_READ_ON',
    hint: 'If one way (left or right) is more than half of your last 6 moves, he starts reading it: set for it, he slides with it instead of biting. ROOKIE never, PRO at most 35 % of the time, ELITE 75 %. Mix it up and he reads nothing.',
  },
  // ── the showcase court (lane/rich-look, 2026-12-30; owner: "Let's upgrade the graphics too ... the visuals should be rich."; docs/RICH-LOOK.md) ──
  {
    id: 'art.showcaseCourt', label: '1v1 at Venice: the showcase court, the place drawn as richly as a browser can (1) / the court as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · courts',
    source: 'lib/babylon/scene/showcaseHook.ts SHOWCASE_COURT',
    hint: 'A pilot, for one place: worn painted blacktop, sand, two rows of shops with depth, fan palms, a chain-link fence, a real hoop with a chain net, a photographed evening sky and light baked for the place, and no drawn outline. Only 1v1, only at Venice; every other game and place is as before. 0 = nothing of it loads. Takes a new match.',
  },
  // ── art plan phase 5, courts in-engine (lane/art-courts, 2026-12-04; owner: "The models should be console grade"; docs/PLAN-ART-10PHASE.md) ──
  {
    id: 'art.courtLight', label: 'Hoops courts: the light of the place on the ball, rim, glass and court — off (0) / desktop and TV (1) / and phones (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Art · courts',
    source: 'lib/babylon/scene/artCourts.ts COURT_LIGHT',
    hint: 'On the four hoops courts. 1: one picture of the place, taken at load, is what the ball, the rim, the glass and the sealed court reflect (it was a made-up sky gradient below the TV tier), and a rim light in the place\'s own key colour gives the ball and the hoop a bright edge (desktop and TV). 2: phones get the picture too, at 128 px (one capture at load, nothing per frame). 0 = as before. Applies on the next game load.',
  },
  {
    id: 'art.courtVarnish', label: 'Hoops courts: a clear-coat varnish on the court — off (0) / desktop and TV (1) / and phones (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Art · courts',
    source: 'lib/babylon/scene/artCourts.ts COURT_VARNISH',
    hint: 'A sealed court\'s second, sharp reflection layer over the paint: the players\' reflection at their feet reads crisper (desktop\'s floor mirror), and the sun and the lamps catch as hard highlights. No hoops court is wood today; the varnish goes on the court each place has. 2 = phones too (no mirror there: the layer reflects the venue picture). 0 = as before. Applies on the next game load.',
  },
  {
    id: 'art.glassBackboard', label: 'Hoops courts: a glass backboard — the painted board (0) / glass on desktop and TV (1) / and phones (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Art · courts',
    source: 'lib/babylon/scene/artCourts.ts GLASS_BACKBOARD',
    hint: 'The scanned hoop\'s board turns to see-through glass with a white border and the shooter\'s square painted on it (the Physics Arena\'s glass), reflecting the venue. The rim, its plate and the net stay as they are; the square\'s bottom line sits behind the rim. 2: phones too, as a fine screen-door pattern (no extra mesh or draw). 0 = the painted board as before. Applies on the next game load.',
  },
  {
    id: 'art.crowdReactions', label: 'Hoops crowds react to makes, dunks, blocks and buzzers (1) / a cheer or a groan as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · courts',
    source: 'lib/babylon/visual/crowd/crowdLife.ts CROWD_REACTIONS_ON',
    hint: 'The crowds already there (the Dunk\'s and 3-Point\'s stands, the Venice boardwalk rail) answer the play the booth calls: applause for a make, out of their seats for a dunk, an "ohh" with hands to the head for a block, everyone up at once for a buzzer. Eight reactions from the existing crowd clips; no new watchers (whether people stand round the 1v1 and 3v3 courts is the owner\'s open question). 0 = as before.',
  },
  // ── lane/padright (owner card, 2026-12-05 02:39 UTC: "'Right runs right' on controllers too?" → "Yes, every device"). ──
  {
    id: 'hoops.retreatScreenReadPad', label: 'Right runs right on a pad and the keys too (1) / touch only, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/core/HoopsStick.ts HOOPS_RETREAT_SCREEN_PAD',
    hint: '1v1 ball handler, with "Right runs right" (hoops.retreatScreenRead) at 1. 1 = a controller and the keyboard read the backpedal by screen direction too: pushing right from the check runs right at full pace instead of backing off slowly (jog 3.0 → 4.3 m/s on the 1v1 view). A pull toward the bottom of the screen is still the backpedal. 0 = touch only, as before.',
  },
  // lane/watchers (owner card 2026-12-05: "People watching around the 1v1 and 3v3 courts" → "Yes, add watchers")
  {
    id: 'art.courtWatchers', label: 'Watchers round the 1v1 and 3v3 courts (1) / the empty courts as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · courts',
    source: 'lib/babylon/visual/crowd/courtWatchers.ts COURT_WATCHERS',
    hint: 'A handful of people at the far sideline and the baseline corners (never behind the board, never on the camera\'s side), on their feet, reacting to the plays with the crowd reactions (applause for a make, up for a dunk, an "ohh" for a block). Not stands. A watcher the camera would look through is put away until the view is clear. 0 = nobody, nothing built.',
  },
  {
    id: 'art.courtWatchersDesktop', label: 'Court watchers on desktop and TV: how many', def: 8, min: 0, max: 10, step: 1, unit: '', group: 'Art · courts',
    source: 'lib/babylon/visual/crowd/courtWatchers.ts COURT_WATCHERS_DESKTOP',
    hint: 'How many watchers stand round the 1v1 or 3v3 court on a desktop or TV. Each is one draw.',
  },
  {
    id: 'art.courtWatchersPhone', label: 'Court watchers on a phone: how many', def: 4, min: 0, max: 10, step: 1, unit: '', group: 'Art · courts',
    source: 'lib/babylon/visual/crowd/courtWatchers.ts COURT_WATCHERS_PHONE',
    hint: 'How many watchers stand round the 1v1 or 3v3 court on a phone (real 3D bodies, not cut-outs). They are drawn as a few blocks (the next knob); the bodies\' maps are about 3 MB of the phone\'s texture memory. Measured inside both phone rows at 4.',
  },
  {
    id: 'art.courtWatchersPhoneBodies', label: 'Court watchers on a phone: how many different bodies (each one draw)', def: 2, min: 1, max: 5, step: 1, unit: '', group: 'Art · courts',
    source: 'lib/babylon/visual/crowd/courtWatchers.ts COURT_WATCHERS_PHONE_BODIES',
    hint: 'On a phone the watchers wear this many of the crowd\'s bodies, alternating spot by spot, and each body\'s watchers are one draw and one active mesh. 2 keeps 3v3\'s sideways worst frame two draws inside its 208; 4 gives each phone watcher its own body (four draws). Desktop and TV always give each watcher its own.',
  },  // ── lane/flick-slices (owner card, 2026-12-05 21:00 UTC: "Flick moves: the 95% target can't be reached by reading flicks better" → "Accept ~94% (equalise the slices for +0.5)"). ──
  {
    id: 'touch.flickEqualSlices', label: 'Phone dribble flicks: eight equal 45° slices (1) / the old slices, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/core/StickHandle.ts TOUCH_FLICK_EQUAL_SLICES',
    hint: 'Which of the eight dribble moves a TOUCH flick throws (1v1 and 3v3). 1 = the nearest of the eight ways: every way gets 45°. 0 = the stick\'s old cut, 49.7° for left / right / up / down and 40.3° for the diagonals. Under the audit\'s thumb (±12° aim) 1 reads 93.9 % of flicks as meant, 0 reads 93.5 %; the diagonals (crossover, behind the back, size-up, the step-back toward) gain about 3 points each and the straight ways lose about 2. A controller and the keyboard keep the old cut whatever this says.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'touch.hideHollowSlots', label: 'Phone: an unused button or stick socket drawn as nothing (1) / a dashed ring, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touchQuickWins.ts TOUCH_HIDE_HOLLOW_SLOTS',
    hint: 'The empty dashed circles go; every live button stays exactly where it is (the empty slot keeps its space). 0 = the dashed rings.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'touch.hideWalkHubDpad', label: 'Phone, walk-only places (Venice, the Coast, the city, the Sanctuary): no d-pad (1) / the d-pad, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touchQuickWins.ts TOUCH_HIDE_WALK_HUB_DPAD',
    hint: 'These places read nothing from the d-pad. Its space is kept, so the move stick does not shift. Adventure keeps its d-pad.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'touch.tagsInside', label: 'Phone: HOLD / HOLD UP / TAP ON written inside the button (1) / above it, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · touch',
    source: 'lib/babylon/ui/touchQuickWins.ts TOUCH_TAGS_INSIDE',
    hint: 'The small tag moves under the button\'s label, inside the circle. The pass button\'s LOB / BOUNCE arrows stay where they are.',
  },  // lane/fx-phone (owner card 2026-12-05 21:00 UTC: "3-Point: the limit had to be 118, not 18" → "Hold 18: trim hot-hand and money-ball effects on phones")
  {
    id: 'perf.threePointPhoneFxCap', label: '3-Point on a phone: the net splash is the only particle effect, the rest said with light (1) / the hot-hand trail, money sparks and rim flame as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/modes/ThreePointMode.ts THREE_POINT_PHONE_FX_CAP',
    hint: 'Phones only (desktop and TV unchanged). A make\'s net splash (18 particles) stays. The hot hand\'s ball trail (23), the money ball\'s sparks (20 + 32) and the rim\'s flame on fire (up to 25) are not fired; instead the hot hand\'s ball flies glowing inside a wide flame-orange halo, the money ball keeps its gold, its gold glow, its gold flash and its ring of light, and a rim on fire wears a crown of flame (one see-through mesh on the iron, not particles). Holds 3-Point at 18 live particles on a phone (was up to 118). 0 = today\'s phone look.',
  },
  {
    id: 'perf.mergeAfterFit', label: 'Body merge waits for the body fitting, so a body merges once (1) / settles on its own clock as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/core/bodyMerge.ts MERGE_AFTER_FIT',
    hint: 'The fitting after a spawn first frame rewrites the skin indices and the garments, which takes a merged body apart. On: a body is not merged while its fitting is still to come (at most 240 frames), so it merges once, after it.',
  },
  {
    id: 'perf.crowdInkHold', label: 'Phone, the Dunk: no ink line on an onlooker (2) / none past 14 m (1) / as before (0)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/visual/CrowdLod.ts CROWD_INK_HOLD',
    hint: 'Phones only, looks only. The line round an onlooker is about one pixel wide and cost 10 draws in the slam close shot. The player and the opponent keep theirs. At 0 one or two of the five kept a line they were meant to lose.',
  },
  {
    id: 'perf.shadowAddBake', label: 'Phone, the Dunk: a prop that lands late joins the still shadows on its own (1) / every still shadow is re-drawn for it (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/scene/ShadowCache.ts SHADOW_ADD_BAKE',
    hint: 'Phones only, the same shadows either way. The corner bus and tent land after the shadows are drawn. At 0 each made one frame draw 31 more.',
  },
  {
    id: 'perf.dunkPhoneFxCap', label: 'Phone, the Dunk: a burst gives way when 12 particles are already up (1) / it always keeps 2 (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/visual/ParticleBudget.ts DUNK_PHONE_FX_CAP',
    hint: 'Phones only, looks only. Only the last small burst of a busy slam is affected: 14 were up on one run in three, and the phone limit is 12.',
  },
  {
    id: 'perf.dunkPhoneSet', label: 'Phone, the Dunk: the still set drawn by a few meshes and the take-off mark kept out of the shadow re-draws (1) / piece by piece (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/babylon/modes/fieldPhoneSet.ts DUNK_PHONE_SET',
    hint: 'Phones only, looks only: the same picture in fewer draws. The take-off mark was taken for scenery, so its first showings re-drew every still shadow. Read when the mode loads. 0 = as before.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'venue.veniceMinimapPaths', label: 'Venice mini-map: the bike path, the boardwalk row and the walking routes drawn (1) / the courts only, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · phone budget',
    source: 'lib/adventure/venice/minimapPaths.ts VENICE_MINIMAP_PATHS',
    hint: 'Drawn under the courts on the small map, from the world\'s own measurements. Nothing is added to the 3D scene.',
  },
  // ── lane/env-sanctuary (owner 2026-12-05: "The models and the environments still need big updates … the sanctuary" → "Worlds first",
  //    "Build now + owner's art agent"; docs/PLAN-ART-10PHASE.md "The Sanctuary"). Look and sound only; 0 on each = the garden before ──
  {
    id: 'art.sanctuaryLight', label: 'Sanctuary: a soft warm sun, a painted sky, a gentle haze and light shafts (1) / the daylight rig and the beach backdrop as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · Sanctuary',
    source: 'lib/sanctuary/art/knobs.ts SANCTUARY_ART_LIGHT',
    hint: 'The sun 50° up from ahead-right of the gate, warm (#fff0d6, 2.35), the hemisphere a little softer and greener; a CC0 partly-cloudy sky (Poly Haven) on a dome with its sun where the light comes from, in place of the beach photograph; haze in the sky\'s horizon colour, half gone at 140 m; soft warm beams leaning from the sun through the fruit trees north of the plaza (3 on desktop and TV, one draw; none on a phone). No shadow, camera or post setting changes.',
  },
  {
    id: 'art.sanctuaryGround', label: 'Sanctuary: CC0 lawn, paths, cobbles, mossy stone, wood and clear water (1) / the procedural ground as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · Sanctuary',
    source: 'lib/sanctuary/art/knobs.ts SANCTUARY_ART_GROUND',
    hint: 'Poly Haven CC0 maps, KTX2 (public/textures/sanctuary, CREDITS.md there): the lawn (with a slow two-green variation so it never tiles), worn paths from the gate and the plaza out to every corner, the plaza\'s cobbles, mossy stone on the rims and the climb wall, planks on the shelter (its roof keeps the placeholder red) and a deck under it, clear water with a moving surface. Past the fence the land rolls up into hills. The ground the garden walks on is exactly where it was (flat at 0). Desktop and TV: PBR with the normal maps; a phone: the colour maps on StandardMaterial (fill rate).',
  },
  {
    id: 'art.sanctuaryDressing', label: 'Sanctuary: grass, flower beds, reeds, stones, the spring, lanterns, far trees and the old tree (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · Sanctuary',
    source: 'lib/sanctuary/art/knobs.ts SANCTUARY_ART_DRESSING',
    hint: 'Ground cover only on open walkable grass, knee-high or lower (tufts, flowers in beds along the paths and round the plaza); reeds, stones and a spring in the pond (not walkable); lanterns under the shelter\'s east and west eaves (above head height, clear of the camera); a ring of trees on the hills and one old tree past the north fence, the placeholder for the art agent\'s landmark (docs/ART-BRIEF-SANCTUARY.md). The kit\'s mint trees take natural greens. Nothing is placed in a body\'s way; no collider is added. Phones: fewer of each (lib/sanctuary/art/gardenArt.ts ART_COUNTS).',
  },
  {
    id: 'art.sanctuaryLife', label: 'Sanctuary: a breeze through everything that grows, butterflies, glints, ripples, birds (1) / all still (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · Sanctuary',
    source: 'lib/sanctuary/art/knobs.ts SANCTUARY_ART_LIFE',
    hint: 'The grass, flowers, reeds and trees lean and sway in one breeze (in the vertex shader: no cost on the CPU); butterflies loop over the flower beds (12 on desktop, 6 on a phone); glints rise from the crystals and motes drift over the plaza and the pond; rings spread on the pond and at the spring\'s foot; the spring runs; lanterns stir; birds wheel far off. Each kind is one draw. Nothing here reaches a creature, the player or the camera.',
  },
  {
    id: 'art.sanctuarySound', label: 'Sanctuary: a soft breeze bed (1) / the stadium murmur the harness gives a daylight mode, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · Sanctuary',
    source: 'lib/sanctuary/art/knobs.ts SANCTUARY_ART_SOUND',
    hint: 'The garden asks SoundKit for its existing "wind" bed at load, so the harness does not start its "stadium" bed for the daylight mood. Birdsong needs recorded CC0 sounds and a garden bed in SoundKit: listed as next in docs/PLAN-ART-10PHASE.md "The Sanctuary".',
  },
  // lane/anim-polish (owner 2026-12-07, "Animation polish": feet planted, head and eyes on the ball, hands on the ball, smoother blends).
  // Drawn only (anim/animPolish.ts puts every bone back after the draw): no speed, timer, hitbox or ball moves. Each switch's 0 = before.
  {
    id: 'anim.polishFootLock', label: 'Feet: a foot on the floor stays where it landed (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts POLISH_FOOT_LOCK',
    hint: 'On: a grounded foot is locked where it touched down (leg IK) until the clip lifts it, then it catches up in the air: a creeping foot becomes a step. Off: the feet as before.',
  },
  {
    id: 'anim.polishLook', label: 'Head and eyes: on the man you guard, on a loose ball (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts POLISH_LOOK',
    hint: 'On: a defender\'s head turns the rest of the way to the chest of the man he guards, and every head to the ball once it is loose or in flight; the eyes go with it. The handler keeps the rim / defender read. Off: as before.',
  },
  {
    id: 'anim.polishHandBall', label: 'Hands: the palm meets the ball (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts POLISH_HAND_BALL',
    hint: 'On: the dribble hand meets the ball at the top of the bounce, and the free hand goes on the ball beside the holding hand (gather, set, layup). The ball itself never moves. Off: as before.',
  },
  {
    id: 'anim.polishBlend', label: 'Blends: a one-frame snap between moves is eased (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts POLISH_BLEND',
    hint: 'On: a bone that jumps in one frame (a clip switch the crossfade missed) turns there over a few frames at the pace below; a bone moving at its own pace, however fast, is left alone. The spine, neck, head and arms only (the legs are the foot layers\'), never the arm holding the ball. Off: as before.',
  },
  {
    id: 'anim.polishBlendDegS', label: 'Blends: a snap is eased at this pace', def: 720, min: 240, max: 2400, step: 30, unit: '°/s', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts SNAP_EASE_DEG_S',
    hint: 'Lower: a snap becomes a slower, softer turn. Higher: closer to the snap. 720 turns a 60° jump over 5 frames.',
  },
  {
    id: 'anim.polishCarryOn', label: 'One frame jumps: held to a pace (0) / carried through smoothly (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · polish',
    source: 'lib/babylon/anim/cleanMotion.ts POLISH_CARRY',
    hint: 'At 1 a bone that would jump in one frame goes on at the speed it had and gives the jump back over about a sixth of a second, and the arm that catches the ball comes back smoothly with the ball in its hand. At 0 it is held to the pace of the row above, which starts and stops in one frame. The clips keep their own clock: no press is answered later. Not in the Dunk Contest, the Dunk Duel, Karate Endless or the Physics Arena: they move as they did.',
  },
  {
    id: 'anim.polishLand', label: 'A foot that lands: slides in at the speed of the clip (0) / slows as it comes down (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · polish',
    source: 'lib/babylon/anim/cleanMotion.ts POLISH_LAND',
    hint: 'At 1 a foot that comes down while the body moves slows over the last few centimetres and stands where it touches; what it is short of the clip it makes up the next time it lifts. It only changes how the feet are drawn: the body, its speed and every press stay as they were. Needs the foot lock on. The trade, read in live games with the other motion switches on: planted feet 2.0 to 6.0 cm a frame go to 1.6 to 2.2; joint pops for you in 1v1 go from 106 a minute to 116 (today 204). Not in the Dunk Contest, the Dunk Duel, Karate Endless or the Physics Arena: they move as they did.',
  },
  {
    id: 'anim.polishKnee', label: 'Knees: may swing round in one frame (0) / keep the side the clip has them on (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · polish',
    source: 'lib/babylon/anim/cleanMotion.ts KNEE_SIDE',
    hint: 'At 1 a foot that is held or planted takes the knee of the move with it, and what is left of a knee that jumps comes round over about a sixth of a second. Before, the knee turned to the wrong side for a frame or two in a closeout, a spin or a cut. Drawn only: the foot, the body and every press stay as they were. The second part needs the carry on. Not in the Dunk Contest, the Dunk Duel, Karate Endless or the Physics Arena: they move as they did.',
  },
  {
    id: 'anim.steadyPassOn', label: 'A move ending on one player no longer freezes another for a frame, 1v1 and 3v3 (0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · polish',
    source: 'lib/babylon/anim/steadyPass.ts STEADY_PASS_ON',
    hint: 'When a move ended on one player, the others could stand still for that one frame and blend on from the wrong pose. At 1 everybody moves on every frame. No clip, speed, timing or rule changes. 1v1 and 3v3 only.',
  },
  {
    id: 'anim.polishPhone', label: 'Animation polish on a phone: none (0) / feet (1) / + hands (2) / + head and eyes (3)', def: 3, min: 0, max: 3, step: 1, unit: '', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts POLISH_PHONE',
    hint: 'How much of the polish a phone runs (it is CPU: a few bones a body). The knobs above still switch each part.',
  },
  {
    id: 'anim.polishLockDriftM', label: 'Feet: a locked foot steps once the clip is this far away', def: 0.16, min: 0.06, max: 0.3, step: 0.01, unit: 'm', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts LOCK_DRIFT_M',
    hint: 'Lower: the foot lets go sooner (shorter locks, more small steps). Higher: it holds longer and the leg stretches more before it steps.',
  },
  {
    id: 'anim.polishCatchSec', label: 'Feet: a let-go foot catches up over', def: 0.12, min: 0.04, max: 0.3, step: 0.01, unit: 's', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts CATCH_SEC',
    hint: 'How long a released foot takes, in the air, to reach where the clip has it. Shorter is snappier; longer is softer.',
  },
  {
    id: 'anim.polishLookYawDeg', label: 'Head: furthest turn off the chest', def: 75, min: 30, max: 90, step: 5, unit: '°', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts LOOK_YAW_MAX_DEG',
    hint: 'The neck\'s natural range: past it the head stops at the limit and the eyes do the rest.',
  },
  {
    id: 'anim.polishLookSec', label: 'Head: how quickly it follows', def: 0.1, min: 0.03, max: 0.4, step: 0.01, unit: 's', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts LOOK_TAU_SEC',
    hint: 'The head\'s time constant (critically damped). Lower snaps to the target, higher drifts after it.',
  },
  {
    id: 'anim.polishHandReachM', label: 'Hands: a palm this close to the ball goes onto it', def: 0.26, min: 0.05, max: 0.4, step: 0.01, unit: 'm', group: 'Anim · polish',
    source: 'lib/babylon/anim/animPolish.ts HAND_REACH_M',
    hint: 'The reach (m, palm to the ball\'s surface) inside which the hand is pulled onto the ball, fully from half of it. Higher grabs from further. Owner card v29 (2026-12-08): 0.2 → 0.26, so the layup\'s guide hand (about 24 cm off the ball) reaches it.',
  },

  // lane/env-world1 (owner 2026-12-05: "The models and the environments still need big updates", Story World 1 first; group "Art · Stonerise")
  {
    id: 'art.world1', label: 'Stonerise (World 1): new sky, light, stone and grass, the old court, columns and lanterns — off (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · Stonerise',
    source: 'lib/babylon/adventure/world/art/stonerisePlan.ts ART_WORLD1',
    hint: 'World 1 as sunlit stone islands over a sea of cloud: a real cumulus sky (a CC0 photograph), a warm stone bounce and a horizon haze that blend in as you cross into World 1 (the hub keeps its look), photographed moss-and-rock grass, cliff rock down the islands\' sides, dry-stone walls, a flagstone causeway down every lane, the arena\'s floor an old court with worn lines and a stone rim at each end, tiered stands, broken columns, an arch over the start, lanterns and banners. View only: no path, collision, spawn or story trigger changes. On a phone: 512 px maps, no normal maps, and the nature kit folded into fewer draws. 0 = World 1 exactly as before (nothing built). Applies on the next load.',
  },
  {
    id: 'art.world1Life', label: 'Stonerise (World 1): swaying trees and grass, stirring banners, birds, drifting cloud, light motes — off (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · Stonerise',
    source: 'lib/babylon/adventure/world/art/stonerisePlan.ts ART_WORLD1_LIFE',
    hint: 'With the Stonerise look on: the trees, bushes and grass sway (a vertex shader, no extra draw), the banners stir, a few birds circle over the drops (one draw), the cloud sea drifts, and on desktop and TV warm motes of light (Glints) drift round the party. 0 = all of it still. Applies on the next load.',
  },
  // ── lane/env-venice (art plan phase 7, owner 2026-12-05: "The models and the environments still need big updates"): the Venice hub ──
  {
    id: 'art.veniceSea', label: 'Venice hub: a living sea with surf, swash and wet sand — the flat sheet (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · Venice',
    source: 'lib/adventure/venice/artVenice.ts VENICE_SEA',
    hint: 'The hub\'s sea: long swells rolling in from the west, white water trailing each breaker, the swash running up the sand and draining, a darker band of wet sand, and the sun\'s glitter path on desktop and TV. One mesh for the old one, no texture: the phone draws what it drew. 0 = the flat dark sheet as before. Applies on the next load.',
  },
  {
    id: 'art.veniceSun', label: 'Venice hub: the golden-hour sun low over the ocean — as before (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · Venice',
    source: 'lib/adventure/venice/artVenice.ts VENICE_SUN',
    hint: 'The sun comes down to about 32° and round to the west-south-west, over the water, warmer and a little stronger; the sky\'s painted sunset is turned to stand where the light comes from and held there (it drifted round the horizon), and the sky\'s glow and the sea\'s glitter follow it. Long shadows run east toward the shops. 0 = the mood\'s sun as before (high, in the east). Applies on the next load.',
  },
  {
    id: 'art.veniceGround', label: 'Venice hub: weathered sand and concrete (every tier), photo materials on desktop and TV — as before (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · Venice',
    source: 'lib/adventure/venice/artVenice.ts VENICE_GROUND',
    hint: 'The park\'s concrete, the sand and the bike path break their tile repeat with slow worn patches and damp drifts drawn in the shader (no texture). Desktop and TV also get CC0 photo materials (colour, normal, roughness: Poly Haven). Phones never load the photos (their texture row is full); at 2 they get the weathering only. 0 = the painted tiles as before.',
  },
  {
    id: 'art.venicePalmSway', label: 'Venice hub: palm fronds sway in the sea wind — still (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · Venice',
    source: 'lib/adventure/venice/artVenice.ts VENICE_PALM_SWAY',
    hint: 'Every palm\'s fronds move in the wind off the sea, tips most, in slow gusts, each palm on its own beat. A vertex sway on the fronds\' own material: no draw, no texture. 0 = still palms as before.',
  },
  {
    id: 'art.veniceProps', label: 'Venice hub: lifeguard towers, umbrellas, bikes, bins and carts on the beach — none (0) / desktop and TV (1) / and phones (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Art · Venice',
    source: 'lib/adventure/venice/artVenice.ts VENICE_PROPS',
    hint: 'Two lifeguard towers on stilts facing the sea, rows of striped umbrellas with towels, racks of parked beach cruisers, bins and two vendor carts on the sand outside the park\'s rim (never in a walk or at a court\'s ring). Code-built placeholders until the art agent\'s kits land; one mesh, one draw. Phones only at 2: their row is at 66 of 66 draws. 0 = the bare sand as before.',
  },
  {
    id: 'art.veniceLocals', label: 'Venice hub on desktop and TV: strollers at the water, a cyclist and a skater (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · Venice',
    source: 'lib/adventure/venice/artVenice.ts VENICE_LOCALS',
    hint: 'Two people walking the wet sand at the water\'s edge, a cyclist on a beach cruiser on the bike path and a skater on the east boardwalk, back and forth. Desktop and TV only (a body costs a phone draws its row does not have). No collider: they pass outside the park or along the bike path the jogger uses. 0 = nobody added.',
  },  {
    id: 'art.venicePier', label: 'Venice hub: the boat landing in wood — the placeholder (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · Venice',
    source: 'lib/adventure/venice/artVenice.ts VENICE_PIER',
    hint: 'The jetty to the boat as carpentry: sun-bleached planks with gaps on two stringers, round pilings into the water, a rail each side, a lamp at the head, and a boat with a raked bow, a cabin with windows and a mast. The same place and height; one mesh for the placeholder\'s one (no draw added), no texture. The ring and the walk-up are untouched. 0 = the placeholder boxes.',
  },  // lane/city-shell (2026-12-08, WORLD-LOCATIONS-SPEC phase C1; owner card 2026-12-08: /play/city unlisted until measured)
  {
    id: 'city.shellOn', label: 'Lanternside: /play/city walks the city shell (1) / a coming-soon card back to Venice (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · shell',
    source: 'lib/adventure/city/cityUi.ts CITY_SHELL_ON',
    hint: 'The unlisted /play/city: Venice as built on the west side, the districts round it as placeholder blocks, Crossroads Court\'s square with the Stonerise gate, the city map with fast travel. Linked from no menu. 0 = the page shows "coming soon" with the way to Venice. /play/venice is never changed by it.',
  },
  {
    id: 'city.streamOn', label: 'Lanternside: the near detail streams with you (1) / every piece near at once (0, the measuring control)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · shell',
    source: 'lib/adventure/city/cityUi.ts CITY_STREAM_ON',
    hint: 'The windows, lamp posts, tree trunks and district signs are drawn only on the pieces round you (3 x 3 on a phone, 5 x 5 on desktop, a ring further for the windows) and follow you as you walk. 0 = every piece of the city drawn near at once: a control to measure against, not a way to play.',
  },
  {
    id: 'city.phoneParkQuiet', label: 'Lanternside on a phone: inside the Venice park the far city is not drawn (1) / drawn (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · shell',
    source: 'lib/adventure/city/cityUi.ts CITY_PHONE_PARK_QUIET',
    hint: 'Venice\'s phone row is at its draw limit; the far city and its landmarks measured two draws over it from the park. With 1 a phone in the park draws exactly Venice (the city is 70 to 99 percent haze from there anyway) and the skyline appears as you step onto the street out of the park. 0 = drawn in the park too. Desktop and TV always draw it.',
  },
  // lane/city-c2 (2026-12-15, WORLD-LOCATIONS-SPEC phase C2; owner card 2026-12-08: the doors hoops first, drained doors open,
  // your party only, the City chip once measured). Group "City · doors". Every switch's 0 = the C1 shell exactly.
  {
    id: 'city.doorsHoops', label: 'Lanternside: the hoops doors - the Commons Courts, Blossom Park, the Lantern Gym, the Physics Arena door', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · doors',
    source: 'lib/adventure/city/cityUi.ts CITY_DOORS_HOOPS',
    hint: 'Two park courts and the cherry-tree court in the Commons, the old brick gym and the glass Physics Arena hall on Floodlight Hill, each with a gold ring: walk up and its games open on their own pages, and you come back beside the door. The gym stands drained until Chapter 2 and still opens. Drawn into the far city mesh: no draw added. 0 = the C1 shell (no doors).',
  },
  {
    id: 'city.doorsStory', label: 'Lanternside: the Garden Gate to the Sanctuary, and the gate ring dark arches say what they wait for', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · doors',
    source: 'lib/adventure/city/cityUi.ts CITY_DOORS_STORY',
    hint: 'A hedged garden in Stormside whose gate opens the Sanctuary, and a card on each dark arch of the gate ring. 0 = neither.',
  },
  {
    id: 'city.darkArches', label: 'Lanternside: a dark arch with its name at every place not built yet', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · doors',
    source: 'lib/adventure/city/cityUi.ts CITY_DARK_ARCHES',
    hint: 'Every place of the world list that no phase has built yet stands in its district as a dark door in a stone frame. Walking up names it, says it is not built yet and offers the Play menu. It opens nothing. Drawn into the far city mesh: no draw added. 0 = none.',
  },
  {
    id: 'city.returnExits', label: 'Lanternside: the story gates, the boat and the Sanctuary come back to the city (1) / to Venice or Play (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · doors',
    source: 'lib/adventure/city/cityUi.ts CITY_RETURN_EXITS',
    hint: 'Opened from the city, the story says Back to the city, the boat back lands at the pier inside the city, and the Sanctuary corner link says City. 0 = as C1: the story and the boat go back to Venice or Play.',
  },
  {
    id: 'city.partySeat', label: 'Lanternside: Play with your party on the city courts (the party host only)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · doors',
    source: 'lib/adventure/city/cityUi.ts CITY_PARTY_SEAT',
    hint: 'On Venice Courts 1 and 2, the Commons Courts and the Lantern Gym, the party host with at least one friend connected starts the game for the party, and everyone comes back to the city beside that court. Your party only: no strangers. 0 = no party button in the city.',
  },
  {
    id: 'city.playChip', label: 'Play: the Lanternside chip beside Venice, the Arena and the Sanctuary', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · doors',
    source: 'lib/adventure/city/cityUi.ts CITY_PLAY_CHIP',
    hint: 'The owner pick: the city stays unlisted until it is measured on a phone, then a chip on Play. Measured inside its phone row (2026-12-15), so 1 = the chip shows. Every game stays one tap on the shelf below it either way.',
  },
  // lane/city-c3 (2026-12-15, WORLD-LOCATIONS-SPEC phase C3 "the real services"; owner 2026-12-07 pick 4 "Real services" and card
  // 2026-12-08 pick 6, the doors' order). Group "City · services". 0 = C2's city exactly.
  {
    id: 'city.services', label: 'Lanternside: the real services - Hearth Market, Dawnline Campus, the Callboard, the Inkstand - and Back to the city on their pages', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · services',
    source: 'lib/adventure/city/cityUi.ts CITY_SERVICES',
    hint: 'Nineteen dark arches become lit doors and stands, each with a gold ring and a card that opens its real pages directly (the diner, the market hall, the noodle bar, the Bazaar, Shard and Coin, the Ledger House, the Boost Counter, the Pressroom, the gym, the field, the Recovery Room, the library, the Coach House and office, the camp, the drill court, the Fitness Trail, the Callboard, the Inkstand). Each page keeps its own sign-in, age and coaches-only gates; no price is shown in the city. A page the city opened shows a small Back to the city chip. Drawn into the far city mesh: no draw added. 0 = their dark arches and no chip.',
  },
  // lane/city-c4b (2026-12-16, WORLD-LOCATIONS-SPEC phase 4 part B: the cards, the Nexus and the house screens; owner 2026-12-07 picks
  // and 2026-12-07 later "in-house promos only"). Group "City · cards and Nexus". Each 0 = the city before this lane exactly.
  {
    id: 'city.cards', label: 'Lanternside: Evolution Hall and its wings - the Frame Walls, the Print Studio, the Challenge Kiosks, the Teacher Wing, Made by Players', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · cards and Nexus',
    source: 'lib/adventure/city/cityUi.ts CITY_CARDS',
    hint: 'Six dark arches on Crossroads Court become the hall of Creator Cards and its wings, each card opening the real card pages directly (your card in the editor, your challenges, the ladder, teaching and courses). No card of anyone is framed yet, so no under-18 card can be. Made by Players opens soon. Drawn into the far city mesh: no draw added. 0 = their dark arches.',
  },
  {
    id: 'city.nexus', label: 'Lanternside: the Nexus campus shell - the classroom, the help desk, and the Studio benches (open soon)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · cards and Nexus',
    source: 'lib/adventure/city/cityUi.ts CITY_NEXUS',
    hint: 'Nine dark arches in Soundcheck Row become the game-maker campus. The campus, the classroom and the help desk open their real pages to everyone; the Build Floor, the Idea Wall, the Parts Library and the Launch Pad say open soon to everyone (Nexus Studio is on hold and linked from nowhere). The arcade and the jam stage open soon. 0 = their dark arches.',
  },
  {
    id: 'city.promos', label: 'Lanternside: the Broadcast House, the Show Board, billboards, stop panels and the Tall Screen, with house promos only', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · cards and Nexus',
    source: 'lib/adventure/city/cityUi.ts CITY_PROMOS',
    hint: 'The channel house on the square and the city screens. Each shows a promo from the curated house list (FEL modes, places and pages; never an ad, a sponsor or tracking; the same for everyone, picked by the day) and opens a real page or walks you to a place. No video yet. 0 = no house screens and the Broadcast House a dark arch.',
  },
  // lane/city-c4a (2026-12-16, WORLD-LOCATIONS-SPEC phase 4 part A "the arts and the party"; owner card 2026-12-08 pick 6, the doors'
  // order). Group "City · arts". 0 = C3's city exactly.
  {
    id: 'city.arts', label: 'Lanternside: the arts and the party - Soundcheck Row, the Boardwalk Stage, Screen and Arcade, the Picnic Lawn, Bandshell and Clubhouse', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · arts',
    source: 'lib/adventure/city/cityUi.ts CITY_ARTS',
    hint: 'Fourteen places get lit facades with a gold ring and a card that opens their games and pages directly: Groove Academy, The Cypher, The Read, The Scene Vault, Deep Crates, the Maker Loft, The Chair and the Night Rooftop Court on Soundcheck Row; the Boardwalk Stage, the Screen and the Arcade on the street out of Venice; the Picnic Lawn, the Bandshell and the Clubhouse in the Commons. Each page keeps its own sign-in and age gates. A place that waits on a chapter is drawn dark under the life switch and still opens. Drawn into the far city mesh: no draw added. 0 = their dark arches.',
  },
  {
    id: 'city.artsRooms', label: 'Lanternside: rooms behind the arts doors, built from the shared interior kit', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · arts',
    source: 'lib/adventure/city/cityUi.ts CITY_ARTS_ROOMS',
    hint: 'With the arts on, the nine places that are interiors (the studio, the dance floor, the theatre, the cinema, the record shop, the loft, the barber, the arcade and the clubhouse) get Go inside on their card: a short fade, a room from the shared kit (one mesh, no texture) with the place card at its desk and a ring to step back out. The city is not drawn while you are inside. 0 = the facade and its card only.',
  },
  // lane/city-cull (2026-12-16; city-c4a's and city-c4b's finding: the city phone row read over on Soundcheck Row facing west). 0 = today.
  {
    id: 'city.veniceCull', label: 'Lanternside: from the city, the pieces of Venice the haze has taken are not drawn (1) / all of Venice while it streams in (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · shell',
    source: 'lib/adventure/city/cityVeniceCull.ts CITY_VENICE_CULL',
    hint: 'Venice streams in as one scene inside 320 m of its park, so from Soundcheck Row and the Nexus campus all of it was drawn: the hoops, the courts, the rings, the pier and the watchers, 300 to 500 m off and 98 percent haze colour, and a phone frame facing west read over the city row. With 1, from the city (never in the park, never in /play/venice) each piece of Venice further than 360 m from the camera, the shell own hide distance, is not drawn, and comes back 8 m inside it. Every tier. 0 = all of Venice whenever it is streamed in.',
  },
  {
    id: 'city.veniceBatch', label: 'Lanternside: from the city, the sets of one shape in Venice are drawn as one mesh each (1) / as Venice builds them (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · shell',
    source: 'lib/adventure/city/cityVeniceCull.ts CITY_VENICE_BATCH',
    hint: 'From Commons and Highpine, about 180 m from the park, every piece of Venice is inside the hide distance, and the frames facing Venice still read 60 active meshes on a phone against the city row of 56. Venice draws its four hoops (one scan), its gold rings and its painted courts as separate meshes. With 1, from the city (never in the park, never in /play/venice) each such set is drawn as one mesh with a copy per member: the same shape, material and place, so the same picture, about 11 fewer active meshes. Needs city.veniceCull. 0 = the meshes as Venice builds them.',
  },
  {
    id: 'city.veniceFar', label: 'Lanternside: from the city, the small still things of Venice are drawn as one mesh, and its far watchers not at all (1) / each its own (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · shell',
    source: 'lib/adventure/city/cityVeniceFar.ts CITY_VENICE_FAR',
    hint: 'The Commons looking back over Venice was at the city row on a phone (76 draws of 76). With 1, from the city (never in the park) the posts, poles, benches, bushes, low palms and the pier are one mesh once they are 80 m off, in the same places and colours, and the watchers of the courts, three pixels tall, are not drawn past 230 m. 0 = as before.',
  },
  // lane/city-c5 (2026-12-16, WORLD-LOCATIONS-SPEC phase 5 "sports grounds and the fighting quarter"; owner 2026-12-07 pick 1 "World
  // first, menus stay"). Group "City · sports". 0 = today's city exactly.
  {
    id: 'city.sports', label: 'Lanternside: sports grounds and the fighting quarter - the Venice spots, Floodlight Hill, Cedar Steps and the Pitch-and-Putt', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · sports',
    source: 'lib/adventure/city/cityUi.ts CITY_SPORTS',
    hint: 'Twenty-one places get a lit door or a stand with a gold ring and a card that opens their existing games and pages directly: the ten Venice spots on the street out of the park (skate, the bowl, the nets, the pitch, the ring, the weights, the paddle courts, the start line, the sandlot, the break), Triumph Arena, Floodlight Stadium, Hilltop Ballpark, the Clay Courts and the Hall of Banners, Cedar Dojo, the Ring Hall, the Neon Cage, the Tournament Yard and Canopy Court, and the Pitch-and-Putt. Each page keeps its own sign-in and age gates (the fights too). A place that waits on a chapter is drawn dark under the life switch and still opens. The doors reuse their dark arches boxes in the far city mesh (no growth); the stands and extras are one near-only mesh, and one ring shows at a time. 0 = their dark arches.',
  },
  {
    id: 'city.sportsRooms', label: 'Lanternside: rooms behind the sports doors, built from the shared interior kit', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · sports',
    source: 'lib/adventure/city/cityUi.ts CITY_SPORTS_ROOMS',
    hint: 'With the sports on, the five places that are interiors (Triumph Arena, the Hall of Banners, Cedar Dojo, the Ring Hall and the Neon Cage) get Go inside on their card: a short fade, a room from the shared kit (one mesh, no texture) with the place card at its desk and a ring to step back out. 0 = the facade and its card only.',
  },
  // ── lane/game-shots (owner 2026-12-07: "Shots fit the moment … floaters, fadeaways, step-backs, layups by approach angle, dunks by run-up.
  // How closely you're guarded really changes the odds. Moves chain into each other smoothly"). Every switch's 0 = the game before. ──
  {
    id: 'hoops.shotSelectOn', label: '1v1: the game picks the shot for the situation (1) / the shot as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · shots',
    source: 'lib/babylon/hoops/shotSelect.ts SHOT_SELECT_ON',
    hint: 'On: driving in with a body ahead at 3.4–4.6 m and still pushing at the rim is a RUNNER (let go of the stick for the pull-up); set up with him on your chest and the stick pulled back is a FADEAWAY; down the middle at pace and open is a FINGER ROLL, along the baseline a BASELINE LAYUP on the outside hand, off the wing with him in your path a EURO STEP; floaters and layups go up on the hand away from him; a dunk off a short gather is the two-hand flush, off a long run the tomahawk. Off: the shot as before.',
  },
  {
    id: 'hoops.shotSelect3v3', label: '3v3: the game picks the shot for the situation (1) / the shot as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · shots',
    source: 'lib/babylon/hoops/shotSelect.ts SHOT_SELECT_3V3',
    hint: 'The 1v1\'s pick for the 3v3 hero (the runner, the face-up fade, the layups by angle, the hand away from the nearest man). Its own switch: a 3v3 gameplay change. Off: as before.',
  },
  {
    id: 'hoops.shotOddsOn', label: '1v1: where he stands and the kind of shot change the odds (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · shots',
    source: 'lib/babylon/hoops/shotSelect.ts SHOT_ODDS_ON',
    hint: 'The green decides as ever; only its width moves. On: on a jump shot, a man behind or beside you contests less than one between you and the rim (a layup keeps his full contest); a contested jump shot\'s green narrows a little more (both sides of the ball); a harder shot of its kind (a runner, a step-back, a baseline fade, a pull-up at a sprint) has a narrower green. The open green, its centre and its timing are unchanged. Off: as before.',
  },
  {
    id: 'hoops.shotOdds3v3', label: '3v3: where he stands and the kind of shot change the odds (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · shots',
    source: 'lib/babylon/hoops/shotSelect.ts SHOT_ODDS_3V3',
    hint: 'The 1v1\'s odds for the 3v3 (my shots and the rivals\' jump shots). Its own switch: a 3v3 gameplay change. Off: as before.',
  },
  {
    id: 'hoops.contestBehindK', label: 'Shots: a man straight behind you contests this share (beside: halfway)', def: 0.4, min: 0, max: 1, step: 0.05, unit: '×', group: 'Hoops · shots',
    source: 'lib/babylon/hoops/shotSelect.ts CONTEST_BEHIND_K',
    hint: 'On a jump shot his distance, hand and closeout count this much from behind you, all of it between you and the rim. A finish, his contest jump and the block are unchanged. 1 = where he stands does not matter (as before).',
  },
  {
    id: 'hoops.contestBiteJump', label: 'Shots: a fully contested jump shot has its green narrowed this much more', def: 0.3, min: 0, max: 0.5, step: 0.05, unit: '', group: 'Hoops · shots',
    source: 'lib/babylon/hoops/shotSelect.ts CONTEST_BITE_JUMP',
    hint: 'On top of the meter\'s own contest narrowing, × (1 − this × contest): a smothered jumper is a long shot, an open one is untouched. Both sides of the ball. 0 = as before.',
  },
  {
    id: 'hoops.runnerMaxM', label: 'Shots: the runner reaches this far from the rim', def: 4.6, min: 3.4, max: 6, step: 0.1, unit: 'm', group: 'Hoops · shots',
    source: 'lib/babylon/hoops/shotSelect.ts RUNNER_MAX_M',
    hint: 'A drive still pushing at the rim with a body ahead, between the floater\'s 3.4 m and this, goes up as a one-foot runner instead of stopping for a pull-up. 3.4 = no runner.',
  },
  {
    id: 'hoops.shotEntryMatch', label: 'Shots: a shot clip starts where it matches the body (1) / from its first frame (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · shots',
    source: 'lib/babylon/anim/entryMatch.ts SHOT_ENTRY_MATCH',
    hint: 'A gather, a finish or a footwork step is entered at the frame of its wind-up whose legs, spine and arms are closest to the body\'s stride (and moving the same way), instead of snapping to its first frame. The release still lands on the green and the feet on the floor when they did. Drawn only. Ships OFF: measured no gain with today\'s clips (they all open from one stance); it waits for the foot-order twins in the animation brief. Off: as before.',
  },
  {
    id: 'hoops.shotEntryMax01', label: 'Shots: a shot clip may be entered at most this far in', def: 0.3, min: 0, max: 0.6, step: 0.05, unit: '', group: 'Hoops · shots',
    source: 'lib/babylon/anim/entryMatch.ts ENTRY_MAX01',
    hint: 'Share of the clip. Half of a finish\'s wind-up before its release is always kept.',
  },
  {
    id: 'hoops.shotEntryFadeMaxSec', label: 'Shots: the blend into a shot clip may last up to this when the body is far from it', def: 0.15, min: 0.06, max: 0.25, step: 0.01, unit: 's', group: 'Hoops · shots',
    source: 'lib/babylon/anim/entryMatch.ts ENTRY_FADE_MAX_SEC',
    hint: 'The animator\'s own crossfade into a gather, a finish or a footwork step: asked at 0.06 s plus 0.0025 s a degree the stride is past 15° from the clip\'s start, up to this; the beat rule\'s 0.1 s floor still holds (so it only lengthens past about 31°). 0.06 = as before.',
  },
  // ── lane/players-cc0 (owner 2026-12-07: "Trying to close the gap between us and 2k." → "Both": CC0 players now, the art agent's
  // console-grade players later). Each is read once when a body spawns; each also takes `?art.<name>=0|1` for one load. ──
  {
    id: 'art.faceRig', label: 'Faces: the CC0 face rig — 51 face shapes; on desktop and TV real eyeballs, cornea, tear line, teeth, tongue and lashes (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/artPlayers.ts FACE_RIG',
    hint: 'Every MakeHuman body (your player and the rivals) gets MakeHuman\'s CC0 face shapes with the art brief\'s names (blinks, eye looks, brows, smiles, the jaw…). Desktop and TV also get eyeballs that turn, a clear cornea, a lid shadow and tear line, teeth, gums, a tongue and lash cards. Phones: the shapes on the skin only, no new mesh or draw. 0 = the face as before.',
  },
  {
    id: 'art.faceLife', label: 'Faces move: blinks, the eyes look, an effort face on shots and dunks, a shout on a big make (1) / a still face (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/faceLife.ts FACE_LIFE',
    hint: 'A blink every 2–6 s; the eyes turn toward what the player watches; brows down and lips pressed while a shot, layup or gather plays (harder on a dunk); the shooter shouts on a dunk, a buzzer or a big make, smiles on a small one, and looks surprised when blocked. Presentation only. 0 = the face holds still.',
  },
  // ── hero-one (lane/hero-one, 2026-12-24): one finished character on the 1v1 player, for the owner's look ──
  {
    id: 'art.heroOne', label: 'You, everywhere: the finished character where your whole look shows on it (2) / and in places still being checked (3) / 1v1 preview, as made (1) / as before (0)', def: 0, min: 0, max: 3, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/heroOneSwitch.ts HERO_ONE',
    hint: 'One body made as one person: face, eyes, hair, jersey, shorts, socks and shoes in one file, on the same skeleton and moves. Only ever the player, never an opponent. 2 = it wears the player\'s own skin tone, eyes, hair, colours, number and name, in every place checked with it (today: 1v1, 3v3, 3-Point, the profile, the Closet, the Creator and the workouts). The Dunk Contest, the Dunk Duel and Karate Endless are locked: today\'s body at every value. A player who chose a woman\'s body gets the finished woman. Anyone whose look it cannot show in full (a bought or earned garment, Creator work, another height or build) keeps the body of before. 3 = the same, and also in the places still being checked (the Carnival, the hub, the Coast, motion lessons): for judging. 1 = the first preview: everyone gets it, undressed, in 1v1. 0 = nothing of it loads. Takes a new match (it is read when the body spawns), or ?art.heroOne=2 for one load.',
  },
  {
    id: 'art.heroFloor', label: 'The finished character stands on the soles of its shoes, toes and all (1) / as before, the shoes a little in the floor (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/cleanRiggingSwitch.ts HERO_FLOOR',
    hint: 'Works only where a finished body is shown (art.heroOne). Its shoes are made 28 mm under the body, and most moves dip deeper: standing, running, dribbling and landing stood 3 to 12 cm in the court. 1 = toes that point into the floor come up at the ankle, then the hips and knees take the rest. Nothing is lifted in a jump. 0 = as before.',
  },
  // ── muscle-view (lane/muscle-view, 2026-12-24; owner: "Models that beat the competition"): the library's Muscles tab, moving ──
  {
    id: 'art.muscleLayer', label: 'Exercise library: the Muscles tab plays the exercise and the skin fades to the muscles (1) / a coloured body standing still (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/library/muscleLayerKnob.ts MUSCLE_LAYER',
    hint: 'The main muscles light gold through the working part of the rep and ease in the return; the helpers are blue and dimmer. Slow motion, pause, front and back. Bodies with a muscle layer: the man, the woman and the finished 1v1 player; any other body keeps the coloured view. 0 = nothing of it loads. Reopen the exercise to see a change.',
  },
  // ── builder-bar (lane/builder-bar, 2026-12-25; owner: "make sure the builder for the features, face, skin, tattoos etc meet the bar") ──
  {
    id: 'art.builderBar', label: 'Character builder: starting faces and a mix, skin marks, tattoos that sit in the skin, a closer camera and better light (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/creator/look/builderKnob.ts BUILDER_BAR',
    hint: 'What the Closet offers. A look made with it is drawn the same in every match, on or off, and a look saved before is untouched. 0 = the Closet of today. Reopen the Closet to see a change, or ?art.builderBar=1 for one load.',
  },
  // ── cast-one (lane/cast-one, 2026-12-24): the second finished character, a woman, for the owner's look ──
  {
    // lane/owner-one (2026-12-25): the owner's own likeness, on his account only (lib/babylon/core/ownerOne.ts)
    id: 'art.ownerOne', label: 'The owner, everywhere he plays: his new body (1) / the scan (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/heroOneSwitch.ts OWNER_ONE',
    hint: 'The owner made as a finished character, only from the scan already in the game: face, locs, build and tone, in a navy, purple and gold number 1. It stands wherever the scan stands today, for the account the server says owns the scan and for nobody else: on any other account this does nothing. The Physics Arena and the Muscles tab keep the scan. 0 = nothing of it loads. If its file will not load, the scan does. Takes a new match, or ?art.ownerOne=1 for one load.',
  },
  {
    id: 'art.castOne', label: 'The 1v1 player: the finished woman, a preview (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/castOne.ts CAST_ONE',
    hint: 'The second finished character, made by the same command as the first: her own face, braids, body and kit in one file, on the same skeleton and moves. Only the player in 1v1 and only while this is on; the finished man goes first when both are on. 0 = nothing of it loads. Takes a new match, or ?art.castOne=1 for one load.',
  },
  {
    id: 'art.eyeDeep', label: 'Finished people: eyes with a cornea, a sharp catch-light and a shaded white (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/creator/eyes/eyeLife.ts EYE_DEEP',
    hint: 'Only bodies made by the finished-character command (you, the cast, the opponents, the story people) and only where art.eyeLife is on. The eye bulges over the iris, light gathers low in it, its rim is darker, and the white is shaded under the lid and in the corners. No extra draw. 0 = the eyes as before. Takes a new match, or ?art.eyeDeep=1 for one load.',
  },
  {
    id: 'art.rivalTone', label: 'Finished opponents and story partners: skin as the roster names it (0) / halfway (0.5) / the look of today (1)', def: 0.5, min: 0, max: 1, step: 0.1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/rivalsOne.ts RIVAL_TONE',
    hint: 'The owner chose halfway for all 24 (2026-12-31). Measured on cheek and shin in the light of a match; the deepest keep the lift he chose for deep skin. Does nothing while art.rivalsOne and art.storyOne are 0. Takes a new match, or ?art.rivalTone=0 for one load.',
  },
  {
    id: 'art.rivalsOne', label: 'Basketball opponents: finished bodies, a preview (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/rivalsOne.ts RIVALS_ONE',
    hint: 'The same opponents, name for name, each in a body made by the same command as the finished man and woman. Only in 1v1, 3v3 and the three-point contest (the Dunk Contest, the Dunk Duel and Karate Endless are locked and keep today’s people), and only people whose new body is finished; everyone else is as before. 0 = nothing of it loads. Takes a new match, or ?art.rivalsOne=1 for one load.',
  },
  {
    id: 'art.storyOne', label: 'Story people: finished bodies, a preview (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/rivalsOne.ts STORY_ONE',
    hint: 'The partner who walks with you in the story and the person in the Sanctuary, the same people in the bodies made for the basketball opponents. Only people whose new body is finished; everyone else is as before. The shadow rival is your own look a second time, in the finished body and still drained to grey. 0 = nothing of it loads. Takes a new visit, or ?art.storyOne=1 for one load.',
  },
  {
    id: 'art.skinEdge', label: 'Finished players only: soft warm light where skin turns out of the light (1) / a hard edge (0)', def: 1, min: 0, max: 2, step: 0.1, unit: 'x', group: 'Art · players',
    source: 'lib/babylon/core/skinEdge.ts SKIN_EDGE',
    hint: 'Light goes a little way into skin and comes out redder, so a face has no hard line between lit and dark. Costs no texture and no draw. It only reaches the finished players (art.heroOne, art.castOne). Takes a new match.',
  },
  {
    id: 'art.heroMaps', label: 'Finished players on a computer: hair, shine and bare-skin pictures at half size, face and jersey whole (1) / every picture whole (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/scene/heroMapCap.ts HERO_MAPS',
    hint: 'A finished player brings 17 pictures, 259 MB on the graphics card for him and 227 MB for her. At 1 the ones nobody can read whole go up smaller: about 100 MB less for him. The face, the jersey and every relief that catches light stay whole. Phones are not touched. Takes a new match.',
  },
  // ── rig-bar (lane/rig-bar, 2026-12-25): the extended skeleton on the finished players, for the owner's look ──
  {
    id: 'anim.rigExtras', label: 'Finished players only: fingers that close on the ball and the rim, arms and knees that keep their shape (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/anim/rigExtras.ts RIG_EXTRAS',
    hint: '1v1 and 3v3 only. Adds finger bones and small helper bones to the finished man and woman (art.heroOne, art.castOne). The palm turns to the ball and each finger closes until it touches; a turned forearm, a bent elbow or knee and a raised shoulder keep their thickness. Every move stays the same on the main bones. The held ball sits up to 4 cm further out, in the palm. 0 = the same file and bones as before. Takes a new match, or ?anim.rigExtras=1 for one load.',
  },
  {
    id: 'anim.hangTurn', label: 'The finished players hang on the rim: lets go with one hand and turns to land facing the court (1) / faces the board until he lands (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/anim/rimReach.ts HANG_TURN',
    hint: 'Needs the finger bones (anim.rigExtras). Both hands take the iron the same way in both. At 1 one hand lets go 0.2 s before the hang ends, he swings round to that side and comes down facing the court, the way every other body lands.',
  },
  {
    // lane/phone-cloth (2026-12-28)
    id: 'art.clothWhole', label: 'Shirts and shorts from a game camera: whole (1) / broken into specks, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/garmentFixes.ts CLOTH_WHOLE',
    hint: 'Every mode and every body that wears the kit. A shirt and shorts were pulled toward the camera, further the smaller the player is drawn, so from a game camera the shorts showed through the shirt and the shirt through a braid. At 1 whatever is in front is in front. Close up nothing changes. No extra draws. Read when a body is dressed.',
  },
  {
    // lane/closet-clothes (2026-12-29)
    id: 'art.kitShoe', label: 'The kit shoe every player and rival wears: put back in shape (1) / crumpled at the toes, as in the files (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/kitShoe.ts KIT_SHOE',
    hint: 'The low shoe of the kit bodies (not the finished ones) has its inner side pushed out and its toe crumpled in every body file. At 1 it is put back row by row as a player is dressed: same length, height, outer side, sole and colours, and its sock with it. No extra draws or downloads. The Dunk Contest, the Dunk Duel, Karate Endless and the Physics Arena keep the old shoe at any value. Takes a new match, or ?art.kitShoe=1 for one load.',
  },
  {
    // lane/closet-clothes (2026-12-29)
    id: 'art.closetClothes', label: 'Finished players: the Closet hoodie, jacket, trousers and shoes are made like real ones (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/finishedClothes.ts CLOSET_CLOTHES',
    hint: 'Only on the finished bodies (art.heroOne). At 1 a hoodie, a jacket worn half open, full-length trousers or low shoes from the Closet or an outfit is a finished piece in the colours picked: a hoodie with ribbed cuffs and hem, a pocket, cords and a lined hood that lies down, a jacket with a standing collar and an open zip, trousers with a waistband, pockets and a hem that sits on the shoe, a leather court shoe, and folds that follow the arms and legs. Other cuts (short sleeves, hood up, a crop, capri, wide flares) stay as they are. Phones wear a lighter copy. Reload to change.',
  },
  {
    // lane/cloth-bar (2026-12-28)
    id: 'art.clothTailored', label: 'Hoops jersey, T-shirts and court shorts: cut, sewn and draped like real clothes (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/clothTailored.ts CLOTH_TAILORED',
    hint: 'The two kit bodies players see today, and the 24 rivals. At 1 the court jersey, the two T-shirts and the court shorts are new garments: a flat pattern, sewn and draped by cloth simulation, with a rib collar, bound arm holes, turned hems, seams, stitching and folds, and bigger numbers. Phones wear a lighter copy. Reload to change.',
  },
  {
    // lane/cloth-bar (2026-12-29): ships 0; turning it on is the call of the owner
    id: 'art.clothKnit', label: 'Computers: the sewn clothes show their knit, and folds that answer the body (1) / plain cloth, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/clothTailored.ts CLOTH_KNIT',
    hint: 'The clothes of art.clothTailored, on computers only. At 1 a jersey shows its mesh and a T-shirt its rib close up, at their true size, and a crouch or a raised arm brings its own folds. It was meant to be there from the start, but its numbers never reached the graphics card. No extra draws. Reload to change.',
  },
  {
    // lane/cloth-bar (2026-12-29): on since the owner's "Yes to the picks"
    id: 'art.clothGi', label: 'The karate match: both fighters wear a real gi with a tied belt (1) / a T-shirt and court shorts, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/clothTailored.ts CLOTH_GI',
    hint: 'Only the one-on-one karate match, never Karate Endless. A wrap jacket with stitched lapels, loose trousers and a belt, cut, sewn and draped like the other clothes of art.clothTailored (which has to be on). White on a guest, red on the rival. Anything picked in the Closet still wins. Fetched only when on. Reload to change.',
  },
  {
    // lane/cloth-bar (2026-12-29): on since the owner's "Yes to the picks"
    id: 'art.clothMove', label: 'The hems and sleeves of the sewn clothes trail the body as it moves (1) / they stay still, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/clothSway.ts CLOTH_MOVE_ON',
    hint: 'The jerseys, T-shirts and shorts of art.clothTailored. The last hand of a shirt and of the shorts trails the hips and swings past when the body stops, and each sleeve trails its own arm. Always outward, never into the skin. No extra draws. Never in the Dunk Contest, Dunk Duel, Karate Endless or the Physics Arena. Reload to change.',
  },
  {
    // lane/cloth-bar (2026-12-29): on since the owner's "Yes to the picks"
    id: 'art.clothArms', label: 'A raised arm draws the sleeve in, as real cloth does (1) / the sleeve stands wide, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/clothArms.ts CLOTH_ARMS',
    hint: 'The jerseys and T-shirts of art.clothTailored. With both arms up a T-shirt sleeve stood out like a wing. At 1 it takes the shape the cloth simulation gave it, each arm on its own, and an arm that hangs changes nothing. Far opponents on a phone keep the old sleeve. In 1v1 only: no other mode shows it. Read when a body is spawned: reload to change.',
  },
  {
    // lane/cloth-bar (2026-12-29): ships 0; the owner is being asked
    id: 'closet.starterNoPick', label: 'The clothes a new account is born in give way to the uniform of a mode (1) / they count as a pick and hide it, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/starterPick.ts STARTER_NO_PICK',
    hint: 'A signed-in player who never dressed: at 1 they wear the numbered jersey in 1v1, the football shirt, the gi (where it is on). Slot by slot: anything else from the Closet wins, and a colour they picked tints the uniform. Somebody who chose the starter tee on purpose cannot be told apart. Never in the Dunk Contest, Dunk Duel, Karate Endless or the Physics Arena, and nothing changes where a place has no uniform. Reload to change.',
  },
  {
    // lane/cloth-bar (2026-12-30): ships 0; turning it on is the call of the owner
    id: 'art.clothFar', label: 'The Coast townsfolk on a phone: the sewn shirt on their light bodies (1) / the shirt in the body file, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/clothTailored.ts CLOTH_FAR',
    hint: 'The four people who talk to you on the Coast stand on far bodies on a phone, whose shirt was thinned from the old one. At 1 they wear the shirt of the tailor, thinned to the same number of triangles and no heavier. Only there, only them, and only with art.clothTailored on. Read when the town loads.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'art.inkDaylightSoft', label: 'Daylight places: a thinner slate outline with no purple cast (1) / the indigo outline, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/visual/AnimeInk.ts INK_DAYLIGHT_SOFT',
    hint: 'Only in daylight, alpine and overcast light. Golden hour, dusk, night, the arena and the dojo keep the crisp indigo line.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'art.kitSeamFix', label: 'Clothes: one more ring of hidden skin under close cloth, at the shoulder and hip seams (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/core/bodyMask.ts KIT_SEAM_FIX',
    hint: 'Stops skin and its outline showing through at the shirt shoulder and shorts hip. The band kept at hems, cuffs and armholes is untouched.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'art.duelRivalClean', label: 'Storm Duel rival: no bands hung on the body, a thin outline (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · players',
    source: 'lib/babylon/visual/duelRivalClean.ts DUEL_RIVAL_CLEAN',
    hint: 'The rival spawns without the cyan headband, wristbands and sleeves, and the mode\'s outline is about a pixel wide instead of 1.5 cm.',
  },  // ── lane/game-ai-teams (owner pick 2026-12-07 "smarter teams"): the rival reads how you defend across possessions (hoops/defenseHabit), and
  // 3v3 men off the ball keep spacing and cut (hoops/offballTeamwork). Every switch 0 = the game before exactly; all three SHIPPED ON, measured
  // and flagged (docs/FEEL-PANEL.md "Hoops · smarter teams"); every number is new (felt by nobody). ──
  {
    id: 'hoops.rivalHabitOn', label: 'Rival reads how you defend: sag and he shoots more, crowd and he drives more (1) / today (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · smarter teams',
    source: 'lib/babylon/hoops/defenseHabit.ts RIVAL_HABIT_ON',
    hint: '1v1 and 3v3. He keeps a running read of how far you play off him while you are in front of him, possession to possession. Sag (past the sag line) and he shoots over you more: the sag read taken more often, a rhythm pull-up off his size-up. Crowd (inside the crowd line) and he goes at you: a shorter size-up, the go moves (cross, hesitation, in-and-out, spin) weighted up, and he keeps attacking longer before the pull-up. × the tier\'s adapt rate: ROOKIE never adapts. The odds of every shot are unchanged. 0 = no read at all.',
  },
  {
    id: 'hoops.rivalHabitK', label: 'Rival reads how you defend: strength', def: 1, min: 0, max: 2, step: 0.05, unit: '×', group: 'Hoops · smarter teams',
    source: 'lib/babylon/hoops/defenseHabit.ts RIVAL_HABIT_K',
    hint: 'How hard he leans on the read (× the tier\'s adapt rate: PRO 0.35, ELITE 0.75, ROOKIE 0).',
  },
  {
    id: 'hoops.rivalHabitSagM', label: 'Rival reads how you defend: you sag past', def: 1.9, min: 1.4, max: 3.5, step: 0.05, unit: 'm', group: 'Hoops · smarter teams',
    source: 'lib/babylon/hoops/defenseHabit.ts RIVAL_HABIT_SAG_M',
    hint: 'A running cushion at or past this is a full sag (he shoots over it); the rhythm pull-up needs you this far off at the time.',
  },
  {
    id: 'hoops.rivalHabitCrowdM', label: 'Rival reads how you defend: you crowd inside', def: 1.2, min: 0.8, max: 1.6, step: 0.05, unit: 'm', group: 'Hoops · smarter teams',
    source: 'lib/babylon/hoops/defenseHabit.ts RIVAL_HABIT_CROWD_M',
    hint: 'A running cushion at or inside this is a full crowd (he drives it). The bodies rest about 1.0–1.1 m apart.',
  },
  {
    id: 'hoops.teamSpacingOn', label: '3v3 off the ball: hold the spot with the most room — drift and lift (1) / one lane spot (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · smarter teams',
    source: 'lib/babylon/hoops/offballTeamwork.ts TEAM_SPACING_ON',
    hint: 'Both teams\' men off the ball pick one of five spots (two corners, two wings, the top) with the most room from the ball and their team-mates, and move only when another is clearly better: a drive at his side sends him to the corner, a swing away lifts him back. 0 = his one lane spot at 5.5 m, as today.',
  },
  {
    id: 'hoops.teamSpaceRadiusM', label: '3v3 off the ball: the spots stand this far from the rim', def: 6, min: 4.5, max: 7.5, step: 0.1, unit: 'm', group: 'Hoops · smarter teams',
    source: 'lib/babylon/hoops/offballTeamwork.ts TEAM_SPACE_RADIUS_M',
    hint: 'With the spacing on. Today\'s one spot is at 5.5 m; the arc is 6.71 m in the corners and 7.24 m at the top.',
  },
  {
    id: 'hoops.teamCutsOn', label: '3v3 off the ball: cut — backdoor, basket, give-and-go — and the handler finds the cutter (1) / today (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · smarter teams',
    source: 'lib/babylon/hoops/offballTeamwork.ts TEAM_CUTS_ON',
    hint: 'A man whose defender is up in the passing lane goes backdoor; a man whose defender left him cuts into the space; a man who just passed cuts (give-and-go). He cuts to the block with the most room, then spaces again (one cut per 4 s). Their handler (PRO and up) hits an open cutter with a leading pass. Their team cuts by tier: ROOKIE never. Your team-mates read every cut. 0 = today.',
  },
  // ── lane/variety-presentation (owner 2026-12-08: close the gap to a console basketball game, "variety + presentation"). Each is read
  // when a body spawns, a mode mounts or a shot starts; each also takes `?<id>=<value>` for one load. 0 = as before. ──
  {
    id: 'look.npcBodyVariety', label: 'Court NPCs: each body its own build (lean to heavy) — as modelled (0) / desktop and TV (1) / and phones (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Presentation · players',
    source: 'lib/babylon/core/npcVariety.ts NPC_BODY_VARIETY',
    hint: 'Every AI body on a basketball court is dealt a build from its own seed — lean, wiry, athletic, strong, power or heavy — drawn as bulk on the skin and the clothes (the Creator\'s shape), plus a touch on the hands and feet. No bone moves: no hitbox, reach or ball changes. Heights stay equal on the 1v1 and 3v3 courts (the reach-freeze rule); casual places also vary the height. Never your own player. Phones at 2 only (a shaped body keeps its full-detail parts there).',
  },
  {
    id: 'look.npcAccessoryVariety', label: 'Court NPCs: maybe one more piece — an arm band, a knee sleeve or a wide headband — none (0) / desktop and TV (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Presentation · players',
    source: 'lib/babylon/core/npcVariety.ts NPC_ACCESSORY_VARIETY',
    hint: 'On top of what each AI body already wears, about half get one more piece, never one they have: a band round the biceps, a compression sleeve under the knee or a wide terry headband, in white, black or their outfit\'s accent. Built in code (no asset). Desktop and TV only: each piece is a draw the 3v3 phone row does not have. 0 = what they wore before.',
  },
  {
    id: 'look.npcShoeVariety', label: 'Court NPCs: each body picks its own shoes (1) / the outfit shoes for every body (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Presentation · players',
    source: 'lib/babylon/core/npcVariety.ts NPC_SHOE_VARIETY',
    hint: 'A team in one jersey used to stand in one pair of shoes (the outfit was dealt by the team colour). Each body now picks from white, black, grey or its outfit\'s own. A colour on a material it already has: no draw, every tier. 0 = as before.',
  },
  {
    id: 'look.gameSweat', label: '1v1 / 3v3: everyone gets sweatier as the game goes on — off (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Presentation · players',
    source: 'lib/babylon/visual/gameSweat.ts GAME_SWEAT',
    hint: 'With every minute of live play the skin of every player takes more sheen and gets a touch darker, and the jerseys (the shorts half as much) darken like damp cloth. The hero\'s own effort sweat still runs on top. Colour and shine only: no draw, no texture, no shader change. Phones write it every 5 s instead of every second. 0 = no game sweat, as before.',
  },
  {
    id: 'look.gameSweatFullMin', label: '1v1 / 3v3: minutes of live play until the sweat is full', def: 8, min: 1, max: 30, step: 1, unit: 'min', group: 'Presentation · players',
    source: 'lib/babylon/visual/gameSweat.ts GAME_SWEAT_FULL_MIN',
    hint: 'How fast the game sweat builds: linear from dry at the tip-off to full at this many minutes of live play (the intro, replays and pauses do not count). Lower = wet sooner.',
  },
  {
    id: 'pres.introCloseUp', label: '1v1 / 3v3 intro: the player shot pushes in to a close-up of the face — as before (0) / full (1)', def: 1, min: 0, max: 1, step: 0.1, unit: '', group: 'Presentation · players',
    source: 'lib/babylon/scene/presentationCams.ts INTRO_CLOSE_UP',
    hint: 'The walk-in intro\'s shot on your player keeps pushing in until it holds the head and shoulders on a longer lens, eye level. Same length, same skip; the play camera is untouched. In between = part of the way. 0 = the shot as before.',
  },
  {
    id: 'pres.celebrateCam', label: '1v1 / 3v3: a celebration close-up on the winner before the result card — none (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Presentation · players',
    source: 'lib/babylon/scene/presentationCams.ts CELEBRATE_CAM',
    hint: 'When you win, the camera orbits slowly in to your player\'s face for 2.8 s behind the letterbox before the result card (any press skips it). The game is already over: the score and the result are unchanged. Never on a loss or with reduced motion. 0 = the card at once, as before.',
  },
  {
    id: 'pres.dof', label: '1v1 / 3v3: the intro close-up and the celebration blur the background (1) / sharp (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Presentation · players',
    source: 'lib/babylon/scene/presentationCams.ts PRES_DOF',
    hint: 'A shallow depth of field on the presentation shots, focused on the player: the replays\' own lens, already compiled at load (no hitch). Desktop and TV only; phones stay sharp. The replays keep their blur either way. 0 = sharp.',
  },
  {
    id: 'pres.broadcastGrade', label: '1v1 / 3v3: a broadcast colour grade on the intro, replays and the celebration — the venue grade (0) / full (1)', def: 1, min: 0, max: 1, step: 0.1, unit: '', group: 'Presentation · players',
    source: 'lib/babylon/scene/presentationCams.ts BROADCAST_GRADE',
    hint: 'While a presentation shot is on screen the picture eases to a TV look: a little more contrast and saturation, warm highlights, cool shadows; back to the venue\'s grade for play. Uniforms on the grade already running: no cost, every tier. 0 = the venue\'s grade throughout.',
  },
  {
    id: 'pres.broadcastTonemap', label: '1v1 / 3v3 on desktop and TV: the neutral broadcast tone curve for the whole game (1) / ACES as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Presentation · players',
    source: 'lib/babylon/scene/presentationCams.ts BROADCAST_TONEMAP',
    hint: 'Draws the whole game on the Khronos PBR Neutral tone curve instead of ACES: jerseys and skin keep their true hue (ACES pushes saturated colours toward yellow and blue). It changes live play\'s look, so it ships off for your eye. Applies on the next load.',
  },
  // ── lane/sharp-edges (owner pick 2026-12-07: "Sharper edges: smooth the jagged edges on hair, jerseys and outlines (better anti-aliasing), and sharper textures on phones"). ──
  {
    id: 'render.edgesAA', label: 'Edges: the best anti-aliasing for each screen (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Render · edges',
    source: 'lib/babylon/scene/renderEdges.ts EDGES_AA',
    hint: 'Desktop and TV: the 4x multisampling reaches the frame on every path — FXAA steps in where a GPU has no multisampling (before: no smoothing at all there), and while the skin scatter draws the frame its own targets are multisampled too. Phones: the FXAA they already have plus a light sharpen (the next knob), so the smoothing does not soften the jersey prints and the court paint with it. 0 = as before. Applies on the next game load; ?render.edgesAA=0 or 1 for one load.',
  },
  {
    id: 'render.phoneSharpen', label: 'Edges: how strongly a phone is sharpened while the edges are on', def: 0.15, min: 0, max: 0.5, step: 0.05, unit: '', group: 'Render · edges',
    source: 'lib/babylon/scene/renderEdges.ts EDGES_PHONE_SHARPEN',
    hint: 'Phones only, and only while "Edges" is 1: how strongly the frame is sharpened after the tone map (desktop keeps its own 0.25). 0 = no sharpen pass, as before. 0.15 gives back about a fifth of the detail the FXAA softens (jersey numbers, court grain) for one full-screen pass and one draw: the Venice hub\'s sideways frame goes one draw past its old 66. Owner card v29 (2026-12-08): on at 0.15, and the Venice hub\'s phone row raised by one draw (66 → 67).',
  },
  {
    id: 'render.hairCoverage', label: 'Edges: hair cards hold their strands with distance and smooth their edges (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Render · edges',
    source: 'lib/babylon/scene/renderEdges.ts EDGES_HAIR_COVERAGE',
    hint: 'The cut-out hair cards (the players\' and the rivals\' hair, the Creator\'s hair). Every screen: a strand keeps its coverage as the player gets smaller, instead of thinning out and shimmering. Desktop and TV (multisampled): alpha-to-coverage, so a strand\'s edge is smoothed like a silhouette instead of stair-stepped. Lashes and brows are already smooth (blended) and stay as they are. 0 = as before. Applies on the next game load.',
  },
  {
    id: 'render.groundAniso', label: 'Edges: every floor and ground sharp into the distance (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Render · edges',
    source: 'lib/babylon/scene/renderEdges.ts EDGES_GROUND_ANISO',
    hint: 'Every floor and ground surface\'s maps sampled with the GPU\'s best anisotropic filtering (up to 16x), every screen, so lines and grain stay crisp at the camera\'s low angle. The hoops court and the Venice ground already are (venue.courtDetailV2); this reaches the other venues. No memory, no new pass. 0 = as before.',
  },
  {
    id: 'render.highBackingMpx', label: 'Edges: desktop-class GPUs may draw this many million pixels (0 = 2.1, as before)', def: 3.7, min: 0, max: 8.3, step: 0.1, unit: 'Mpx', group: 'Render · edges',
    source: 'lib/babylon/scene/renderEdges.ts EDGES_HIGH_BACKING_MPX',
    hint: 'The high tier only (a discrete GPU, or Graphics: Quality). Every screen is capped at 2.1 million drawn pixels (about 1080p) and stretched to fit; 3.7 lets a 1440p monitor draw 1440p. Costs fill rate in proportion; no frame-rate guard runs on desktop. Phones, the desktop tier and TV browsers keep 2.1 million. Owner card v29 (2026-12-08): on at 3.7. 0 = 2.1 million, as before. Applies on the next game load.',
  },
  // ── lane/adv-phone (2026-12-08; owner: "Basketball smooth on phones", the standard for every mode): the story inside its phone row ──
  {
    id: 'perf.storyPhoneStreaks', label: 'Story on a phone: speed streaks at most 48 alive and grind sparks 24 (1) / their own sizes, 300 and 140 (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Perf · story phone',
    source: 'lib/babylon/adventure/world/storyPhonePerf.ts STORY_PHONE_STREAKS',
    hint: 'Phones only. The speed streaks are made for about 70 alive at full speed, but their system held 300, so a frame the phone dropped emitted a whole frame of streaks at once while the last ones were still alive: up to 162 live particles against the story\'s phone row of 80. A smooth frame never reaches the cap, so the streaks at speed look the same; a dropped frame no longer doubles them. Desktop and TV unchanged. 0 = the systems\' own sizes, as before. Applies on the next load.',
  },
  {
    id: 'perf.storyPhoneScene', label: 'Story on a phone: the same picture in fewer draws — the hub props one batch, the stand-in bodies one mesh each, the dressing kept out of the shadow map (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Perf · story phone',
    source: 'lib/babylon/adventure/world/storyPhonePerf.ts STORY_PHONE_SCENE',
    hint: 'Phones only. (1) and (2) draw the same pixels. (1) From World 1 the hub across the void stays in view, and its 17 dressing props were ten draws (one per model part): they are one static batch, each part\'s colour carried in its vertices. (2) The stand-in bodies (the partner creature, the flying monsters and wisps, the boss\'s weak points) were a mesh per part of one material: each is one mesh now, one draw in the picture and one in the shadow map instead of two or three. (3) The dressing and the Stonerise art are built to throw no shadow on a phone, but the light rig judged a mesh made after the play area was known one frame late and put some back (the hub\'s rocks and oaks, World 1\'s birds): they are taken out again, so those few small shadows go, as their builders meant. Desktop and TV unchanged. 0 = as before. Applies on the next load.',
  },
  {
    id: 'perf.storyPhoneFarHub', label: 'Story on a phone: past this far from the hub (m), its small dressing (props, trims, decor, gate rings) is not drawn; 0 = always drawn', def: 250, min: 0, max: 600, step: 10, unit: 'm', group: 'Perf · story phone',
    source: 'lib/babylon/adventure/world/storyPhonePerf.ts STORY_PHONE_FAR_HUB',
    hint: 'Phones only, with "Story on a phone: the same picture in fewer draws" on. From deep in World 1 the hub is a far island in the haze: its floor, rim and upper level stay, but its props, the trims along its edges, its two decor boxes and the three gate rings are a few pixels each there. Past this distance (on the ground, from the hub\'s floor) they are not drawn, and they come back 10 m nearer. Measured on the same frozen frame, on and off: see docs/FEEL-PANEL.md (adv-phone). 0 = always drawn, as before. Applies on the next load.',
  },
  // ── lane/hoops-online (2026-12-08, owner pick 8 Dec, "beat the 3v3 streetball benchmark", item 1): couch play, pickup games, the bracket ──
  {
    id: 'hoops.sideBySide', label: '1v1 and 3v3: Side by Side, two players on one screen, offered and seated (1) / one player only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · together',
    source: 'lib/hoops/sideBySide.ts SIDE_BY_SIDE_ON',
    hint: 'On: the 1v1 and 3v3 start cards offer SIDE BY SIDE (two pads, or a pad and the keyboard). Each player presses A to sit down; P2 plays the rival (in 3v3 the man who guards P1, with two AI team-mates). A two-player game posts nothing and is never paid. Off = today: one player.',
  },
  {
    id: 'hoops.sbsShotClockSec', label: 'Side by Side 1v1: P2 with the ball pulls up after this long (s)', def: 12, min: 6, max: 30, step: 1, unit: 's', group: 'Hoops · together',
    source: 'lib/hoops/humanAttacker.ts HUMAN_SHOT_CLOCK_SEC',
    hint: 'P2 drives the rival with the stick, crosses over on Circle and shoots on Square; if P2 holds the ball this long the shot goes up from where he stands (the AI rival pulls up after 6 s). New number, chosen here.',
  },
  {
    id: 'hoops.lastFormOn', label: 'Last Form Standing, the knockout bracket, offered (1) / hidden (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · together',
    source: 'lib/hoops/lastForm.ts LAST_FORM_ON',
    hint: 'On: /play/last-form draws a 4 or 8 team single-elimination bracket for 1v1 or 3v3 against the AI (bots fill every spot), and a party host on a server that speaks bracket1 can draw one for friends. Off = today: no bracket.',
  },
  {
    id: 'net.quickMatch', label: 'Online: FIND A PICKUP GAME on the 1v1 and 3v3 start cards, verified adults only (1) / hidden (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Online play',
    source: 'lib/net/quickMatch.ts NET_QUICK_MATCH',
    hint: 'Public matchmaking for hoops on the game server: the waiting players of a mode share one game, bots fill the empty seats after 20 s (1v1) or 30 s (3v3). Teens and guests are refused and pointed at a party with friends. Ships OFF until the owner says public matchmaking is wanted, and it needs the game server update.',
  },
  {
    id: 'net.predictLocal', label: 'Online: draw your own player ahead by your stick while another page runs the game (1, a prototype) / as the world says (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Online play',
    source: 'lib/net/localLead.ts NET_PREDICT_LOCAL',
    hint: 'A page that draws the shared game sees its own player answer the stick a round trip, a tick and the draw delay late. On: your own body is drawn ahead of the world by the distance your stick says it has gone in that time, eased in and out and capped; every other body is drawn as before and nothing extra is sent. Measured in the lane report. A body held up by a wall or a defender is drawn ahead of where it stopped until you let go. Ships OFF.',
  },
  {
    id: 'net.predictMaxM', label: 'Online prototype: the most your own player is drawn ahead (m)', def: 0.9, min: 0.2, max: 2, step: 0.1, unit: 'm', group: 'Online play',
    source: 'lib/net/localLead.ts NET_PREDICT_MAX_M',
    hint: 'Only with the prototype on. The cap on the lead: about a stride and a half. New number.',
    },
  // ── netd-redeploy (2026-12-26; owner 2026-12-25: "input sent to the host only") ──
  {
    id: 'net.inputToRunner', label: 'Online: a page that draws the shared game sends its buttons to the page that runs it only (1) / to every page, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Online play',
    source: 'lib/net/knobs.ts NET_INPUT_TO_RUNNER',
    hint: 'Each page that draws a shared 3v3 sends its buttons 30 times a second. Only the page that runs the game reads them; the others threw them away. On: the frame names that page, and a game server with the December update gives it to that page alone (an older server sends it to everyone, as before). Not used in 1v1, where the running page changes with the ball. Nothing a player sees changes.',
  },
  {
    id: 'net.orderedTakeover', label: 'Online: when the page running a shared game leaves, the others take over in seat order (1) / all at once, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Online play',
    source: 'lib/net/knobs.ts NET_ORDERED_TAKEOVER',
    hint: 'Before, every drawing page took the game over at the same moment and all but one stepped back a frame later. On: the first page in seat order takes over at once, each one further down a second later and only if nobody has, and a page that was taken over from and comes back draws the newer game instead of putting its stale one back. The one-second step is the battle royale\'s. Not seen on real devices.',
  },
  // ── owner-picks-1208 (owner card v29, 2026-12-08): a-sprint "Fix it (faster stride)" and e-ktx2 "Install it" ──
  {
    id: 'anim.sprintStrideMps', label: 'Sprint: the dribbling sprint strides as if one stride covered this speed (m/s; 0 = 4.57, as before)', def: 3.7, min: 0, max: 6, step: 0.01, unit: 'm/s', group: 'Anim · polish',
    source: 'lib/babylon/core/StrideMatch.ts SPRINT_STRIDE_MPS',
    hint: 'The captured dribbling sprint (drive, sprint dribble) plays at the body\'s speed divided by this. Lower = a faster stride at the same speed, so planted feet stop gliding at a full sprint. The player\'s movement speed is never changed. The dribble follows the stride, so the bounce at a sprint comes a little quicker. 0 or 4.57 = as before.',
  },
  {
    id: 'art.phoneKtx2', label: 'Phones: the player kit bodies keep full-size, compressed (KTX2) textures (1) / the halved textures, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Render · edges',
    source: 'lib/babylon/core/heroBody.ts PHONE_KTX2',
    hint: 'Phones only. Today a phone loads the kit body with its maps halved (skin 2048 → 1024, hair, eyes, shoes and clothes 1024 → 512) to save memory. On: it loads the same body with every map at full size in the KTX2 format, which stays compressed on the GPU (about a quarter of the memory per pixel), so twice the texture detail costs about what the halved maps did. A phone that cannot decode it plays the full body under the old phone cap. Desktop and TV unchanged. Ships 0: measured on the 1v1 phone row, real GPU texture memory 132 → 126 MB, but the phone rows count every map as uncompressed (132 → 161 against 156), so it waits for the owner (count compressed maps at their real rate, then 1). 0 = as before. Applies on the next load.',
  },
  // ── lane/hoops-powers (owner queue 2026-12-08 "beat the 3v3 streetball benchmark", item 2): forms with strengths and weaknesses, an
  // evolution per player (a signature power, ~24 s) charged by good plays, each with a counter; a house rule a game. Every switch 0 = the game
  // before. Numbers, runs and pictures: docs/FEEL-PANEL.md "hoops-powers". ──
  {
    id: 'hoops.evoOn', label: 'Evolutions: every player has a form and a signature power charged by good plays (1) / the game before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · evolutions',
    source: 'lib/babylon/hoops/evolutions.ts EVO_ON',
    hint: '1v1 and 3v3. Five forms (Marksman, Slasher, Anchor, Stopper, Conductor), each a trade on the builder ratings, each with its evolution (Apex Sight, Fast Twitch, Titan Shell, Mirror Skin, Hive Link) and a counter the other side can play. The meter fills from makes, threes, dunks, assists, blocks, steals and stops, never drains on a miss; full, L3 (V, or tap the EVO chip) evolves for the set time. Never in a staked, challenge, ladder or ranked run. Earned in play only. 0 = no forms, no meters.',
  },
  {
    id: 'hoops.evoSec', label: 'Evolutions: an evolution runs this long', def: 24, min: 10, max: 40, step: 1, unit: 's', group: 'Hoops · evolutions',
    source: 'lib/babylon/hoops/evolutions.ts EVO_SEC',
    hint: 'Counters peel seconds off it (a pass against Mirror Skin 5 s, a trap on Hive Link 6 s, a strip or block on anyone 6 s).',
  },
  {
    id: 'hoops.evoChargeK', label: 'Evolutions: how fast the meter fills (x the charge table)', def: 1, min: 0, max: 3, step: 0.05, unit: 'x', group: 'Hoops · evolutions',
    source: 'lib/babylon/hoops/evolutions.ts EVO_CHARGE_K',
    hint: 'Per play: a make 12, a three 18, a dunk 18, an assist 14, a block 22, a steal 20, a drawn charge 22, a stop 6 (the meter is 100); a team-mate gets 35 % of yours; a hot team charges up to 1.5 times as fast. 0 = the meters never fill.',
  },
  {
    id: 'hoops.evoAiOn', label: 'Evolutions: the AI evolves too, by its tier (1) / only people do (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · evolutions',
    source: 'lib/babylon/hoops/evolutions.ts EVO_AI_ON',
    hint: 'ROOKIE charges at 0.6, plays its evolution at half strength and fires it late; PRO charges at 0.85, strength 0.8, on the right end of the floor; ELITE full rate and strength and holds it for a close game.',
  },
  {
    id: 'hoops.evoFormK', label: 'Evolutions: how far a form leans the builder ratings (x the form table)', def: 1, min: 0, max: 2, step: 0.05, unit: 'x', group: 'Hoops · evolutions',
    source: 'lib/babylon/hoops/evolutions.ts EVO_FORM_K',
    hint: 'Each form adds to some ratings and takes the same total from others (a Marksman: shooting +16, handle +4, finishing -10, defense -10), inside the builder 40 to 90, through the rating bands. Casual runs only, like every rating; the AI plays its form as a release-error and contest trade. 0 = a form only picks your evolution.',
  },
  {
    id: 'hoops.evoPowerK', label: 'Evolutions: how strong an evolution is (x the power table)', def: 1, min: 0, max: 2, step: 0.05, unit: 'x', group: 'Hoops · evolutions',
    source: 'lib/babylon/hoops/evolutions.ts EVO_POWER_K',
    hint: 'At 1: Apex Sight green x1.35; Fast Twitch speed x1.08 and a finish takes 35 % less contest; Titan Shell block reach +0.25 m, +0.15 contest in the paint, own finishes 25 % less contest; Mirror Skin slide x1.1, poke x1.2, +0.15 contest on his man; Hive Link team-mates green x1.25 off his pass, passes 35 % harder to pick off. The AI tier scales it again.',
  },
  {
    id: 'hoops.evoRallyK', label: 'Evolutions: a team 6 or more points behind charges this much faster (the chip says RALLY)', def: 1, min: 1, max: 2, step: 0.05, unit: 'x', group: 'Hoops · evolutions',
    source: 'lib/babylon/hoops/evolutions.ts EVO_RALLY_K',
    hint: 'At 1 there is no rally: the meter fills the same whatever the score. Above 1 the side that is behind charges faster while it is 6 or more down, and the EVO chip says RALLY, so it is never a hidden rubber band. Measured on the headless 3v3 sim for the close-game swing (docs/FEEL-PANEL.md hoops-powers).',
  },
  {
    id: 'hoops.ruleCardsOn', label: 'Rule cards: a random house rule each game, shown before the tip (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · evolutions',
    source: 'lib/babylon/hoops/ruleCards.ts RULE_CARDS_ON',
    hint: 'Long Range (threes 4), Rim Quake (dunks 4), Ones and Twos (1 and 2, first to 15 in 3v3), Short Game (two-thirds the target), Evolution Surge (charge x2), Primordial Start (everyone starts full), Lockdown Night (stops charge x3), House Rules. Seeded, so every page of an online game shows the same card. The player can turn cards off on the READY screen. Never in a staked, challenge, ladder or ranked run.',
  },
  // ── lane/hoops-anim (owner queue 2026-12-08 item 3, "beat the 3v3 streetball benchmark": animation; owner card v32 p-layup2) ──
  {
    id: 'anim.layupGuideOn', label: 'Layups: the guide hand is keyed onto the ball from the gather to the release (1) / the clip keys as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/anim/authored/basketball.ts LAYUP_GUIDE_ON',
    hint: 'Read when the clips are built (a new game). Every layup-family finish (layup, floater, reverse, finger roll, close-in hook layup, up and under, scoop, spin, double clutch) puts the free hand on the side of the ball on every key up to the release, solved from where the ball hand puts the ball; after the release the clip keys stand. Owner card v32 p-layup2: the guide hand sat 26 to 64 cm off the ball.',
  },
  {
    id: 'hoops.movingNet', label: 'The net: still (0) / a moving cloth net on desktop and TV (1) / on phones too (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/hoops/courtPhysical.ts MOVING_NET',
    hint: 'The court net is a small cloth under the iron: the ball pushes it, a swish whips it and it swings back and settles. It moves the net mesh the court already draws (no new draw call); phones keep the make-only net unless set to 2.',
  },
  {
    id: 'anim.finishGuideM', label: 'Layups: how far the guide hand reaches to the side of the ball while the ball is held (m, 0 = as before)', def: 0.95, min: 0, max: 1.2, step: 0.05, unit: 'm', group: 'Anim · hoops',
    source: 'lib/babylon/anim/animPolish.ts FINISH_REACH_M',
    hint: 'While a body holds the ball and a layup-family finish plays, the free hand goes on the side of the ball (between the far side from the holding hand and its own shoulder) from up to this far, by the arm IK, moving at most 6 cm a frame. The captured layup gathers held it 52 to 86 cm off. 0 = the hand pass as before (it reaches only the 26 cm of the polish).',
  },
  {
    id: 'anim.popGuard', label: 'Bone pops: drawn as they come (0) / one frame jumps eased out after every layer (1)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/anim/hoopsAnimFix.ts POP_GUARD',
    hint: 'The last pass on every hoops body as drawn. A bone that jumps in one frame (a clip seam, a blend, the foot lock or hand switching, the head look) carries on where it was going and catches the pose on a smooth spring instead; a bone moving fast at its own pace is let go after a few frames. Drawn only: the game reads the pose as before. 0 = the drawn pose as before (the default). Measured on the rig: about half the pops gone (1v1: 244 to 100 a minute for the hero, 98 to 33 for the defender), but the drawn arm can sit up to 45 degrees off the game pose for a moment. Ships off for the owner to judge by eye.',
  },
  {
    id: 'anim.popGuardHz', label: 'Bone pops: how fast an eased jump catches up (per second)', def: 24, min: 6, max: 40, step: 1, unit: '/s', group: 'Anim · hoops',
    source: 'lib/babylon/anim/hoopsAnimFix.ts GUARD_HZ',
    hint: 'The rate of the spring that closes an eased jump. 24: a 45 degree jump is half closed in under a tenth of a second, drawn under the 600 degrees a second a pop needs. Higher is snappier and can pop again; lower lags.',
  },
  // ── lane/motion-bar (2026-12-24, owner: "Make sure the quality of movement is good and beats those standards as well") ──
  {
    id: 'anim.captureMovesOn', label: 'Moves from our own captures, whole body: none (0) / the passed ones (1) / the ones on trial too (2)', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/anim/captureClip.ts CAPTURE_MOVES_ON',
    hint: 'Read when the clips are built (a new game). On trial now: the dunk gather, the power slam and the landing crouch, from one take with every bone kept (the hips tip, the ribs turn against them, the shoulders, head, wrists and feet move). Same names, same lengths, same contact moment, so no timing of the game changes. Every mode that plays those clips gets them.',
  },
  {
    id: 'anim.cleanClipsOn', label: 'Clips cleaned in Blender: as before (0) / the cleaned ones (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/anim/cleanMotion.ts CLEAN_CLIPS_ON',
    hint: 'Read when a body spawns (a new game). Every clip that has a cleaned version plays it: feet on the floor instead of through it, no one frame jumps, elbows that do not fold through the arm, the spine and the shoulder blades sharing a turn. Same names, same lengths, same timing. Not in the Dunk Contest, the Dunk Duel, Karate Endless or the Physics Arena: they move as they did.',
  },
  // ── lane/motion-dunks (2026-12-25, owner on the rebuilt between-the-legs: "It looks awkward") ──
  {
    id: 'anim.wholeDunkOn', label: 'Contest between-the-legs: moves laid on the jump, as before (0) / one whole take, the world slowed in the air (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/core/DunkAssist.ts WHOLE_DUNK_ON',
    hint: 'Takes a new game. It brings its one take with it: the other captured moves stay behind anim.captureMovesOn. From the last stride to the end of the landing the body and its path are one take of ours at life speed; the player, ball, net and crowd slow together in the air. The slam window is as long in real seconds as before. Props, lobs and passes keep the jump they had.',
  },
  {
    id: 'anim.wholeScoopOn', label: 'Contest 360: the spin laid on the jump, as before (0) / the 360 scoop as one whole take (1)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/core/DunkAssist.ts WHOLE_SCOOP_ON',
    hint: 'Takes a new game, and needs the whole take of the between-the-legs on. Call the 360 off two feet with the ball in your hands: the ball swings down behind and up the far side as he turns, one hand over the top. Pressed in the last strides (right + B; the kick-up is B on its own) the first quarter of the turn is made on the floor too. The slam window and the score are as before. Lobs, props and the 720 keep the moves they had.',
  },
  {
    id: 'anim.spinBodyOn', label: 'The other 360s (one foot, late lob, 720, 360 windmill, the live games): one stiff body, as today (0) / the body and the pace of the owner in his 360 scoop (1)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/anim/authored/turnBody.ts SPIN_BODY_ON',
    hint: 'Takes a new game. His head goes round first and his shoulders and feet after, one knee folds before the other, the ball swings low past the hip and up the far side, and the turn is quick off the floor and slow at the ring. The clips are as long as before and the turn is home at the same moment: buttons, window, height and score do not change. The 360 windmill keeps its own arms. The plain two-foot 360 in the contest is Contest 360 above.',
  },
  {
    id: 'anim.wholeLobScoopOn', label: 'Contest 360 off a lob: called after the catch, as today (0) / called while the ball is up, met in the push, the 360 scoop (1)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/core/WholeDunk.ts WHOLE_LOB_SCOOP_ON',
    hint: 'Takes a new game, and needs the whole take of the between-the-legs on. Throw a self-lob on the run, then right + B before you jump: both hands meet the ball about a quarter of a second after the line, before the feet leave the floor, and he turns with it on one hand. Every other lob is caught where it was, at 0.62 s. The slam window is the same.',
  },
  {
    id: 'anim.wholeAutOn', label: 'Contest AUT 360, the 360 called with the stick up: not there, as today (0) / both hands on the ball, floor to ring (1)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Anim · hoops',
    source: 'lib/babylon/core/WholeDunk.ts WHOLE_AUT_ON',
    hint: 'Takes a new game, and needs the whole take of the between-the-legs on. Off two feet, push the stick up once he is in the air (as for the two-hand slam) and press right + B by the rise: one whole take of ours, both hands on the ball. Without the stick, with it still held up from the run, or later in the air, the 360 is the one it was. The slam window follows the trick, as for every dunk.',
  },
  // ── lane/hoops-sound (2026-12-08): the court music and the play-by-play booth ──
  {
    id: 'hoops.courtMusicOn', label: 'Court music in 1v1, 3v3, 3-Point and the bracket: on (1) / off, the crowd only as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/court/courtMood.ts COURT_MUSIC_ON',
    hint: 'An original groove made on the device from the FEL 808 kit, one per court. Calm in the warm-up, it builds in a close game and late in the clock, and plays a short sting on the result. It ducks under every voice and dips on a big play. Silent when music or sound is off, the MUSIC slider is 0, the soundtrack is switched off, or the visitor is under the age line. 0 = as before.',
  },
  {
    id: 'hoops.courtMusicDb', label: 'Court music: level under the voices (dB)', def: -17, min: -30, max: 0, step: 0.5, unit: 'dB', group: 'Hoops · sound',
    source: 'lib/babylon/audio/court/courtMood.ts COURT_MUSIC_DB',
    hint: 'The level of the court music on the music bus, before the MUSIC slider. Lower = a quieter bed. Set from the loudness probe: at -17 the groove sits about 12.5 LU under the MC (and ducks under every line).',
  },
  {
    id: 'hoops.courtMusicMomentDb', label: 'Court music: how far it dips on a big play (dB)', def: -9, min: -24, max: 0, step: 0.5, unit: 'dB', group: 'Hoops · sound',
    source: 'lib/babylon/audio/court/courtMood.ts COURT_MUSIC_MOMENT_DB',
    hint: 'A poster, an alley-oop or a big call: the music falls this far for about a second and comes back. 0 = no dip (the voice duck still applies).',
  },
  {
    id: 'hoops.pbpOn', label: 'Play-by-play booth: calls the score, the runs and the result (1) / the announcer only, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/pbp/PlayByPlay.ts PBP_ON',
    hint: 'A second voice in the booth for the score and the story: lead changes, ties, runs, droughts, Side by Side P1 and P2, the Last Form Standing rounds, powers and rule cards. Shown as a caption on the CC chip until its lines are recorded. 0 = as before.',
  },
  {
    id: 'hoops.pbpNoRepeatPoss', label: 'Play-by-play: a line is not used again inside this many possessions', def: 12, min: 0, max: 40, step: 1, unit: '', group: 'Hoops · sound',
    source: 'lib/babylon/audio/pbp/PlayByPlay.ts PBP_NO_REPEAT_POSS',
    hint: 'Higher = fewer repeats; when every line for a moment is still resting, the booth stays quiet rather than repeat itself. 0 = any line at any time.',
  },
  // ── lane/env-bake (owner pick 2026-12-07: "Baked light + shadow … plus reflections that match each place"): Venice, World 1, the Sanctuary ──
  {
    id: 'art.bakeAo', label: 'Baked light: soft shadow in corners, under props and between buildings (Venice, World 1, the Sanctuary) — off (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · bake',
    source: 'lib/babylon/scene/artBakePlan.ts ART_BAKE_AO',
    hint: 'A light map traced once, offline, from each world\'s real scenery (scripts/art/bake-light.mts): how much of the sky each spot sees. Floors darken softly in corners, between buildings and under benches, carts, towers and arches; walls darken toward their foot and across narrow gaps; the tops of things beside taller ones a little. One KTX2 map per world and tier (phones a coarser one), read by position: no draw, no mesh, one texture fetch a pixel. It stands down by itself when a world\'s scenery knob differs from the bake (a prop turned off would leave its shadow). 0 = the light as before (nothing loaded). Applies on the next load.',
  },
  {
    id: 'art.bakeReflect', label: 'Baked reflections: water, glass, varnish and metal reflect the place they are in (Venice, World 1, the Sanctuary) — off (0) / desktop and TV (1) / and phones (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Art · bake',
    source: 'lib/babylon/scene/artBakePlan.ts ART_BAKE_REFLECT',
    hint: 'A picture of each area taken once, offline, from chest height (the court lanes\' venue capture, done ahead of time) and prefiltered: the shiny materials reflect that place\'s own sky and buildings instead of the mood\'s plain gradient, the nearest area\'s as you move. Nothing is captured on the device. 0 = the gradient as before. Applies on the next load.',
  },
  {
    id: 'art.bakeSanctuary', label: 'Baked light and reflections in the Sanctuary too — off (0, as shipped) / desktop and TV (1) / and phones (2)', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Art · bake',
    source: 'lib/babylon/scene/artBakePlan.ts ART_BAKE_SANCTUARY',
    hint: 'The garden\'s own gate on the two bake knobs above. Ships 0: measured on the rig (docs/FEEL-PANEL.md env-bake, measured), the Sanctuary map darkened its open meadow 7 to 33 percent (the grass tufts are traced as props), darkened its hillsides and gave the sleeping beds under the shelter dark rims, so it waits for a re-bake. Venice and World 1 keep the bake. 0 = the garden as before (nothing loaded there). Applies on the next load.',
  },
  // ── lane/env-scale (queued environment lanes item 3, owner pick 2026-12-07): a real horizon, dense grass, ground decals, scenery LOD, occlusion ──
  {
    id: 'art.envHorizon', label: 'Horizon: far hills, ridges, a skyline and islands round the edge of Venice, World 1 and the Sanctuary — off (0) / desktop and TV (1, as shipped) / and phones (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Art · scale',
    source: 'lib/babylon/scene/envScaleKnobs.ts ENV_HORIZON',
    hint: 'One ring of far silhouettes round the camera, drawn like the sky (it never comes nearer): the coast hills, the city and an island for Venice, stone islands and far peaks over the cloud sea for World 1, blue ridges behind the hills for the Sanctuary. Coloured by vertex with the haze baked in, so no world ends in empty space. One draw, no texture. 0 = the edge as before (nothing built). Ships 1: clearly better on the frozen frames in Venice and World 1 (docs/FEEL-PANEL.md env-scale); phones stay as today. Applies on the next load.',
  },
  {
    id: 'art.envFoliage', label: 'Dense grass: thousands of grass tufts drawn in one go on open ground (Venice dunes and fence lines, World 1 tops, the Sanctuary lawn and hills) — off (0) / desktop and TV (1, as shipped) / and phones (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Art · scale',
    source: 'lib/babylon/scene/envScaleKnobs.ts ENV_FOLIAGE',
    hint: 'One grass tuft drawn as GPU instances: one draw for every tuft in the world. Placed only on open ground by each world\'s own rules (never a path, a court, a spawn, a gate, a rail or a monster\'s spot). The far tufts thin out by distance in the shader (gone past 60 m, phones 34 m) and the blades sway. No texture, no shadow cast. 0 = the ground as before (nothing built). Ships 1: clearly better on desktop in all three worlds; on a phone the fewer tufts read as stray weeds, so phones stay as today. Applies on the next load.',
  },
  {
    id: 'art.envDecals', label: 'Ground detail: cracks in the paving and concrete, fallen leaves, puddles (Venice, World 1, the Sanctuary) — off (0) / desktop and TV (1) / and phones (2)', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Art · scale',
    source: 'lib/babylon/scene/envScaleKnobs.ts ENV_DECALS',
    hint: 'Hairline cracks, leaves under trees and along edges, shallow puddles where water would stand. Shapes only: no letters, no graffiti, no brands. Never on a court. Two draws on desktop and TV (the marks, the glossy puddles); one on a phone (its puddles are dark wet patches in the marks\' draw). No texture. 0 = the ground as before (nothing built). Applies on the next load.',
  },
  {
    id: 'art.envLod', label: 'Scenery LOD: small still props are not drawn past the distance where they would cover a pixel or two — off (0) / desktop and TV (1) / and phones (2)', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Art · scale',
    source: 'lib/babylon/scene/envScaleKnobs.ts ENV_LOD',
    hint: 'The engine\'s own level of detail on the three worlds\' small still scenery (under 3 m across): past the distance where it would cover 1.5 pixels of the screen it is skipped. Never a body, an effect or a landmark. 0 = everything drawn at every distance, as before. Applies on the next load.',
  },
  {
    id: 'art.envOcclusion', label: 'Occlusion culling: big still scenery hidden behind other scenery is not drawn — off (0) / desktop and TV (1) / and phones (2)', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Art · scale',
    source: 'lib/babylon/scene/envScaleKnobs.ts ENV_OCCLUSION',
    hint: 'The GPU is asked, for each big still piece of scenery, whether any of it shows; a hidden one is skipped. Each question costs a small draw of its own, so it only pays where a lot hides behind a little: measured in the lane report. 0 = everything in view drawn, as before. Applies on the next load.',
  },
  // ── lane/env-weather (owner queue 2026-12-07, item 4: time of day and weather per world, wet ground, rain inside the phone rows, the places' sound beds) ──
  {
    id: 'env.weatherWorld1', label: 'World 1 (Stonerise) weather: clear, as before (0) / overcast (1) / rain (2) / storm (3) / changing on the clock (4)', def: 0, min: 0, max: 4, step: 1, unit: '', group: 'Env · weather',
    source: 'lib/envWeather/plan.ts ENV_WEATHER_WORLD1',
    hint: 'Clouds dim and soften the sun, grey the sky and cool the frame; rain adds the rain itself, haze, wet ground and its sound; a storm darkens further and rolls far, soft thunder (no flash, no bang). Changing runs a 12 minute cycle on the clock (5 min clear, 2 overcast, 3 rain, 2 clearing). Weighted by the camera like the Stonerise art: the hub keeps its own air. Look only: no path, trigger, fight or tuned number changes. 0 = World 1 as before (nothing built). Applies on the next load.',
  },
  {
    id: 'env.weatherVenice', label: 'Venice weather: clear, as before (0) / overcast (1) / rain (2) / storm (3) / changing on the clock (4)', def: 0, min: 0, max: 4, step: 1, unit: '', group: 'Env · weather',
    source: 'lib/envWeather/plan.ts ENV_WEATHER_VENICE',
    hint: 'The same weather in the Venice hub (not the city round it). The rain is drawn without particles (the phone row allows none). 0 = Venice as before. Applies on the next load.',
  },
  {
    id: 'env.weatherSanctuary', label: 'Sanctuary weather: clear, as before (0) / overcast (1) / rain (2) / storm (3) / changing on the clock (4)', def: 0, min: 0, max: 4, step: 1, unit: '', group: 'Env · weather',
    source: 'lib/envWeather/plan.ts ENV_WEATHER_SANCTUARY',
    hint: 'The same weather in the garden. Care, the partner and the residents are never touched. 0 = the garden as before. Applies on the next load.',
  },
  {
    id: 'env.timeOfDay', label: 'Time of day in Venice, World 1 and the Sanctuary: each world at its own hour, as before (0) / morning (1) / golden hour (2) / dusk (3)', def: 0, min: 0, max: 3, step: 1, unit: '', group: 'Env · weather',
    source: 'lib/envWeather/plan.ts ENV_TIME_OF_DAY',
    hint: 'A tint over each world\'s own light: the sun keeps its direction, so the baked light (the sky\'s occlusion) and the phone\'s cached shadows stay right, and the baked reflections dim with the sky instead of being swapped. Morning is a fresh cool light, golden hour warm and low, dusk a dim blue hour. 0 = each world at its own hour. Applies on the next load.',
  },
  {
    id: 'env.rainFx', label: 'Rain you can see when a world rains: none (0) / desktop and TV (1) / and phones (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Env · weather',
    source: 'lib/envWeather/plan.ts ENV_RAIN_FX',
    hint: 'A sheet of falling streaks round the camera, drawn by a shader: no particle and no texture, one draw on a phone (two on desktop and TV). Nothing is drawn while no world rains (every weather knob ships 0). Phones are left out (1) because the Venice hub phone row is full: with a storm the sheet made its sideways worst frame 68 draws against 67. 0 = no rain drawn even when it rains.',
  },
  {
    id: 'env.wetGround', label: 'Wet ground when a world rains: none (0) / desktop and TV, with puddles (1) / and phones, without puddles (2)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'Env · weather',
    source: 'lib/envWeather/plan.ts ENV_WET_GROUND',
    hint: 'The ground darkens and turns glossy as the rain soaks in, and dries slowly after (the court weather\'s look and timing). Desktop and TV also grow standing puddles in the low spots. No draw, no texture. Nothing changes while no world rains. 0 = dry ground even in the rain.',
  },
  {
    id: 'env.ambientBeds', label: 'Sound beds for each place: waves and gulls on the beach, a distant crowd by the boardwalk, wind on the heights, birdsong and a brook in the garden (1) / the world beds alone, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Env · weather',
    source: 'lib/envWeather/plan.ts ENV_AMBIENT_BEDS',
    hint: 'Made in code from noise and the game\'s own nature sounds (no recordings), mixed by where you stand and hushed by the rain. They play under each world\'s own bed through the sound effects level, only while that bed plays and the sound is not muted, and the living ones (birds, gulls, the crowd) thin with a drained world\'s life. 0 = as before.',
  },
  {
    id: 'env.storyStorm', label: 'The storm gathering at the Stormside Courts gate after Chapter 1 (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Env · weather',
    source: 'lib/envWeather/plan.ts ENV_STORY_STORM',
    hint: 'Chapter 1 ends with the guide saying a storm is gathering at the next gate. Once Chapter 1 is done (read from the save, never written), the sky darkens, it rains and far thunder rolls as you near the Stormside Courts gate in the hub, and clears as you walk away. No quest, gate or line changes. 0 = as before.',
  },
  // ── lane/env-restore (2026-12-14; the owner's pick "worlds come back to life"): each world's life level from the story's progress ──
  {
    id: 'world.lifeOn', label: 'Worlds: drained until the story brings them back to life (1) / every world as today (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'World · life',
    source: 'lib/worldLife/level.ts WORLD_LIFE_ON',
    hint: 'On: a world a chapter plays in is drained (less colour, cooler light and haze, fewer birds and people, a quieter bed, the lanterns low) while that chapter is in progress there, and each fight or boss you win brings a share back; the chapter done, it is exactly as today. Today only Chapter 1 and World 1 (Stonerise) exist. Read from the save, never written. A save with no story in progress is today. Ships 0: see the evidence strips first. 0 = every world exactly as today. Applies on the next load; ?world.life=0.3 previews a level on any world.',
  },
  {
    id: 'world.coreByStory', label: 'Worlds: Venice and the Sanctuary follow Chapter 1 too (1) / stay alive as the city spec says (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'World · life',
    source: 'lib/worldLife/level.ts WORLD_CORE_BY_STORY',
    hint: 'The city spec makes Venice and the Garden Gate core places that are never drained. 1 = they drain with World 1 while Chapter 1 is in progress, never below a third (the home ground half-greys at most). Needs Worlds: drained until the story brings them back to life on. 0 = they stay alive. Applies on the next load.',
  },
  {
    id: 'world.drainSaturation', label: 'Worlds: colour the drained end takes from the grade (saturation points of 100)', def: 42, min: 0, max: 100, step: 1, unit: '', group: 'World · life',
    source: 'lib/worldLife/level.ts WORLD_DRAIN_SATURATION',
    hint: 'How grey a drained world is. 0 = no colour taken; 100 = black and white. A world part way back takes part of it. Only while a world is drained: a living world is untouched.',
  },
  {
    id: 'world.drainCool', label: 'Worlds: how far a drained world light, haze and shadows lean cool and grey', def: 0.6, min: 0, max: 1, step: 0.05, unit: '', group: 'World · life',
    source: 'lib/worldLife/level.ts WORLD_DRAIN_COOL',
    hint: 'The warmth taken out of the sun, the sky light and the haze (toward a cool grey of the same brightness: nothing gets darker), and the grade leaning grey-blue. 0 = the light keeps its warmth; 1 = all of it gone. Only while a world is drained.',
  },
  {
    id: 'world.drainPeople', label: 'Worlds: share of people, creatures and wildlife a drained world keeps', def: 0.25, min: 0, max: 1, step: 0.05, unit: '', group: 'World · life',
    source: 'lib/worldLife/level.ts WORLD_DRAIN_PEOPLE',
    hint: 'The locals, watchers, birds, gulls, butterflies and motes a fully drained world keeps (some groups keep their own share). They come back as the world does. The far pickup games and cheers in Venice scale with it. 1 = all of them. Only ever hides what is there: a phone draws less, never more.',
  },
  {
    id: 'world.drainSound', label: 'Worlds: a drained world ambient bed (times its level today)', def: 0.55, min: 0, max: 1, step: 0.05, unit: 'x', group: 'World · life',
    source: 'lib/worldLife/level.ts WORLD_DRAIN_SOUND',
    hint: 'The wind, the ocean or the breeze under a drained world, against today. 1 = as loud as today. The player footsteps never change. A bed something else drives (a stadium crowd) is never touched.',
  },
  {
    id: 'world.lifeEaseSec', label: 'Worlds: seconds a change in a world life takes to show', def: 3, min: 0, max: 10, step: 0.5, unit: 's', group: 'World · life',
    source: 'lib/worldLife/level.ts WORLD_LIFE_EASE_SEC',
    hint: 'When you win a fight that brings a world back, its colour, light, people and sound return over this long. 0 = at once.',
  },  // ── lane/phone-skin2048 (2026-12-15; the finding of lane/phone-ktx2, owner card v32): the phone face from the skin library's 2048 map ──
  {
    id: 'art.phoneSkin2048', label: 'Phones: the player skin and face wear the 2048 skin map as a compressed KTX2 (1) / the 1024 JPEG, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Render · edges',
    source: 'lib/babylon/core/phoneSkinMap.ts PHONE_SKIN_2048',
    hint: 'Phones only. On a phone the face is drawn from the skin library map, today its 1024 JPEG. On: the 2048 map as a UASTC KTX2 (public/models/skins/<skin>-2048.ktx2, about 2.3 MB each), which stays compressed on the GPU, so twice the detail costs what the JPEG did (5.3 MB). The body wears the JPEG first and switches once the KTX2 is on the GPU; it keeps the JPEG if the file will not load or decode, or the GPU has no compressed format. Desktop and TV unchanged. Ships 1: measured sharper on the phone face (47.8 to 50.9 dB against desktop, upright), every swept phone row inside, about 2.4 MB more to download per mode. 0 = as before. Applies on the next load. Numbers in FEEL-PANEL phone-skin2048.',
  },
  // ── lane/finish-p6 (2026-12-15; phase 6 of docs/PLAN-FINISH-10PHASE.md: the Sanctuary care loop, its feel, look and sound). Each 0
  // restores the garden before this lane exactly; group "Sanctuary". Numbers: docs/FEEL-PANEL.md "finish-p6" ──
  {
    id: 'sanctuary.bodyTrimOn', label: 'Sanctuary: creatures drawn in fewer draws, the same pixels (1) / one draw per part (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/knobs.ts SANCTUARY_BODY_TRIM_ON',
    hint: 'Each creature parts that move together and share a colour are one mesh, and every eye and eye shine in the garden is drawn in two draws. Same shapes, colours and motion; the signs, hearts and ball go into the phone shadow map as movers, so showing one does not re-bake the whole garden. It is what keeps the garden inside its phone row. Applies on the next visit.',
  },
  {
    id: 'sanctuary.careAnswerOn', label: 'Sanctuary: a creature answers every care press at once (1) / the press only sets its act (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/careAnswer.ts SANCTUARY_CARE_ANSWER_ON',
    hint: 'On a press its head turns to you at once and its body follows, its reaction starts with a small hop of the body, and a press it cannot take (a cooldown, no fruit) still gets a look. Measured within 3 game frames for pet, feed, play and train. Applies on the next visit.',
  },
  {
    id: 'sanctuary.careTurnRate', label: 'Sanctuary: how fast a creature turns to you while it answers', def: 12, min: 6, max: 30, step: 1, unit: 'rad/s', group: 'Sanctuary',
    source: 'lib/sanctuary/careAnswer.ts CARE_TURN_RATE',
    hint: 'With the care answer on: the body turn toward you during care. 6 is the garden walking turn (half a second to face you from behind); the head is already looking at you.',
  },
  {
    id: 'sanctuary.careSoundOn', label: 'Sanctuary: each care press plays its sound (1) / silent (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/careSound.ts SANCTUARY_CARE_SOUND_ON',
    hint: 'A purr for a pet, a crunch for a fruit, a toss and a yip for play, a hup for a drill, a hmph for a refusal: made in code, on the SFX level, silent when muted. A hatchling sounds higher than a grown partner.',
  },
  {
    id: 'sanctuary.careSoundLevel', label: 'Sanctuary: the care sounds level', def: 1, min: 0, max: 2, step: 0.1, unit: 'x', group: 'Sanctuary',
    source: 'lib/sanctuary/careSound.ts CARE_SOUND_LEVEL',
    hint: 'Times each care sound level as made. 1 = as made; the SFX level and the mute still apply on top.',
  },
  {
    id: 'sanctuary.growthShowOn', label: 'Sanctuary: everything care changes shows on the partner (1) / stage size and line marks only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/growthLook.ts SANCTUARY_GROWTH_SHOW_ON',
    hint: 'Training toward the next stage grows it a little, its stats lean its build (mass, legs or a larger head), a full belly is rounder, a happy mood holds its head up and springs its step, each point of affinity wags its tail harder, and the bond warms its colour. Read from the save, never written.',
  },
  {
    id: 'sanctuary.trainOn', label: 'Sanctuary: a Train button for a drill by you (1) / no Train button (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/knobs.ts SANCTUARY_TRAIN_ON',
    hint: 'OFF until the owner says: a drill trains the partner like the other care (the climb wall training of the plan, agility), inside the same 7 training XP a day. It answers and sounds like every care press. Applies on the next visit.',
  },
  // ── lane/sanctuary-finish (2026-12-17; owner: "Let's finish everything that's specced"): docs/SANCTUARY-PLAN.md slice 5 (the Garden
  // run on screen) and slice 7's last two doors (the Coast's gate sign, the story's end card). Group "Sanctuary". 0 = as before. ──
  {
    id: 'sanctuary.exhibitionsOn', label: 'Sanctuary: the Garden run, a race on screen from your partner card (1) / no race (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/exhibition.ts SANCTUARY_EXHIBITIONS_ON',
    hint: 'Your own partner card offers a Garden run (a placeholder name): every creature in the garden runs a fixed course round the sand pit, the climb wall and the pond, and stats and the course alone decide it, never luck. A banner shows the count and who leads, then the finish order. A win adds a ribbon to the partner card and nothing else: no XP, no currency, no item. ON since 2026-12-17, measured inside the garden phone row upright and sideways. 0 = no race and nothing of it built. Applies on the next visit.',
  },
  {
    id: 'sanctuary.coastDoorOn', label: 'Sanctuary: a gate sign by the Coast Landing opens it (1) / no sign (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/door.ts SANCTUARY_COAST_DOOR_ON',
    hint: 'Needs sanctuary.doorsOn. On the sand beside the Landing a ring and a sign say The Sanctuary; standing in the ring shows a card with Visit the Sanctuary, and the garden corner link then goes back to the Coast. Two draws on the Coast. 0 = no sign and no card, as before.',
  },
  {
    id: 'sanctuary.storyDoorOn', label: 'Sanctuary: Visit the Sanctuary on the chapter end card (1) / not there (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sanctuary',
    source: 'lib/sanctuary/door.ts SANCTUARY_STORY_DOOR_ON',
    hint: 'Needs sanctuary.doorsOn. The card a finished chapter brings up gets a Visit the Sanctuary button under Keep exploring and the way out; the garden corner link then goes back to the story. 0 = no button, as before.',
  },
  // ── lane/finish-p9 (finish pass phase 9, docs/NEXUS-STUDIO.md §16): the Studio plays a mode in place, and thumb-sized handles.
  // The feel panel is mounted under /play only, so on /studio these read their shipped value; `/studio?live=1` turns both on
  // for one page (the owner's phone check). Flipping a constant to 1 ships it. ──
  {
    id: 'studio.playHere', label: 'Studio: Play here, the mode runs over the 3D view and takes edits live (1) / Play-test only (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Studio · play',
    source: 'lib/nexus-studio/playHere.ts STUDIO_PLAY_HERE',
    hint: 'A Play here button on the 3D view runs the real mode from the open venue, in memory. Lamps, props, marks, crowd, weather and scripts reach the round on its next frame; the mood, the sky and ground, the court or the player look restart the round and say so. Nothing is posted or recorded. 0 = today: Play-test opens the game.',
  },
  {
    id: 'studio.touchGizmo', label: 'Studio: thumb-sized move, turn and size handles on a touch screen (1) / mouse size (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Studio · play',
    source: 'lib/nexus-studio/playHere.ts STUDIO_TOUCH_GIZMO',
    hint: 'On a touch screen the gizmo is drawn twice as big and each handle gets a thumb pad: the centre drags a thing along the floor, one past the up arrow lifts it, and the turn ring and size handle are wider. The x and z arrows step aside (the phone bar nudges along one axis). Mouse screens unchanged. 0 = today.',
  },  // ── lane/city-c6 (phase 6 of docs/WORLD-LOCATIONS-SPEC.md §6: wheels and edges). 0 = today's city exactly. ──
  {
    id: 'city.edges', label: 'Lanternside: wheels and edges - the Harbor Circuit, Pit Row Garage, the Freight Yard, the Airfield, the Cable Car and the start grids', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · edges',
    source: 'lib/adventure/city/cityUi.ts CITY_EDGES',
    hint: 'Five places get lit doors with a gold ring and a card that opens their modes directly: the Harbor Circuit, Pit Row Garage and the Freight Yard in Harborline, the Airfield in Skyfield and the Cable Car in Highpine. Every racing route in the city gets a start grid (a chequered line, the slots, a gantry with its lights) whose card opens that circuit, track or venue straight away. A place that waits on Chapter 3 is drawn dark under the life switch and still opens. The doors take their dark arches boxes (the far city mesh does not grow); the rest is one small near-only mesh, one ring at a time. 0 = their dark arches and no grid.',
  },
  {
    id: 'city.edgesRooms', label: 'Lanternside: rooms behind Pit Row Garage and the Cable Car, built from the shared interior kit', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · edges',
    source: 'lib/adventure/city/cityUi.ts CITY_EDGES_ROOMS',
    hint: 'With the edges on, Pit Row Garage (your kart on its lift, the tyre racks, the parts counter) and the Cable Car (a cabin with benches and windows) get Go inside on their card: a short fade, a room from the shared kit (one mesh, no texture) with the place card at its desk and a ring to step back out. The city is not drawn while you are inside. 0 = the door and its card only.',
  },
  {
    id: 'city.edgesHighpine', label: 'Lanternside: wheels and edges in Highpine too - the Cable Car and the Mountain Road grid', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · edges',
    source: 'lib/adventure/city/cityUi.ts CITY_EDGES_HIGHPINE',
    hint: 'With the edges on, Highpine gets its two as well: the Cable Car door (Gate Crasher and Stomp, a cabin room with the rooms switch) and the Mountain Road start grid. Venice is still drawn from Highpine; with the Venice cull (city.veniceCull) that frame is inside the city phone row, measured with every switch on (city-flip). 0 = the Cable Car stays a dark arch and Highpine has no grid.',
  },
  // ── lane/city-c7 (phase 7 of docs/WORLD-LOCATIONS-SPEC.md: drained → restored, and Stormside). Two switches in their own group
  // "City · restore"; 0 = the city before. city.restore draws nothing by itself: it needs world.lifeOn (shipped 0), or `?city.life=`
  // for one load; it ships 1 (measured inside the city row drained and restored; with world.lifeOn 0 the city is today's).
  // city.stormside ships 0 (inside the row too, but it changes today's city with world.lifeOn 0: the owner's call). Constants in
  // cityRestoreLinks.ts. ──
  {
    id: 'city.restore', label: 'Lanternside: each story place drained until its chapter or your play relights it, and the fountain runs as light after Chapter 1', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · restore',
    source: 'lib/adventure/city/cityRestoreLinks.ts CITY_RESTORE',
    hint: 'With the life switch on, a story place whose chapter is not done is drawn drained: a grey grade round that place only (core places such as the square, home and every real-service door lift it), its lamps dimmed, its sound quieter. Its door still opens its game, and finishing a game entered from that door relights the place on this device. The square fountain is dry until Chapter 1 is done, then runs as light (one small glowing mesh near the square). ?city.life=0 previews every story place drained for one load. 0 = the C2 and C4a rule only.',
  },
  {
    id: 'city.stormside', label: 'Lanternside: Stormside six places - the First Court, the School Yard, the Corner Store and its room, the Stoop, the Block Court, the Fence', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · restore',
    source: 'lib/adventure/city/cityRestoreLinks.ts CITY_STORMSIDE',
    hint: 'Round the Stormside stop: two courts and a school yard on cleared lots, a corner store and a stoop on the street faces, and the gap in the Block Court fence, each with a gold ring and a card that opens its game or page directly (the Corner Store also has Go inside). Drawn near only, one small mesh, never in the far city mesh. Drained until Chapter 2 under the life switch with city.restore; a drained place draws fewer pieces than a restored one. 0 = their dark arches.',
  },
  // ── lane/city-c8 (phase 8 of docs/WORLD-LOCATIONS-SPEC.md §6, "Life I: people", WITHOUT the channel on the city screens: owner
  // pick 2026-12-16 "game-life"). Group "City · life". 0 = today's city exactly; city.lifeNpcs ships 1 (measured inside the city phone row at every spot it draws). ──
  {
    id: 'city.lifeNpcs', label: 'Lanternside: people with day routines, court posters and trophies, the Legends Wall, Walk of Fame, Voice Booth Wall, Radio Tower and Made-Game Portals', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life',
    source: 'lib/adventure/city/cityUi.ts CITY_LIFE_NPCS',
    hint: 'People from the shipped crowd stand and sit at the Commons Courts bleacher and sideline, the Blossom Park bench and court, and round the fountain, by the time of day (morning, midday, evening, night; ?daypart= previews one); on a desktop a pickup shooter and rebounder play on the Commons Courts and the bleacher cheers a make. The court door cards say who is here, show this week Signature poster and your trophy case. The five phase 8 places stand on their dark arches slots and the street out of Venice: each frame shows only a published card of an adult player and opens its card page; the voice walls show only signed voice cards; the portals only approved made games (none yet, so they stand dark). The Radio Tower is drawn drained until Chapter 2 under the life switch and still opens. No new art, no far mesh growth, one ring at a time. 0 = their dark arches, nobody added.',
  },
  {
    id: 'city.lifePhonePeople', label: 'Lanternside: a phone draws the city people too, a few a stand near you (1) / places and walls only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life',
    source: 'lib/adventure/city/cityUi.ts CITY_LIFE_PHONE_PEOPLE',
    hint: 'Needs the city life switch. A phone draws at most three people a stand and six in all (the nearest whole stands, as one crowd), one body, only within 60 m, and never the pickup run. 0 = a phone gets the places, posters and walls but no people. Desktop and TV always draw them.',
  },
  // ── lane/city-c9 (phase 9 of docs/WORLD-LOCATIONS-SPEC.md §6, "Life II: time, routines, weather, vehicles"). Group "City · life II".
  // Every switch 0 = today's city exactly; city.vehicles and city.lifeSpots ship 1 (measured inside the city phone row both ways up). ──
  {
    id: 'city.lifeTime', label: 'Lanternside: the city clock lights the day (morning, midday, evening, night) and the regulars keep daily routines', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/city/cityTime.ts CITY_LIFE_TIME',
    hint: 'Your own clock drives the light and the sky through the weather tint (the sun never moves, the bake stays valid): morning, today at midday, golden hour, dusk, night. ?daypart= or ?hour= previews one. The regulars stand at more places by the day part (drill court mornings, the hall at lunch, the bandshell at night) with the same phone caps. Nothing is timed against you.',
  },
  {
    id: 'city.weather', label: 'Lanternside: the city weather (0 clear, 1 overcast, 2 rain, 3 storm, 4 changing)', def: 4, min: 0, max: 4, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/city/cityTime.ts CITY_WEATHER',
    hint: 'The weather mount reused for the whole city (the sky, the light, the wet ground; the rain sheet follows the rain effects switch, desktop and TV). ?weather= previews one for a load. The drained Block Court rains on its own while Stormside is built.',
  },
  {
    id: 'city.vehicles', label: 'Lanternside: bike racks at the stops, the bike (about twice the run) and the board', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/city/cityTime.ts CITY_VEHICLES',
    hint: 'Take a bike at any stop rack: about twice the run on the streets and the seam street, a jog off them. The board rolls at the skate pace anywhere outside, slopes and ramps too. Among people and on the square the ride goes at a walk; inside a room and in Venice you step off. No kart, no car (the taxi stays fast travel).',
  },
  // ── lane/travel (docs/TRAVEL-PLAN.md): one motion between the ways of moving. travel.flow and travel.plane on since 2026-12-28 (the owner saw the film); travel.whistle waits. ──
  {
    id: 'travel.flow', label: 'Open world: run, board, ramp, jump, fly and land running in one motion (1) / as today (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/travel/travelTune.ts TRAVEL_FLOW',
    hint: 'The city and the coast. Press jump again in the air to fly, alone and at no cost; jump held climbs, L1 (Q) lets down, dash held cruises. In the city one button (D-pad down, 2, the touch deck X) brings out your board at the speed you have, puts it away, or readies it for a landing; kickers stand in the road near the bike racks. Speed is carried through every change. The story and the royale keep their own rules. 0 = today. Applies on the next load.',
  },
  {
    id: 'travel.plane', label: 'Lanternside: a plane on the Skyfield strip you can fly and land (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/travel/travelTune.ts TRAVEL_PLANE',
    hint: 'Needs the one motion switch above. Walk up and press the travel button, roll down the strip, hold jump to lift and climb, L1 lets down, dash is power. It lands where the ground is flat, clear and 36 m long, never on the sea or the hills. Step out while it rolls and you run on; in the air you fly on. It slides off buildings. 0 = no plane. Applies on the next load.',
  },
  {
    id: 'travel.coastStrip', label: 'The Coast: a landing strip with the plane on it (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/travel/travelTune.ts TRAVEL_COAST_STRIP',
    hint: 'Needs the plane switch above. A painted runway on the high grass east of the town, the plane at its south end. With One world on, you fly the plane from Skyfield to the Coast and back: over the edge the cloud hangs from about 16 m up, so you see the strip under it, and there is one plane, on the strip of the place you are in. It never flies to the Sanctuary. 0 = no strip, and the plane stays in the city. Applies on the next load.',
  },
  {
    id: 'travel.friendsAir', label: 'Lanternside: your party is seen flying, in the plane and on a partner (1) / running below (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/city/cityPresenceAir.ts TRAVEL_FRIENDS_AIR',
    hint: 'Needs your party in the city (city.presence) and the one motion switch, and a party server with this build: an older one drops the height, and friends run below as before. Party only, never strangers; a height is passed on and never kept. A flyer lies along the flight, a plane and a partner are small toys in one more draw. Applies on the next load.',
  },
  {
    id: 'travel.moves', label: 'Travel: the body shows the take-off, the landing flare, the whistle and the hop onto the board (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/travel/travelTune.ts TRAVEL_MOVES',
    hint: 'Needs the one motion switch. The city and the coast. Into the air: gathered, then long, the arms pressed down. Low and coming down: the chest up, the legs reaching for the floor. The whistle: a hand to the lips. The board rolls over once from your hip to under your feet as you hop. Looks only: nothing about how you move changes. Best seen with the flying poses on. 0 = none. Applies on the next load.',
  },
  {
    id: 'travel.finds', label: 'Lanternside: sky rings, roof lanterns and ramp rings to find (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/travel/travelTune.ts TRAVEL_FINDS',
    hint: 'Needs the one motion switch. Five lines of five gold rings to fly through, a lantern on a roof in every district, and a teal ring over the landing of every kicker (a jump, not a flight, takes it). Each counts once, on this device only; nothing is paid and no save is touched. The counts and the places with something left are on the city map. 0 = none. Applies on the next load.',
  },
  {
    id: 'travel.poses', label: 'Flying: the body has its own hover, cruise and bank (1) / the one falling pose (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/travel/travelTune.ts TRAVEL_POSES',
    hint: 'The city and the coast. Hanging in the air: tall, one knee up, the arms low and open. At speed: an arrow, chin up, arms swept back. In a turn the inside arm reaches into it. Looks only: nothing about how you fly changes. 0 = the falling pose for all of it. Applies on the next load.',
  },
  {
    id: 'world.one', label: 'One world: city, Coast, homes, travel and magic act as one, no loading between them (1) / each on its own switch (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'World · one',
    source: 'lib/adventure/world/oneWorld.ts WORLD_ONE',
    hint: 'On, these count as on: world.seams, homes.on, homes.city, homes.doors, homes.coast, world.showMoves, world.changeSoft (computers), world.changeReact, world.changeStory, travel.coastStrip. And the Coast you fly to has its magic, your home there and a sparring ring; its spells are lent and handed back; one memory budget holds over every place. Not included: world.restore, world.changeShared, travel.whistle, travel.poses. Read when the place loads.',
  },
  {
    id: 'world.seams', label: 'One world: fly from the city to the Coast and back with no loading (1) / a page each (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/world/seam.ts WORLD_SEAMS',
    hint: 'Fly out over the western sea or the northern side of the city: the next place is built while you fly, the haze closes for a moment, and you come out over the Coast at the same height, pace and heading. The same the other way. Needs travel.flow. 0 = the boat and a loading line, as before. Applies on the next load.',
  },
  {
    id: 'travel.whistle', label: 'Lanternside: whistle in the air and your partner flies with you or carries you (1) / no partner (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/travel/travelTune.ts TRAVEL_WHISTLE',
    hint: 'Needs the one motion switch above. Off the ground the travel button whistles: your creature partner (a loaned one if you have none) flies in from behind and takes your pace. Again and it is under you, in the air and on the ground; again and you are off. It leaves when you walk about. Nothing is written to your save, and nothing is drawn until you whistle. 0 = the button readies the board for a landing instead. Applies on the next load.',
  },
  {
    id: 'city.lifeSpots', label: 'Lanternside: the Photo Booth and the Mailbox (and the Laundromat with Stormside)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · life II',
    source: 'lib/adventure/city/cityTime.ts CITY_LIFE_SPOTS',
    hint: 'The Photo Booth beside Evolution Hall opens your card and your week share card (it never posts for you). The Mailbox at Your Place shows your squads and your party, read-only. The Laundromat in Stormside opens the Closet; its TV stays dark. Near only: nothing joins the far mesh.',
  },  // ── lane/city-c10 (phase 10 of docs/WORLD-LOCATIONS-SPEC.md §6, "Together"). Group "City · together". Ships 0: the owner's netd
  // redeploy and two-phone test come first. 0 = nothing of it is constructed, sent or drawn. ──────────────────────────────────────
  {
    id: 'city.presence', label: 'Lanternside: your party in the city (see each other, run the bench together, watch a friend, made-game rooms)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'City · together',
    source: 'lib/adventure/city/cityPresence.ts CITY_PRESENCE',
    hint: 'Party only, never strangers, never recorded. Friends in /play/city are simple figures in their look colours (a teen shows the default look) with a name chip; a phone draws three at most, each taking one of the six people. The host at a court starts the run with the friends at the bench; a friend playing a party game shows playing now with Watch. Needs a party server with city1 (an older one: the solo city, quietly).',
  },
  // ── lane/homes-cities (docs/HOMES-CITIES-PLAN.md; owner 2026-12-28 "Let's get the cities and homes built too"). Group "City · homes".
  // Every switch ships 0 = the city exactly as before: the owner decides them all in one review (2026-12-29). ──
  {
    id: 'homes.on', label: 'Your home: a plot in Stormside with your house, its inside and what its things do (1) / the placeholder blocks (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_ON',
    hint: 'Opposite the Garden Gate in Stormside. Saved on this device only. The trophy wall shows real chapters, mastery tiers and garden ribbons. Reload the city after changing it. 0 = nothing of it is loaded.',
  },
  {
    id: 'homes.build', label: 'Your home: the build tool, Change your home (1) / the finished home only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_BUILD',
    hint: 'Needs the home switch. Furniture, walls, windows, colours, a bigger or smaller house and five templates, by one thumb, a pad or a keyboard. Everything is free and every change can be undone.',
  },
  {
    id: 'homes.city', label: 'The city: a street of eleven buildings you can go into, in Stormside (1) / the placeholder blocks (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_CITY',
    hint: 'A corner store, a barber, a cafe, a gym, a community center, apartments, a tailor, a library, a coaches\' office, a workshop and a card shop, made from the same templates as your home, each with a keeper and regulars who come at their own hours. Waits at 0: a phone\'s frame costs 13.7 % more on that street with it. Reload the city after changing it.',
  },
  {
    id: 'homes.doors', label: 'The city: walk straight into the older rooms, inside their own buildings (1) / a card, a fade and a room elsewhere (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_DOORS',
    hint: 'The music and dance studios, the theatre, the cinema, the record shop, the maker loft, The Chair, Cedar Dojo, Evolution Hall, the Print Studio, the Teacher Wing, the Classroom and the Help Desk: the doors open as you come and close behind you. The other rooms stay as they were. Reload the city after changing it.',
  },
  {
    id: 'homes.nexus', label: 'Nexus Studio: the Buildings shelf, city templates and your own home (1) / the shelf as today (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_NEXUS',
    hint: 'Place, turn, scale and colour whole buildings in a venue. Reload the Studio after changing it. A project that already holds buildings opens and plays the same either way.',
  },
  {
    id: 'homes.upstairs', label: 'Your home: a second floor with stairs, and building on it (1) / one floor (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_UPSTAIRS',
    hint: 'Waits for the owner with the other homes switches. Needs homes.on and homes.build.',
  },
  {
    id: 'homes.unlocks', label: 'Your home: the second floor and the coast plot are earned by chapters or training weeks (1) / open (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_UNLOCKS',
    hint: 'Never coins. Second floor: chapter 1 or 2 training weeks. Coast plot: chapter 2 or 4 weeks (lib/homes/unlocks.ts NEEDS).',
  },
  {
    id: 'homes.visits', label: 'Your home: open your door to your party, and visit theirs (1) / nobody visits (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_VISITS',
    hint: 'Party members only, by invitation; they look and use, never change. Needs the party server put out again with p_home (server/netd), and city.presence to see each other.',
  },
  {
    id: 'homes.coast', label: 'Your second home: a plot on the Coast, facing the sea (1) / the beach as it was (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_COAST',
    hint: 'Needs homes.on (and homes.build to change it). With homes.unlocks 1 it is earned: chapter 2, or 4 training weeks.',
  },
  {
    id: 'homes.night', label: 'Homes and the street: windows glow in the evening and at night (1) / as by day (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_NIGHT',
    hint: 'By the clock the city\'s people keep (?daypart=night shows it). Needs homes.on or homes.city.',
  },
  {
    id: 'homes.doorsFolk', label: 'The city: somebody at the desk of the older rooms you walk into (1) / an empty desk (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_DOORS_FOLK',
    hint: 'Needs homes.doors. One person a room, by day; they count toward a phone\'s six.',
  },
  {
    id: 'homes.cornerDoor', label: 'The city: walk straight into the Corner Store too (1) / its card, a fade and a room elsewhere (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_CORNER_DOOR',
    hint: 'Needs homes.doors. The only old room whose door looks south.',
  },
  {
    id: 'homes.account', label: 'Your home: also kept on the account (1) / on this device only (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'City · homes',
    source: 'lib/homes/knobs.ts HOMES_ACCOUNT',
    hint: 'Waits for the owner: the question is in docs/HOMES-CITIES-PLAN.md section 5. Nothing is sent anywhere while this is 0.',
  },
  // ── lane/open-fire: every spell can be learned in normal play. Group "Story · trainer".
  {
    id: 'story.trainer', label: 'Story: a trainer in the hub teaches the spells no chapter does, one at a time (1) / nobody does (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · trainer',
    source: 'lib/babylon/adventure/story/trainer.ts STORY_TRAINER',
    hint: 'At 1 a trainer stands on the hub plaza. Walk up and press the PARTNER button: one press, one spell; more lessons open with each chapter you finish. With nothing new to teach, the press puts another spell you know in the picked slot. Your bond teaches the two partner spells at tiers 1 and 2. The trainer has no name and no lines: those are the owner to give. 0 = only the two spells the chapters teach. Read when the story loads.',
  },
  // ── lane/open-fire (owner 2026-12-28, fire everything in the open world; on, 2026-12-29). 0 = the older rule exactly: no fights in Venice,
  // the city or on the coast. Group "City · moves".
  {
    id: 'world.showMoves', label: 'Venice, Lanternside and the coast: your strikes, guard and spells play for show (1) / no fights there (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · moves',
    source: 'lib/babylon/adventure/host/showMovesOn.ts WORLD_SHOW_MOVES',
    hint: 'At 1 the strikes, the guard and the spells you know play there with their look and their sound. A punching bag and two torso trainers stand near where you arrive and take real hits, with a bench, a frame and two onlookers beside them. Nobody there is a fighter, so no person is hit or frightened, and nothing is earned. On touch the strikes get buttons. At a walk-up card the buttons belong to the card. Read when the place loads.',
  },
  {
    id: 'world.changeSoft', label: 'Venice and Lanternside: your spells leave soft marks that mend (1 = computers, 2 = phones too) / nothing (0)', def: 2, min: 0, max: 2, step: 1, unit: '', group: 'City · moves',
    source: 'lib/adventure/change/soft/softChangeOn.ts WORLD_CHANGE_SOFT',
    hint: 'Needs world.showMoves and fx.magicOne. On, a spell with no target meets the street ahead and leaves flowers, frost, a puddle or chalk for seconds, only on open level street: never on a building, a bench or a room\'s floor. Nothing is dug, raised, burnt or broken. 2 waits for a phone row with room: a mark keeps one of the effects\' two draws awake. Read when the place loads.',
  },
  // ── lane/perf-grade (owner 2026-12-17: the Performance Grade, every mode, 1v1 included). Group "Performance grade". perf.grade is the
  // whole grade; each mode has its own switch, 1 only where a played rig run proved it (docs/FEEL-PANEL.md "perf-grade"). 0 = no card,
  // no chip, nothing stored. The grade pays nothing either way. ─────────────────────────────────────────────────────────────────────
  {
    id: 'perf.grade', label: 'Performance grade: on (each mode also needs its own switch)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE',
    hint: 'One A+ to F grade at the end of a match with the two or three parts that counted and one next time tip, plus a small live GRADE chip where the mode has a HUD. Kept on this device only; pays nothing. 0 = off in every mode.',
  },
  {
    id: 'perf.gradeHoops1v1', label: 'Performance grade in Hoops 1v1', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_HOOPS1V1',
    hint: 'Shows the grade card at the end of Hoops 1v1 (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeHoops3v3', label: 'Performance grade in Hoops 3v3', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_HOOPS3V3',
    hint: 'Shows the grade card at the end of Hoops 3v3 (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeThreePoint', label: 'Performance grade in Three-point contest', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_THREE_POINT',
    hint: 'Shows the grade card at the end of Three-point contest (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeDunkContest', label: 'Performance grade in Dunk contest', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_DUNK_CONTEST',
    hint: 'Shows the grade card at the end of Dunk contest (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeDunkduel', label: 'Performance grade in Dunk duel', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_DUNKDUEL',
    hint: 'Shows the grade card at the end of Dunk duel (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeTennis', label: 'Performance grade in Tennis', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_TENNIS',
    hint: 'Shows the grade card at the end of Tennis (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeVolleyball', label: 'Performance grade in Volleyball', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_VOLLEYBALL',
    hint: 'Shows the grade card at the end of Volleyball (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeTiebreak', label: 'Performance grade in Tiebreak', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_TIEBREAK',
    hint: 'Shows the grade card at the end of Tiebreak (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeGolf', label: 'Performance grade in Golf', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_GOLF',
    hint: 'Shows the grade card at the end of Golf (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeDerby', label: 'Performance grade in Home run derby', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_DERBY',
    hint: 'Shows the grade card at the end of Home run derby (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeBaseball', label: 'Performance grade in Baseball', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_BASEBALL',
    hint: 'Shows the grade card at the end of Baseball (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeSoccer', label: 'Performance grade in Soccer', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_SOCCER',
    hint: 'Shows the grade card at the end of Soccer (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeFootball', label: 'Performance grade in Football', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_FOOTBALL',
    hint: 'Shows the grade card at the end of Football (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeSprint', label: 'Performance grade in Sprint', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_SPRINT',
    hint: 'Shows the grade card at the end of Sprint (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeFreerun', label: 'Performance grade in Free run', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_FREERUN',
    hint: 'Shows the grade card at the end of Free run (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeBigAir', label: 'Performance grade in Big air', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_BIG_AIR',
    hint: 'Shows the grade card at the end of Big air (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeSkateboarding', label: 'Performance grade in Skateboarding', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_SKATEBOARDING',
    hint: 'Shows the grade card at the end of Skateboarding (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeSnowboarding', label: 'Performance grade in Snowboarding', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_SNOWBOARDING',
    hint: 'Shows the grade card at the end of Snowboarding (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeSurfing', label: 'Performance grade in Surfing', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_SURFING',
    hint: 'Shows the grade card at the end of Surfing (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeVelocityKart', label: 'Performance grade in Velocity Kart', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_VELOCITY_KART',
    hint: 'Shows the grade card at the end of Velocity Kart (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeAeroAces', label: 'Performance grade in Aero Aces', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_AERO_ACES',
    hint: 'Shows the grade card at the end of Aero Aces (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeKarateVersus', label: 'Performance grade in Karate versus', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_KARATE_VERSUS',
    hint: 'Shows the grade card at the end of Karate versus (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeMixedcombat', label: 'Performance grade in Mixed combat', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_MIXEDCOMBAT',
    hint: 'Shows the grade card at the end of Mixed combat (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeShowdown', label: 'Performance grade in Showdown', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_SHOWDOWN',
    hint: 'Shows the grade card at the end of Showdown (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeDuel', label: 'Performance grade in Duel', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_DUEL',
    hint: 'Shows the grade card at the end of Duel (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeKarateEndless', label: 'Performance grade in Karate endless', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_KARATE_ENDLESS',
    hint: 'Shows the grade card at the end of Karate endless (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeCarnival', label: 'Performance grade in Carnival', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_CARNIVAL',
    hint: 'Shows the grade card at the end of Carnival (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeWhoSceneIt', label: 'Performance grade in Who Scene It', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_WHO_SCENE_IT',
    hint: 'Shows the grade card at the end of Who Scene It (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeBrainBrawl', label: 'Performance grade in Brain Brawl', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_BRAIN_BRAWL',
    hint: 'Shows the grade card at the end of Brain Brawl (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeDance', label: 'Performance grade in Dance', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_DANCE',
    hint: 'Shows the grade card at the end of Dance (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  {
    id: 'perf.gradeMusic', label: 'Performance grade in Music', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Performance grade',
    source: 'lib/performance-grade/switches.ts PERF_GRADE_MUSIC',
    hint: 'Shows the grade card at the end of Music (and the live chip if it has one). Recipe: lib/performance-grade/specs.ts.',
  },
  // ── lane/city-finish (2026-12-17; FEEL-PANEL.md "city-finish"). Group "City · shell". Measured: the same picture, pixel for pixel. ──
  {
    id: 'city.farTrim', label: 'Lanternside: the far city leaves out the box faces hidden inside another box (1) / draws every face (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · shell',
    source: 'lib/adventure/city/cityFarTrim.ts CITY_FAR_TRIM',
    hint: 'The far city is one mesh of boxes. Where a door frame, an arch or a hoop arm is set against a wall, some of its faces lie inside the wall: no camera sees them, but each costs two triangles. With 1 they are left out (about 400 triangles with every switch on, no pixel changes), which made room under the far mesh cap for the Nexus with the arts on. 0 = every box draws all five faces.',
  },
  {
    id: 'city.houseRooms', label: 'Lanternside: rooms behind Evolution Hall and its wings and the Nexus Classroom and Help Desk', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · cards and Nexus',
    source: 'lib/adventure/city/cityHouseRooms.ts CITY_HOUSE_ROOMS',
    hint: 'Go inside the hall, the Frame Walls, the Print Studio, the Teacher Wing, the Classroom and the Help Desk: a room from the shared interior kit, the same card at its desk, every page one tap. The Help Desk drop-in queue and the rooms that need publishing stay opening soon. 0 = the door and its card only.',
  },
  // ── lane/lang-pass (owner 2026-12-17, the language pass, B5). Group "Hoops · screen". Ships 1: words only, nothing drawn changes. ──
  {
    id: 'hud.actionWords', label: 'Control hint: the keys and the pad in hand named (1) / one console family for all (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · screen',
    source: 'lib/babylon/ui/hudHints.ts ACTION_WORDS',
    hint: 'On: on the keyboard the hoops hints name the keys (L SHOOT, Q BOXES OUT, HOLD SPACE TO RUN); with a pad they name that pad (X on one pad family, SQUARE on the other). Touch is unchanged. 0 = every line in one console family with the key in brackets, as before.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'ui.sanctuaryHintLift', label: 'Sanctuary on a phone: the walk-up hint line above the buttons (1) / where it was (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · screen',
    source: 'lib/ui/sanctuaryHint.ts SANCTUARY_HINT_LIFT',
    hint: 'The line sat across the DASH button. 1 puts it 16 px above the top of the button diamond on every phone. Wide screens unchanged.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'hud.evoChipCompact', label: 'Hoops: your form chip as one small pill in play (1) / the two-line card, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · screen',
    source: 'lib/babylon/hoops/evoChip.ts EVO_CHIP_COMPACT',
    hint: 'One line, form and power, with the meter as a thin line under it. Tap it to evolve as before; the tap also shows the trait line.',
  },
  {
    // lane/fel-quality-phase1 (2026-12-21): ships 0 = exactly as before; turning it on is the owner's call
    id: 'hud.shortDefenceHint', label: '1v1 defence hint: the short line with no button names (1) / the long line, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · screen',
    source: 'lib/babylon/modes/onevoneRules.ts SHORT_DEFENCE_HINT',
    hint: 'The long line was cut off on an upright phone. The buttons already carry their own labels. The pause screen\'s full list is unchanged.',
  },
  // ── lane/lang-pass B18 (owner 2026-12-17, "take every recommendation": shorter hoopers are the brand's story) ──
  {
    id: 'hoops.heightMinIn', label: 'Hoops builder: shortest playing height (inches)', def: 70, min: 70, max: 72, step: 1, unit: 'in', group: 'Hoops · ratings',
    source: 'lib/babylon/hoops/ratings.ts HEIGHT_MIN_BUILDER_IN',
    hint: 'How far the builder Shorter button goes. 70 = 5ft 10, the widened range (every inch from 6ft 0 up plays exactly as before). 72 = the old 6ft 0 floor. The server accepts 5ft 10 and up either way.',
  },
  // ── lane/made-mp (WORLD-LOCATIONS-SPEC §4e: multiplayer for player-made games, built dark). Group "Nexus · made games". Both ship 0:
  // /studio is held and nothing is approved; 0 = the Studio and the party room exactly as before. ─────────────────────────────────────
  {
    id: 'made.testPad', label: 'Nexus Studio: the test pad for multiplayer made games (players, seat bots, a local player 2, the bot match check)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Nexus · made games',
    source: 'lib/nexus-studio/madeKnobs.ts MADE_TEST_PAD',
    hint: 'On the Studio mode card: how many play (1 to 6), a bot match with every seat filled (the publish check: it must finish and every seat must shoot), and play the draft on this screen with bots and a second player (I J K L and Enter, or a second gamepad). Practice only, nothing posted. The Studio stays held.',
  },
  {
    id: 'made.partyRow', label: 'Party room: approved player-made games on the shelf (phones and pads are seats)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Nexus · made games',
    source: 'lib/party/madeRoom.ts MADE_PARTY_ROW',
    hint: 'Adds a row per approved made game (none yet) to the party room. The TV runs the game; each phone or pad aims its own reticle and shoots. Same room, up to four. Only approved games are ever listed. Practice only.',
  },
  // ── lane/combat-hud (owner 2026-12-17: "health bars/energy bars … special moves and special finishers, ultimate attacks"). Group "Combat ·
  // bars and supers". 0 = every fighting mode exactly as before. Shipped values are in lib/babylon/combat/supers.ts (measured per mode,
  // docs/FEEL-PANEL.md "combat-hud"). The Physics Arena is frozen and reads none of them. ───────────────────────────────────────────────
  {
    id: 'combat.bars2', label: 'Fights: the shared health, energy and guard bars, the boss bar and the bars over hurt or locked enemies', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_BARS2',
    hint: 'Story, Karate, Karate VS, Showdown, Duel, Mixed Combat and the Battle Royale draw their numbers as bars in one look (the figure stays beside each). Enemies show a small bar while hurt or locked; a boss gets a big bar with a tick at each phase. 0 = the HUDs as before.',
  },
  {
    id: 'combat.feel', label: 'Fights: capped hit-stop (up to 90 ms) and five-shape readable enemy telegraphs with 150 ms warning rim', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/adventure/combat/barsTuning.ts COMBAT_FEEL_ON',
    hint: 'Caps all Adventure hit-stops at 90 ms (parry 85 ms, light 35 ms, guard break 70 ms) and draws shape-coded enemy telegraphs (cone, wide fan, lane, landing disc, ring) with a bright rim, 150 ms now-colour step, single body wind-up cue, and release swish. 0 = pre-Phase-3 hit-stop and red disc.',
  },
  {
    id: 'combat.ultimates', label: 'Fights: special (heavy with the stick pulled back), finisher (heavy on a low staggered foe) and ultimate (heavy at a full meter, once a round)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_ULTIMATES',
    hint: 'Each fighting mode gets all three, in engine on your own fighter: a camera swing, a hit-stop, a colour grade and speed lines. Every damage and cost is new (supers.ts); no ultimate takes more than 40 of 100 health. 0 = each mode keeps only its own super as before.',
  },
  {
    id: 'combat.clipStingers', label: 'Fights: a short video stinger (2 s at most, muted, skippable) before an ultimate when its clip file exists', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_CLIP_STINGERS',
    hint: 'Looks for public/clips/ultimates/<id>.mp4 on this site (docs/CLIPS.md is the brief). None ship yet, so 1 changes nothing until the clips are added. A press skips it; reduced motion never plays it.',
  },
  // lane/fight-perf (additive): the per-mode gate (supers.ts COMBAT_SUPERS_BY_MODE). The Duel and Mixed Combat held every phone row with the
  // bars and the supers on (supers fired, worst frame, both orientations, docs/FEEL-PANEL.md "fight-perf"), so they ship them on alone.
  {
    id: 'combat.supersDuel', label: 'Duel: the shared bars and the three supers (special, finisher, ultimate), whatever the two switches above say', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_SUPERS_DUEL',
    hint: 'The Duel held its phone row with both on (worst frame about 99 draws on 213). 0 = the Duel follows the two switches above, which ship 0.',
  },
  {
    id: 'combat.supersMixedcombat', label: 'Mixed Combat: the shared bars and the three supers (special, finisher, ultimate), whatever the two switches above say', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_SUPERS_MIXEDCOMBAT',
    hint: 'Mixed Combat held its phone row with both on (worst frame about 122 draws on 160, no particles). 0 = Mixed Combat follows the two switches above, which ship 0.',
  },
  {
    id: 'combat.supersShowdown', label: 'Showdown: the shared bars and the three supers (special, finisher, ultimate), whatever the two switches above say', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_SUPERS_SHOWDOWN',
    hint: 'On only where the phone row held with a super fired, both ways up. 0 = the two switches above decide. Read when a match starts.',
  },
  {
    id: 'combat.supersKarateVs', label: 'Karate VS: the shared bars and the three supers (special, finisher, ultimate), whatever the two switches above say', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_SUPERS_KARATE_VS',
    hint: 'On only where the phone row held with a super fired, both ways up. 0 = the two switches above decide. Read when a match starts.',
  },
  {
    id: 'combat.supersKarate', label: 'Karate horde: the shared bars and the three supers (special, finisher, ultimate), whatever the two switches above say', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_SUPERS_KARATE',
    hint: 'On only where the phone row held with a super fired, both ways up. 0 = the two switches above decide. Read when a match starts.',
  },
  {
    id: 'combat.supersAdventure', label: 'Adventure (the yard and the story): the shared bars and the three supers (special, finisher, ultimate), whatever the two switches above say', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_SUPERS_ADVENTURE',
    hint: 'On only where the phone row held with a super fired, both ways up. 0 = the two switches above decide. Read when a match starts.',
  },
  {
    id: 'combat.supersAdventureBr', label: 'Adventure battle royale: the shared bars and the three supers (special, finisher, ultimate), whatever the two switches above say', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · bars and supers',
    source: 'lib/babylon/combat/supers.ts COMBAT_SUPERS_ADVENTURE_BR',
    hint: 'On only where the phone row held with a super fired, both ways up. 0 = the two switches above decide. Read when a match starts.',
  },
  // ── lane/story-ch2 (Chapter 2 of Open Run, STORY-PROPOSALS §3, approved outline card v14). Group "Story · chapter 2". story.ch2 ships 1
  // (measured inside the phone row; the owner approved its words 2026-12-25, docs/OWNER-DECISIONS.md); story.ch2Grey ships 1 (measured). ── ──────────────────────────────────────
  {
    id: 'story.ch2', label: 'Story: Chapter 2 on the courts where you first played (1) / the story ends after Chapter 1 (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · chapter 2',
    source: 'lib/babylon/adventure/story/ch2.ts STORY_CH2',
    hint: 'The hub upper gate opens on World 2 once Chapter 1 is done: the childhood court, the storm you play back, the callers, the wall, the Downpour, the shadow rival and the friend. Its names and words were approved by the owner on 2026-12-25. 0 = the story index, the hub and the worlds are as before.',
  },
  {
    id: 'story.ch2Grey', label: 'Story: Chapter 2 creeping grey drains the court colour where the storm reaches (1) / colours stay (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · chapter 2',
    source: 'lib/babylon/adventure/story/ch2.ts STORY_CH2_GREY',
    hint: 'World 2 surfaces lose their colour as the court light falls and get it back as you play. A colour shift on the story own materials, no extra pass. Measured inside the phone row with it on, so it ships 1; it does nothing while story.ch2 is 0.',
  },
  {
    id: 'story.ch2FightLight', label: 'Story: Chapter 2 storm fights are lit by the storm, wet court and cool edges (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · chapter 2',
    source: 'lib/babylon/adventure/world/ch2/fightLight.ts STORY_CH2_FIGHT_LIGHT',
    hint: 'The storm wall is drawn behind the fight only, no longer between you and it, the court is wet and catches a low cool light from behind the foe, and the stand-ins get a cool edge. No lamp and no draw added; the red wind-up marks stay the brightest thing on the floor. Works with either body.',
  },
  {
    id: 'story.brStormClear', label: 'Adventure battle royale on a computer: the storm no longer turns what is behind it black (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · chapter 2',
    source: 'lib/babylon/adventure/host/stormClear.ts BR_STORM_CLEAR',
    hint: 'A repair, the same as for the Chapter 2 fights. On a computer the pass that darkens corners took the see-through storm for a solid wall. The storm itself, its circle and its harm are unchanged. A phone has no such pass.',
  },
  {
    id: 'story.seeThrough', label: 'Story: a hoop or a fence between the camera and you fades out (1) / it hides you (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · chapter 2',
    source: 'lib/babylon/adventure/host/seeThrough.ts STORY_SEE_THROUGH',
    hint: 'On the Chapter 2 courts the camera can sit behind a hoop or the chain-link fence and lose you. With this on, what stands between the camera and you fades out and comes back when the way is clear. The camera, the hoop, the fence and the shots are unchanged.',
  },
  {
    id: 'story.foeFacing', label: 'Story: a foe you hit is drawn facing who it is fighting (1) / turned the way it was pushed (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Story · chapter 2',
    source: 'lib/babylon/adventure/host/foeFacing.ts STORY_FOE_FACING',
    hint: 'A blow pushes a foe and turns it the way it was pushed, so you fight its back. With this on the drawn body turns to its own target, you or your partner. The fight is unchanged: guard, lock points and where its blows land.',
  },
  {
    id: 'look.felGoldenRig', label: 'FEL Look: golden rig (warm low-sun key, cool fill; 0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/felGoldenRig.ts FEL_GOLDEN_RIG',
    hint: 'First-wave modes only (Venice Lines, Storm Duel, Dunk). 1 = a warm gold low-sun key with a cool pale-blue hemisphere fill, a warm clear colour and a warm rim light; tone mapping and shadow bias are unchanged. 0 = every mode lit exactly as before. ?look=legacy always wins. Applies on the next game load.',
  },
  {
    id: 'look.felSkyGolden', label: 'FEL Look: Venice Golden sky (procedural gradient, low sun, ocean band; 0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/felSkyGolden.ts FEL_SKY_GOLDEN',
    hint: 'First-wave modes only (Venice Lines, Storm Duel, Dunk). 1 = the sky dome becomes a pale teal-grey to warm cream to pale gold gradient with a low sun and a thin ocean band under the horizon (phones: gradient and band only, no clouds or sun glow). 0 = every sky exactly as before. ?look=legacy always wins. Applies on the next game load.',
  },
  {
    id: 'look.felCharRamp', label: 'FEL Look: character ramp (soft 3-step diffuse + subtle rim; 0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/felCharRamp.ts FEL_CHAR_RAMP',
    hint: 'First-wave modes only (Venice Lines, Storm Duel, Dunk). 1 = characters get a soft three-step diffuse ramp (wide smooth transitions, specular untouched) and a subtle key-tinted rim on the side facing away from the key light, fading with camera distance so far characters and the crowd do not glow. Skin tints and masks are untouched; no extra draws. 0 = every character shaded exactly as before. ?look=legacy always wins. Applies on the next game load.',
  },
  {
    id: 'look.felCyanRim', label: 'FEL Look: cyan shadow-side rim (#00E5FF accent; 0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/felCyanRim.ts FEL_CYAN_RIM',
    hint: 'First-wave modes only (Venice Lines, Storm Duel, Dunk). 1 = characters get a thin cyan (#00E5FF) fresnel rim on the side facing away from the key light: low in golden and day moods, moderate at night, fading with camera distance so the crowd does not glow. Works with or without the character ramp. Skin tints and masks are untouched; no extra lights or draws. 0 = every character shaded exactly as before. ?look=legacy always wins. Applies on the next game load.',
  },
  {
    id: 'look.felNightRig', label: 'FEL Look: Venice Night rig + sky (0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/felNightRig.ts FEL_NIGHT_RIG',
    hint: 'First-wave modes only (Venice Lines, Storm Duel, Dunk), and only the night mood. 1 = a cool-white floodlight key over a deep blue fill with a dark surround, exposure held at 1.0, a stronger shadow, and a procedural night sky on the existing dome (indigo-navy zenith, blue-grey horizon haze, moon with halo, glitter path on the sea; phones get the gradient and horizon band only). No purple. 0 = nightGame exactly as before. Other moods are never touched. ?look=legacy always wins. Applies on the next game load.',
  },
  {
    id: 'look.felHaze', label: 'FEL Look: distance haze per preset (0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/felHaze.ts FEL_HAZE',
    hint: 'First-wave modes only (Venice Lines, Storm Duel, Dunk), and only the golden-hour and night moods. 1 = the scene gets a thin EXP2 distance haze (warm gold at golden hour, ~4% at 50 m; deeper blue at night, ~8% at 50 m) so far palms, fence and horizon lose contrast while the play area is untouched; the sky dome horizon band takes the same colour. No purple; no extra draws. 0 = the atmosphere exactly as before. ?look=legacy always wins. Applies on the next game load.',
  },
  {
    id: 'look.felGrade', label: 'FEL Look: cyan/gold colour grade (0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/felGrade.ts FEL_GRADE',
    hint: 'First-wave modes only (Venice Lines, Storm Duel, Dunk), and only the golden-hour and night moods. 1 = the mood colour curves lean gold in the highlights and cool teal in the shadows at golden hour, and cool cyan highlights over deep blue shadows at night, with a modest saturation lift. ACES and exposure are untouched; no LUT, no extra pass or draws. No purple. 0 = the grade exactly as before. ?look=legacy always wins. Applies on the next game load.',
  },
  {
    id: 'look.felBloom', label: 'FEL Look: selective bloom per preset (0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/felBloom.ts FEL_BLOOM',
    hint: 'First-wave modes only (Venice Lines, Storm Duel, Dunk), and only the golden-hour, night and dojo moods. 1 = the existing bloom takes a higher threshold and a tuned weight (golden 0.82 / 0.24, night 0.68 / 0.40, dojo 0.80 / 0.20) so only the brightest lights and sky bloom. Same bloom pass: no new pass, no GlowLayer on phones, no extra draws; phones keep their bloom scale and kernel. 0 = the bloom exactly as before. ?look=legacy always wins. Applies on the next game load.',
  },
  {
    id: 'look.felHeroCam', label: 'FEL Look: hero camera feel and juice (0 = as before)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/felHeroCam.ts FEL_HERO_CAM',
    hint: 'First-wave modes only (Venice Lines, Storm Duel, Dunk). 1 = a +3° FOV punch eased back over 240 ms at takeoff and a damped 0.07 m / 110 ms micro shake on contact (hit-stop 48 ms light, 80 ms heavy, never over 90 ms; flash gold #FFD700 / cyan #00E5FF). Reduced motion: no shake, no flash, no FOV punch, 30 ms hit-stop, half the particles. Presentation only: gameplay timing is unchanged. 0 = the camera exactly as before. ?look=legacy always wins. Applies on the next game load.',
  },  // lane/models-c (docs/MODELS-PASS-AUDIT.md §5 phases 2–5): the creatures. Each 0 = today exactly.
  {
    id: 'art.creatureBodyV1', label: 'Creatures: the garden body on the road, one mesh (1) / the capsule stand-in (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/adventure/world/creatureBody.ts ART_CREATURE_BODY_V1',
    hint: 'Models pass phase 2. 1 = the creature partner in the story, the yard, the Coast and the Battle Royale, and the Coast creatures, wear the Sanctuary body (species, stage, line, tint, accessory) baked into one mesh, moving by its speed, a tucked pose in the air and a squash on landing, sized to read as big as the capsule and never past its reach (lane/creature-size). A body that will not build falls back to the capsule. 0 = the capsule stand-in exactly as before. Applies to bodies built after the change.',
  },
  {
    id: 'art.creatureGait', label: 'Creatures: feet that plant, a hop for the sprout, a lean into turns (1) / the old swing (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/sanctuary/gait.ts ART_CREATURE_GAIT',
    hint: 'Models pass phase 3. 1 = every garden body (the Sanctuary, and the road with art.creatureBodyV1) places its feet: a foot on the ground moves back at the ground speed so it does not slide, the stride lengthens with speed, the sprout hops and holds still between hops, the body leans into a turn and the head leads it. 0 = the swing as before. Applies to bodies built after the change.',
  },
  {
    id: 'art.foeBodiesV1', label: 'Story foes and bosses: stand-ins that move, one mesh each (1) / the boxes and capsules (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/adventure/world/foeBodies.ts ART_FOE_BODIES_V1',
    hint: 'Models pass phase 4. 1 = the story foes, the Glints, Stonebanner and the Stillwarden are built stand-ins (stone with a banner, a bramble critter, a robed caster, a wind sprite, a glowing orb with ribbons, a stone gatekeeper with its weak points set in its surface), each one mesh, moving from their attack timings: a wind-up lean on the tell, a lunge on the strike, a flinch when hit; each as tall on the screen as the shape it replaces, inside its hit circle (lane/creature-size). Hitboxes and timings unchanged. 0 = the boxes and capsules as before. Applies to bodies built after the change.',
  },
  {
    id: 'art.growthReads', label: 'Creatures: a face, membrane wings, paws, the evolution eased in, one mesh in the garden (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/sanctuary/face.ts ART_GROWTH_READS',
    hint: 'Models pass phase 5. 1 = every garden body has a mouth and brows that show its mood (blink, happy, eat, sad, surprised), wings as a skin over three bones, paws at the end of the legs, and an evolution that grows in over about a second with a burst of its element light instead of a pop; the body is drawn as one mesh (its eyes in it). 0 = the body exactly as before. Applies to bodies built after the change.',
  },
  // lane/models-k (docs/MODELS-PASS-AUDIT.md §5 phases 8-9): the Kaelor line and the creature loader. Each 0 = today exactly.
  {
    id: 'art.kaelorLine', label: 'Creatures: a grown partner (stage 2) grows the Kaelor frame and its line finish (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/sanctuary/kaelorLine.ts ART_KAELOR_LINE',
    hint: 'Models pass phase 8, the owner call of 2026-12-22 (version A). 1 = the partner at its last stage grows the Kaelor frame in its own colours with its own head: broad membrane wings on a leading-edge bone and three finger spars with a scalloped edge (rebuilt by lane kaelor-wings), a long tail with a fin, a brow horn and a chest plate, and a finish the care picks: the War line Ember (glowing veins, a bigger horn), the Swift line Sand (longer pale wings, gold bands; opens with Chapter 6), the Sage line Tide (fins on the tail and elbows, a water-blue sheen; opens with Chapter 7), no line Court (claws, court lines). A finish not open yet shows the bare frame. In the Sanctuary, and on the road with art.creatureBodyV1. Residents and Coast visitors never grow it. 0 = the body exactly as before. Applies to bodies built after the change.',
  },
  {
    id: 'art.partnersV2', label: 'Creatures: a creature with art files loads them through the creature loader and its gate (1) / the procedural body always (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/creatures/creatureLoader.ts ART_PARTNERS_V2',
    hint: 'Models pass phase 9. 1 = a creature whose art files are given loads one LOD (LOD0 on desktop and TV, the last on a phone) and its clips through the creature Gate 0 (one bone prefix, at most 70 bones, the eight clips idle walk run eat sleep happy pet notice, the five faces blink happy eat sad surprised), and its acts play its clips; a file that is missing or fails the gate builds the procedural body instead. No mode passes files yet (the art has not arrived), so 1 changes nothing on screen today. 0 = the procedural body always, nothing fetched.',
  },
  {
    id: 'art.monsterOne', label: 'Story storm monsters: the sculpted bodies with their own moves (1) / the stand-ins, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/creatures/monsterOne.ts ART_MONSTER_ONE',
    hint: 'Chapter 2 storm-born that have a finished body wear it: the Downpour first, an old street court standing up, its board the face, its net falling rain, the lost ball burning in it. Sculpted and baked, one mesh and one draw, its own clips for standing, walking, both blows, a hit, being open, waking and being beaten, timed by the fight. The hit shape, the timings and the damage are unchanged. The file is fetched once the player is in World 2; if it fails, the stand-in is drawn. 0 = the stand-ins, nothing fetched. Applies to a story opened after the change.',
  },
  // ── lane/one-face (2026-12-30; the owner: "The coach section avatars should look good. Basically nothing should look wonky"). ──
  {
    id: 'ui.oneFace', label: 'People: one shared face on the coach roster, group video and team pages, each person their own colour (1) / each screen draws people its own way, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/people/face.ts UI_ONE_FACE',
    hint: 'Phase 1 of the people pass. One rule for a small picture of a person: their picture if it loads, otherwise their initials on one of eight colours picked by their name, so the same person is the same colour everywhere and a roster is not a row of grey circles. Five sizes. A picture that fails to load falls back to initials. On: the coach roster strip, the group video tile with the camera off, and the team and media kit photo. Other screens join in later phases.',
  },
  // ── lane/rich-nature (2026-12-30; the owner: "Our open world looks blocky: simple palms, flat ground"). Shown in its test scene only. ──
  {
    id: 'art.natureOne', label: 'Nature: the code-made palms, trees, bushes, grass, stones and blended ground, where a scene asks for them (1) / not built (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/visual/nature/natureOne.ts ART_NATURE_ONE',
    hint: 'The nature set: two palms, a shade tree, a flowering tree and a cypress, each with a near and a far shape, bushes, grass, wild flowers and stones, and a ground of sand, grass, dirt and paving that blends at its edges by the surfaces own height. Leaves move in the wind (a breath only with reduced motion). Warm late sun. Every shape and picture is made in code; nothing is downloaded. One draw per kind per distance. Today only the small test scene mounts it (scripts/probes/rich-nature); the city, the Coast and Venice do not read it, so 1 changes nothing on screen in the app. 0 = nothing of it is built.',
  },
  // ── lane/rich-street (2026-12-30; the owner, on the nature set: "Let's do that for all components of the game"). Shown in its test scene only. ──
  {
    id: 'art.streetOne', label: 'Street: the code-made lamps, benches, bins, bollards, planters, fences, bike racks, bus shelter, signposts and hydrants, where a scene asks for them (1) / not built (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/visual/street/streetOne.ts ART_STREET_ONE',
    hint: 'The street set: ten kinds of street furniture in painted metal, steel, wood and concrete, each with a near and a far shape. Metal shines in the late sun and the lamps glow. It shares the nature set light, so trees and furniture sit in one picture. Every shape and picture is made in code; nothing is downloaded. One draw per kind per distance. Nothing in the city, the Coast or Venice reads it yet: 1 changes only its test scene.',
  },
  // ── lane/hub-yard (2026-12-30; the owner on the agent hub: "Make it look good too"). Owner-only page; no player route draws it. ──
  {
    id: 'art.yardDressed', label: 'Agent yard: the nature and street sets laid over it, paving, grass, palms, lamps and benches (1) / three flat rectangles, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/agents/yardDress.ts ART_YARD_DRESSED',
    hint: 'Phase 1 of the agent hub plan. The owner-only agent yard gets the code-made ground (paving under the ranks and the path, grass and sand round it), palms down both sides, cypresses along the back, flowering trees at the gate, and street furniture: lamps, benches, bins, bollards at the gate, a fence at the back, a bus shelter on the path. Nothing planted stands where a body, a desk or the walk in is. The first place the nature and street sets are used outside their test scene.',
  },
  // ── lane/perf-carry (2026-12-17; the owner: "finish everything that's specced"). FEEL-PANEL city-c8's carry-over and KIT-FIT-PLAN 9.5. ──
  {
    id: 'crowd.shareVat', label: 'Crowds: every fan block shares its body animation texture, no stray copy (1) / each block copies it as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Crowd',
    source: 'lib/babylon/visual/crowd/crowdStands.ts CROWD_SHARE_VAT',
    hint: 'Venice watchers, the court watchers and every mode stands clone their fan blocks with the body animation manager detached, as the city life crowds already do: about 0.17 MB of GPU memory saved per block. Each fan keeps its own step (its phase is in its own instance numbers). Read when a crowd mounts.',
  },
  {
    id: 'kit.bakedHide', label: 'Kit bodies and rivals: skin under the clothes hidden from the file, before the first frame (1) / measured after it, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Kit · fit',
    source: 'lib/babylon/core/bodyHideBake.ts KIT_BAKED_HIDE',
    hint: 'The body files carry the hidden skin of each garment, baked by the real fitting (scripts/avatar/kit-fit/hide-bake.ts). On: a spawn wearing baked garments gets its mask at once and skips the CPU mask after its first frame (about 97 percent of that fitting). A Creator or NPC build, code-built clothes, a kit pack or any garment not the baked one measure as before.',
  },
  {
    id: 'coast.townsfolkLod', label: 'Coast townsfolk on a phone: their lighter LOD2 bodies (1) / their full bodies, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneTownView.ts COAST_TOWNSFOLK_LOD',
    hint: 'The phone tier only. The four townsfolk are forge rivals standing on the street; on 1 each loads its LOD2 file (a quarter of the triangles, 512 KTX2 maps; perf.autoLod rule for a body that is not you) whatever perf.autoLod says. Desktop and TV always load the full bodies. Read when the town loads. Ships 1 (lane/perf-carry, measured at the gate ring on the phone profile: textures 84 MB to 50 MB against the row of 76).',
  },
  {
    id: 'coast.townsfolkWaitMerge', label: 'Coast townsfolk: wait this long at most for each body to join into one mesh before the next one comes (s, 0 off)', def: 3, min: 0, max: 6, step: 0.5, unit: 's', group: 'Coast · zone',
    source: 'lib/adventure/coast/zoneTownView.ts COAST_TOWNSFOLK_WAIT_MERGE',
    hint: 'The townsfolk come one at a time already; on a phone each body is then joined into one mesh (perf.bodyMergeOn) a few frames after it lands. Above 0 the next body is asked for only once the last one is joined, or after this many seconds, so the street never draws every body in pieces in the same frame (the coast_zone row went over its draw and mesh limits in that window). Where nothing joins (desktop, TV) nobody waits. Read when the town loads. Ships 3 (lane/perf-carry, measured with coast.townsfolkLod 1 at the gate ring: worst sideways frame 168 draws and 103 meshes to 154 and 73 against the row of 164 and 81).',
  },
  // ── lane/rewards-a (owner 2026-12-17: "Rewards, upgrades, fitness tie in" and yes to the 8 rewards calls). The rewards plan's bundles L1, L4,
  // L7 and L8. Constants in lib/rewards/switches.ts, read through feel() there; the server reads the constants, so a device override never pays. ──
  {
    id: 'rewards.trainStreak', label: 'Rewards: a coach session or a Mirror set counts the streak day, no Lab Credits (1) / only games, the drill and programs (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · training',
    source: 'lib/rewards/switches.ts REWARDS_TRAIN_STREAK',
    hint: 'A finished coach session or a saved Mirror set keeps the play streak the way a FEL program session does. Server switch: the panel shows it, only the shipped value pays.',
  },
  {
    id: 'rewards.trainDayXp', label: 'Rewards: a training day pays 20 XP once a day, inside the daily XP cap (1) / no training XP (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · training',
    source: 'lib/rewards/switches.ts REWARDS_TRAIN_DAY_XP',
    hint: 'The drill, a coach session or a Mirror set pays 20 account XP once a Pacific day. A day with a FEL program session pays its own 20 instead. Server switch.',
  },
  {
    id: 'rewards.trainLine', label: 'Rewards: Train shows Trained today and training weeks (1) / hidden (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · training',
    source: 'lib/rewards/switches.ts REWARDS_TRAIN_LINE',
    hint: 'One line under the daily drill: trained today or not, and the run of weeks with 3 training days. Also needs the server flag TRAINING_DAYS_ENABLED.',
  },
  {
    id: 'rewards.streakUncapped', label: 'Rewards: the streak counter counts past 7, Lab Credits still stop at day 7 (1) / the counter stops at 7 (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · counters',
    source: 'lib/rewards/switches.ts REWARDS_STREAK_UNCAPPED',
    hint: 'The profile streak tells the truth past a week. The streak still pays 5 Lab Credits a day up to day 7, as before. Server switch.',
  },
  {
    id: 'rewards.streakPtDay', label: 'Rewards: the streak day is the Pacific calendar day (1) / a rolling 24 hours (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · counters',
    source: 'lib/rewards/switches.ts REWARDS_STREAK_PT_DAY',
    hint: 'Built off: on, it moves when the streak Lab Credits are paid, which is the owner money call. Server switch.',
  },
  {
    id: 'rewards.prqSplit', label: 'Rewards: the profile shows PRQ as measured and from play (1) / one PRQ (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · counters',
    source: 'lib/rewards/switches.ts REWARDS_PRQ_SPLIT',
    hint: 'Display only: which body numbers were measured and which came from playing games. The PRQ maths is unchanged.',
  },
  {
    id: 'rewards.endCardProfileShards', label: 'Rewards: the end card shows the profile shards tile (1) / hidden (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · counters',
    source: 'lib/rewards/switches.ts REWARDS_END_CARD_PROFILE_SHARDS',
    hint: 'The profile shards nothing spends. The owner said stop showing them (rw4). The wallet shards and every other tile are unchanged.',
  },
  {
    id: 'rewards.winLcCap', label: 'Rewards: Lab Credits from wins stop at 150 a day (1) / no daily limit (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · counters',
    source: 'lib/rewards/switches.ts REWARDS_WIN_LC_CAP',
    hint: 'At most 150 Lab Credits a Pacific day from won games (10 wins). The streak Lab Credits are never capped. Server switch.',
  },
  {
    id: 'rewards.chapterPay', label: 'Rewards: a finished story chapter pays once, 2000 XP, 300 season XP, 100 Lab Credits and a cosmetic (1) / nothing (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · story',
    source: 'lib/rewards/switches.ts REWARDS_CHAPTER_PAY',
    hint: 'Once per chapter per account. Also needs the server flag ADVENTURE_CHAPTER_PAY_ENABLED. Server switch.',
  },
  {
    id: 'rewards.shareRef', label: 'Rewards: every share carries your invite link, verified adults only (1) / no link (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · sharing',
    source: 'lib/rewards/switches.ts REWARDS_SHARE_REF',
    hint: 'Clips, the first win, the end card and the week card add the sharer invite link. Teens and an unknown age never get a code. Sharing itself pays nothing.',
  },
  {
    id: 'rewards.shareButton', label: 'Rewards: Share FEL on the end card and the profile, with Friends you brought (1) / hidden (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · sharing',
    source: 'lib/rewards/switches.ts REWARDS_SHARE_BUTTON',
    hint: 'A button that shares the game with your invite link, and a line counting the friends who joined. Verified adults only.',
  },
  {
    id: 'rewards.friendsLadder', label: 'Rewards: earned-only cosmetics at 1, 3, 5 and 10 friends who finish week one (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · sharing',
    source: 'lib/rewards/switches.ts REWARDS_FRIENDS_LADDER',
    hint: 'After the Neon Visor. Paid when a friend finishes their first week, never for a share. Never sold. Server switch.',
  },
  // ── lane/rewards-b (owner 2026-12-17, the same calls): bundles L3, L5 and L6. Constants in lib/rewards/switches.ts; the server reads
  // the constants, so a device override never pays. ──
  {
    id: 'rewards.hoopsTrainDay', label: 'Rewards: a training day pays 3 hoops upgrade points inside the 10 a day (1) / only games pay points (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · upgrades',
    source: 'lib/rewards/switches.ts REWARDS_HOOPS_TRAIN_DAY',
    hint: 'The day of the Trained today tick pays 3 points in the hoops builder, under the same 10 a day as games: training never adds a new allowance. Server switch.',
  },
  {
    id: 'rewards.goalTrain', label: 'Rewards: on 2 or 3 days a week one daily goal is Train today (1) / play goals only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · upgrades',
    source: 'lib/rewards/switches.ts REWARDS_GOAL_TRAIN',
    hint: 'It takes the place of the third goal, so a play goal and a win goal stay. Any training clears it: the drill, a program, a coach session or a Mirror set. 100 season XP like any goal. Server switch.',
  },
  {
    id: 'rewards.scanOnlyRaises', label: 'Rewards: a body scan can only raise a Creator ceiling (1) / a low scan lowers it, as set on 2026-09-14 (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · upgrades',
    source: 'lib/rewards/switches.ts REWARDS_SCAN_ONLY_RAISES',
    hint: 'rw5. The cap becomes the larger of the no-scan cap and the measured axis plus 22, so scanning never makes a build worse. Another lane turns it on.',
  },
  {
    id: 'rewards.trainingKit', label: 'Rewards: earned-only Training Kit looks at 1, 2, 4 and 8 training weeks (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · closet',
    source: 'lib/rewards/switches.ts REWARDS_TRAINING_KIT',
    hint: 'Wristband, headband, shorts, jersey, names are placeholders. A training week is 3 training days in a Monday to Sunday week. Never priced, never sold. Server switch.',
  },
  {
    id: 'rewards.masteryBadges', label: 'Rewards: a badge per mode for each mastery tier on the profile (1) / tiers as text only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · closet',
    source: 'lib/rewards/switches.ts REWARDS_MASTERY_BADGES',
    hint: 'Display only, no currency. Built at 0: the badge names are placeholders the owner has not seen.',
  },
  {
    id: 'rewards.cardFrame', label: 'Rewards: the Creator Card frame steps up with real progress (1) / one frame (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · closet',
    source: 'lib/rewards/switches.ts REWARDS_CARD_FRAME',
    hint: 'Training weeks, measured gains and mastery move the frame, never anything bought. Waits on the owner answer to world spec 12.',
  },
  {
    id: 'rewards.lcCloset', label: 'Rewards: a closet shelf of looks bought with Lab Credits (1) / no shelf (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · closet',
    source: 'lib/rewards/switches.ts REWARDS_LC_CLOSET',
    hint: 'rw3. Four placeholder looks priced 150 to 500 Lab Credits. Never sold for coins or money. One charge per look per account. Server switch.',
  },
  {
    id: 'rewards.lift', label: 'Rewards: the Lifted board, your own counts of friends, squad days and client weeks (1) / hidden (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · lift',
    source: 'lib/rewards/switches.ts REWARDS_LIFT',
    hint: 'Counts only, never paid. Friends count for verified adults only. Nothing of a teen is ever in a public read.',
  },
  {
    id: 'rewards.liftPublicCoach', label: 'Rewards: a coach can show their Lifted count on their public card, opt-in (1) / never shown (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · lift',
    source: 'lib/rewards/switches.ts REWARDS_LIFT_PUBLIC_COACH',
    hint: 'rw6. Waits on the owner privacy sentence. Verified adult clients only, a count only.',
  },
  {
    id: 'rewards.shipSlot', label: 'Rewards: the story save keeps the ship hull, engine and wings tiers (1) / not written (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · lift',
    source: 'lib/rewards/switches.ts REWARDS_SHIP_SLOT',
    hint: 'Data only until the ship is built after Chapter 2. Hull from chapters, engine from training weeks, wings from lifts.',
  },
  // ── lane/fight-perf (owner 2026-12-17: the bars and the supers in every fight, and every fight inside its phone row). Group "Combat ·
  // phone". Phone tier only; 0 = exactly as before. Constants in lib/babylon/combat/fightPhone.ts; measured per mode in docs/FEEL-PANEL.md
  // "fight-perf". No feel number (damage, timing, speed, hit-stop, camera distance) moves with any of them. ───────────────────────────────
  {
    id: 'perf.fightPhoneFx', label: 'Fights on a phone: particles held to each fight row (Showdown 20, Duel 30, Mixed Combat none)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts FIGHT_PHONE_FX',
    hint: 'Phone only. The petals and the chi aura motes are pinned to a few and a later hit trims the one before (the Karate VS rule). Mixed Combat on a phone draws no particle at all: its hits keep the hit-stop, the shake, the ground ring, the sound and the HUD. 0 = as before.',
  },
  {
    id: 'perf.fightPhoneSet', label: 'Fights on a phone: the cage drawn as three merged meshes, and blinking fighter bits kept out of the cached shadow bake', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts FIGHT_PHONE_SET',
    hint: 'Phone only. Same geometry, maps and colours; the cage panels, its rails, posts and bands, and its pads each become one mesh. 0 = as before.',
  },
  {
    id: 'perf.hordePhoneBodies', label: 'Karate horde on a phone: each agent loads its lighter body (LOD2 with compressed maps)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts HORDE_PHONE_BODIES',
    hint: 'Phone only. The agents keep their size, speed, health, moves and count; only the file each one loads changes (the LOD set every rival already has). 0 = as before.',
  },
  {
    id: 'perf.fightPhonePlain', label: 'Fights on a phone: the horde agents and the onlookers wear no dealt accessories (sleeves, chains, bands)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts FIGHT_PHONE_PLAIN',
    hint: 'Phone only, and a look cut: the Karate horde agents and the onlookers round Mixed Combat and the horde keep their bodies, kit colours and fits but not the extra sleeves, chains and bands, each its own mesh and draw. The two fighters keep theirs. 0 = as before.',
  },
  {
    id: 'perf.hordePhoneCrowd', label: 'Karate horde on a phone: no onlookers round the ring (a phone stood 4)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts HORDE_PHONE_CROWD',
    hint: 'Phone only, and a look cut: the four watching bodies at the ring edge are not built, each a full animated body. The fight itself is the same. 0 = as before.',
  },
  {
    id: 'perf.fightPhoneFar', label: 'Fights on a phone: no far scenery past 25 m of the mat (the dojo back wall line and its trees) and no apron stones', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts FIGHT_PHONE_FAR',
    hint: 'Phone only, and a look cut: a scenery piece whose every copy stands past 25 m of the mat is not drawn, nor the two stones at the mat corners. The dojo pavilion, the pines, the columns and the banners stay. Not in the Duel. 0 = as before.',
  },  {
    id: 'perf.hordePhoneSet', label: 'Karate horde on a phone: take the fights set cuts too (batched lamps, plain accessories, no far scenery)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts HORDE_PHONE_SET',
    hint: 'Phone only. The duels ship the set cuts; the horde stays as it was until the owner picks, since even with every looks-only cut it stands over its draw limit. 0 = the horde as before.',
  },
  {
    id: 'perf.hordeBakedBody', label: 'Karate horde on a phone: each agent and onlooker drawn as one mesh, its colours baked in', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts HORDE_BAKED_BODY',
    hint: 'Phone only. Same skeleton, size, speed, health, moves and count; a part keeps its own colour, read from its map at each vertex, so a print or a face is softer close up. 0 = the parts as before.',
  },
  {
    id: 'perf.hordeFullNear', label: 'Karate horde on a phone: with the one-mesh bodies on, how many of the nearest agents keep their full body', def: 0, min: 0, max: 2, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts HORDE_FULL_NEAR',
    hint: 'Phone only. Each full body costs about 14 more draws than a one-mesh body. 0 = none.',
  },
  {
    id: 'perf.fightPhoneOneFx', label: 'Fights on a phone: the chi auras and shockwave rings drawn as one mesh, the floor cracks as one', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts FIGHT_PHONE_ONE_FX',
    hint: 'Phone only. The same look in fewer draws. 0 = each its own mesh. Read when a match starts.',
  },
  {
    id: 'perf.fightPhoneFold', label: 'Fights on a phone: the venue structures that share one surface drawn as one mesh', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts FIGHT_PHONE_FOLD',
    hint: 'Phone only. The flat scenery and the twin lamps too. The same look in fewer draws, but for the faint floor glow (6 percent of a colour), which a join averages. 0 = one mesh a colour. Read when a match starts.',
  },
  {
    id: 'perf.fightPhoneTight', label: 'Karate VS, Showdown and the horde on a phone: smoke, chunks, afterimages and glitches only take particle room that a blow leaves', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts FIGHT_PHONE_TIGHT',
    hint: 'Phone only. The blow keeps its star, ring and two streaks; the horde chi aura carries 5 motes, not 40; in Showdown a new blow puts out the last star and ring. 0 = each extra keeps two particles whatever is in the air.',
  },
  {
    id: 'perf.adventurePhoneStreaks', label: 'Adventure yard on a phone: at most 10 speed streaks, 5 grind sparks and 9 hit sparks alive (1) / 300, 140 and every spark (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts ADVENTURE_PHONE_STREAKS',
    hint: 'Phone only. The story keeps its own caps (perf.storyPhoneStreaks). 0 = as before.',
  },
  {
    id: 'perf.brBakedBody', label: 'Adventure battle royale on a phone: each rival drawn as one mesh, its colours baked in', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts BR_BAKED_BODY',
    hint: 'Phone only. Same skeleton, moves and numbers; you keep your full body. 0 = the parts as before.',
  },
  {
    id: 'perf.brPhoneSet', label: 'Adventure battle royale on a phone: the island as one mesh a surface, rivals out of view not drawn, 480 particles at most', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat · phone',
    source: 'lib/babylon/combat/fightPhone.ts BR_PHONE_SET',
    hint: 'Phone only. The island and everyone in view look the same. Fewer sparks in a crowded fight. 0 = as before. Read when a match starts.',
  },


  // ── lane/rewards-c (owner 2026-12-17, the same calls): bundle L2 (R4, R5, R30). Constants in lib/rewards/switches.ts. Both also need the
  // server env TRAINING_DAYS_ENABLED: without it the route answers 404 and nothing happens. ──
  {
    id: 'rewards.trainDayPartner', label: 'Rewards: a training day gives your partner 4 training XP and 1 bond inside the 7 and 2 a day (1) / care only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · training',
    source: 'lib/rewards/switches.ts REWARDS_TRAIN_DAY_PARTNER',
    hint: 'Plan R4 and R30 (sanctuary.trainDayOn). On a Sanctuary visit, today and the 2 days before. Leans by the kind trained. A trained with you heart plays. A teen phone-only FEL program counts on the phone, never sent. Read once per visit.',
  },
  {
    id: 'rewards.trainDayCharge', label: 'Rewards: the first Open Run session on a training day starts with a special charged and 60 training XP (1) / no charge (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Rewards · story',
    source: 'lib/rewards/switches.ts REWARDS_TRAIN_DAY_CHARGE',
    hint: 'Plan R5 (story.trainDayCharge). Once a Pacific day, inside the Mirror session caps of 3 specials and 300 XP. Story only, never competitive. Read on the story load.',
  },
  // ── lane/models-p (owner 2026-12-17, the models pass: docs/MODELS-PASS-AUDIT.md phase 6, the people on phones). In the Art · models
  // group with the pass's other lanes: fel-quality-phase1.test pins its own rows last in Hoops · phone budget and Art · players. ──
  {
    id: 'perf.autoLodRows', label: 'Bodies on a phone: the lighter LOD files in the modes measured to hold (1) / only where perf.autoLod says (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/core/autoLod.ts AUTO_LOD_ROWS_ON',
    hint: 'The phone tier only. 1 = the LOD rule of perf.autoLod (you wear LOD1, every other body LOD2, a far body LOD3) runs in the modes listed in AUTO_LOD_ROWS, each one added only after its own phone row was measured upright and sideways with the LOD files on: draws and active meshes held or dropped, texture memory dropped. Every other mode loads as before. perf.autoLod at 1 still turns it on everywhere. 0 = only perf.autoLod decides, as before.',
  },
  {
    id: 'art.sharedSkinGuard', label: 'Bodies: a part moved to CPU skinning keeps its own copy of the shape (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/core/sharedSkinGuard.ts SHARED_SKIN_GUARD',
    hint: 'A fix for the kit hair floating above the head on a later spawn of the body in the same scene (finding F11). When a body is switched to CPU skinning (by the SkinningGuard stall check, or when a part shader fails to compile), the engine writes its posed shape into the geometry, which a spawned body shares with the loaded file, so the next body of that file took the posed shape as its rest shape. 1 = that part takes its own copy first and the loaded file stays as loaded. A part on GPU skinning (the normal case) is untouched. 0 = as before. Applies to the next spawned body.',
  },
  {
    id: 'art.hairFollow', label: 'Hair: moves with the head and the skin under it (1) / rides the neck, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/creator/hair/headSkin.ts HAIR_FOLLOW',
    hint: 'The code-built hair and beards on both kit bodies, every tier. The hair was fixed to the neck and not to the head (its height band ran upside down), so when a player turned, nodded or looked up the hair stayed behind and the skull came out of it: the bald patch at the back of the head. 1 = each strand is bound the way the skin under it is, and by height away from the skin; a beard follows the jaw. Same style, colour and shape, no extra draw or mesh. 0 = as before. Applies to the next spawned body, or the next look change.',
  },
  {
    id: 'perf.crowdPhoneCastNow', label: 'Onlookers on a phone: kept out of the shadow map from the moment they land (1) / from the first distance check (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Art · models',
    source: 'lib/babylon/visual/CrowdLod.ts CROWD_PHONE_CAST_NOW',
    hint: 'The phone tier only. On a phone the onlookers never cast a shadow (the disc under their feet is their shadow), but that rule ran once, at the first distance check, on the parts the body had when it landed. A part put back later (a re-fitted garment, the light rig judging a late mesh) or a body the body merge joined while its parts were still in the map kept casting for good: two or more extra shadow draws a frame on the Dunk row, depending on load timing. 1 = the body is taken out when it lands and held out at every check, whatever it is made of by then, in the modes listed in CROWD_PHONE_CAST_ROWS, each one added only after its own phone row was measured upright and sideways. The fight modes and the Coast towns are not listed yet and stay as before. 0 = as before everywhere.',
  },
  // ── football-perf (lane/football-perf, 2026-12-23): football back inside its phone row ──
  {
    id: 'perf.footballPhoneSet', label: 'Football on a phone: the still set drawn by a few merged meshes (1) / a mesh a piece (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Perf · football phone',
    source: 'lib/babylon/modes/footballPhoneSet.ts FOOTBALL_PHONE_SET',
    hint: 'Football only, the phone tier. The stadium, the kit models, the walls, ramps and benches are baked into a few meshes with one draw a look, and the read marks no longer re-bake the shadow map. The same pieces and the same picture; desktop is untouched. 0 = as before.',
  },
  {
    id: 'perf.footballPhoneFx', label: 'Football on a phone: moths, tackle dust and turf held to the 12 live of its row (1) / all of them (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Perf · football phone',
    source: 'lib/babylon/modes/footballPhoneFx.ts FOOTBALL_PHONE_FX',
    hint: 'A look cut, phones only: about 3 moths under the lights (28 today) and about 7 pieces off a tackle (68 today). The dust ring and the scuff on the turf stay. The touchdown jets are not held. 0 = as before.',
  },
  // ── fight-b (lane/fight-b, 2026-12-23): a horde rig that comes back stands up ──
  {
    id: 'combat.fightBodyV1', label: 'Adventure fights: strikes, guard, parry, dodges and casts are played by the body (1) / the body only stands or runs (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/adventure/combat/fightNotes.ts FIGHT_BODY_V1',
    hint: 'A repair (lane/fight-moves). On: the hero, a human partner and human foes throw the punch on the frame it lands, hold the guard, flick the parry, roll the way they go and cast from the hands; on the run the legs keep running under it. Off: the open world before 2026-12-28. No damage or timing changes.',
  },
  {
    id: 'combat.dodgeFormsV1', label: 'Adventure locked dodge: a shoulder roll, sidesteps, a backstep and an air tuck (1) / one short duck for every way (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/adventure/combat/dash.ts DODGE_FORMS_V1',
    hint: 'On since the owner approved it on 2026-12-28 (lane/fight-moves). On: no stick = a backstep, sideways = a quick sidestep, any other way = a roll over the shoulder and back that hands its speed on to the run. The roll goes as far and protects as long as before; the steps are shorter, protect for less and are ready again sooner. Read when a game loads.',
  },
  {
    id: 'combat.strikeFormsV1', label: 'Adventure strikes: run, after-dodge and charged attacks, and a step in that really reaches (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/adventure/combat/strikeForms.ts STRIKE_FORMS_V1',
    hint: 'On since the owner approved it on 2026-12-28 (lane/fight-moves). On: a press at a full run is the front kick (light) or the rush (heavy); a press during a dodge is kept and thrown out of it; the heavy held winds up for up to half as much damage again; the step in ends where the fist touches, no faster than 10 metres a second. Off: a press during a dodge comes out as the plain strike when it ends, and hits land with half a metre of air.',
  },
  {
    id: 'combat.stickStrikesV1', label: 'Adventure strikes: eight more by the stick, sideways goes round, away turns or rises, toward goes straight (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/adventure/combat/strings.ts STICK_STRIKES_V1',
    hint: 'On since the owner approved it on 2026-12-28 (lane/fight-moves). On: roundhouse, spinning back kick, spinning elbow, high kick, rising punch, whirlwind, spiral launcher and air hook come out of a stick direction with light or heavy. Those on the light button hit for 13 and cost 18 stamina (a light: 6 and 10). Toward and light still opens with the jab.',
  },
  {
    id: 'combat.modeStrikesV1', label: 'Versus, mixed, Showdown and Duel: strikes step in to reach, and a press in a roll is its own move (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/combat/modeForms.ts MODE_STRIKES_V1',
    hint: 'Built, off by default (owner, 2026-12-29) (lane/fight-moves). On: a strike that is in range is drawn in to where the fist or foot touches, for both fighters; that is a picture, nothing hits or misses differently. In versus and mixed a press during a roll waits for its end: light is the rising punch, heavy the rush. Karate Endless is locked and stays as it was.',
  },
  {
    id: 'combat.modeDodgesV1', label: 'Versus, mixed, Showdown and Duel: a dodge goes the way it travels, roll, sidestep or step back (1) / one clip for all (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/combat/modeForms.ts MODE_DODGES_V1',
    hint: 'Built, off by default (owner, 2026-12-29) (lane/fight-moves). Pictures only: the distance, the time and the protection of a dodge stay as they are. Karate Endless is locked and stays as it was.',
  },
  {
    id: 'combat.strikeSyncV1', label: 'Horde, versus, mixed, Showdown and Duel: a blow is out, and points at the foe, when it lands (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/combat/strikeReads.ts STRIKE_SYNC_V1',
    hint: 'A repair (lane/fight-moves), pictures only. Before, the damage landed up to a third of a second before the fist or foot was out, the cross and the heavy pointed beside the foe, and Showdown and Duel played four clips for all strikes. Hits, damage and the moment control comes back do not change.',
  },
  {
    id: 'combat.faceFoeV1', label: 'Adventure strikes: a standing fighter turns to who it swings at, and a kept press goes to the foe the stick points at (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/adventure/combat/fightNotes.ts FACE_FOE_V1',
    hint: 'New feel, on (lane/fight-moves). Only without a hard lock. Off: a standing fighter hits whoever is beside it without turning, and a press kept inside a string always goes to the nearest foe. No damage or timing changes.',
  },
  {
    id: 'combat.hordeStandUp', label: 'Karate horde: an agent that comes back in a later wave stands at full height (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Combat',
    source: 'lib/babylon/combat/hordeReuse.ts HORDE_STAND_UP',
    hint: 'Looks only. Before, an agent whose body was used again fought waist-deep in the floor, because its knockdown had lowered its hips. 0 = as before.',
  },
  // ── field-perf (lane/field-perf, 2026-12-23): the other field and court modes back inside their phone rows ──
  {
    id: 'perf.fieldPhoneSet', label: 'Field modes on a phone: the still set drawn by a few merged meshes (1) / a mesh a piece (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Perf · field phone',
    source: 'lib/babylon/modes/fieldPhoneSet.ts FIELD_PHONE_SET',
    hint: 'The phone tier only. Penalty, tennis, tiebreak, baseball, derby, Aero Aces and Who Scene It draw their still set with a few meshes, one draw a look. In those and golf and volleyball the sky dome hidden behind the venue sky is not drawn, and the balls, landing marks and planes no longer re-draw every shadow in one frame. The same picture. 0 = as before.',
  },
  {
    id: 'perf.golfPhoneFx', label: 'Golf on a phone: no particles, the drawn shot line alone (1) / dots behind the ball too (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Perf · field phone',
    source: 'lib/babylon/modes/fieldPhoneFx.ts GOLF_PHONE_FX',
    hint: 'A small look cut, phones only: about 8 faint dots round the ball in flight and the sparks through a ring go. The drawn shot line stays. 0 = as before.',
  },
  {
    id: 'perf.fieldPhoneFx', label: 'Tiebreak and Aero Aces on a phone: particles held to their rows (1) / all of them (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Perf · field phone',
    source: 'lib/babylon/modes/fieldPhoneFx.ts FIELD_PHONE_FX',
    hint: 'A look cut, phones only. Aero Aces: no speed or boost streaks, sparks, dust or confetti. Tiebreak: a shorter ball trail and fewer sparks off a strike. 0 = as before.',
  },
  // ── grade-c (lane/grade-c, 2026-12-23): football's defence stops a runner who does nothing ──
  // quality wave 12 (pass 5, item 51's open line "the player card has no 3D look"). Its own group, so the pinned Progression group is as it was.
  {
    id: 'progress.playerCardFigure', label: 'Player card: a small drawn figure of the look (1) / swatches only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Progression · player card figure (wave 12)',
    source: 'lib/progress/playerCardFigure.ts PROGRESS_PLAYER_CARD_FIGURE',
    hint: 'Needs the player card on. A drawing made from the card look: skin tone, hair, top, shorts, shoes, headwear, number. Not the 3D body. Drawn on the device, never shared. Unseen.',
  },
  {
    id: 'football.idleDefence', label: 'Football: the defence reads a runner nobody is playing (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Football',
    source: 'lib/babylon/core/idleDefence.ts FOOTBALL_IDLE_DEFENCE',
    hint: 'After a play nobody touched, if still nobody touches anything, the front walks up in front of the runner before the ball comes out and stops him at the line. He still jogs by himself, and one steer, push or button sends the front back to its usual places, so nothing changes for somebody playing. 0 = a player who touches nothing scores on every drive.',
  },
  // ── play-fixes (lane/play-fixes, 2026-12-23): skateboarding, Velocity Kart and the carnival over a whole game on a phone ──
  {
    id: 'perf.playPhoneSet', label: 'Skate, kart and carnival on a phone: the still set drawn by a few merged meshes (1) / a mesh a piece (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Perf · play phone',
    source: 'lib/babylon/modes/playPhoneSet.ts PLAY_PHONE_SET',
    hint: 'The phone tier only. The skatepark, the kart course, the trick gauntlet and the fair between events are baked into a few meshes with one draw a look, and the board, the karts and the event balls no longer re-bake the shadow map. The same pieces, shadows and collisions; desktop is untouched. 0 = as before.',
  },
  {
    // lane/phone-cloth (2026-12-28)
    id: 'perf.courtPhoneSet', label: 'Picked courts on a phone: the trees, bulbs and towers drawn by a few merged meshes (1) / a mesh a piece (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Perf · play phone',
    source: 'lib/babylon/nexus/courtPhoneSet.ts COURT_PHONE_SET',
    hint: 'The phone tier only, in every basketball mode on Blossom Park, Canopy Court and Night Rooftop. The same pieces, colours, shadows and fades with one draw a colour instead of one a ball of blossom. Venice, Orbit and computers are untouched. 0 = as before.',
  },
  {
    id: 'perf.playPhoneFx', label: 'Skate, kart and carnival on a phone: no live particle, as their rows say (1) / all of them (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Perf · play phone',
    source: 'lib/babylon/modes/playPhoneFx.ts PLAY_PHONE_FX',
    hint: 'A look cut, phones only: no grind sparks, speed or boost streaks, exhaust or confetti (up to 429 live in skate, 330 in the kart, 1524 at the carnival trophy today). 0 = as before.',
  },
  // ── play-fixes-b (lane/play-fixes-b, 2026-12-24): the soccer keeper saves what crosses his hands ──
  {
    id: 'soccer.keeperFullPath', label: 'Soccer: the keeper off his line saves along the whole path of the ball (1) / only where it ends each frame (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Soccer',
    source: 'lib/babylon/modes/precisionModes.ts KEEPER_FULL_PATH',
    hint: 'The breakaway. At 0 most shots he reads and gets to go through him, because the save is asked once a frame. At 1 it is asked at every step of the flight. His reach, speed, reads and timing are the same, so scoring is harder. Goals off random seeded shots 47 to 39 in 100; a player who puts it where he is not scores as before. 0 = as before.',
  },
  {
    id: 'art.tintedPlacesOwn', label: 'Scenery placed both plain and tinted stands where it was put (1) / the tinted copies are drawn at the plain ones places (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · venues',
    source: 'lib/babylon/visual/VenueProps.ts TINTED_PLACES_OWN',
    hint: 'Aero Aces canyon, glacier and volcano: 390 rocks and pines along the edges of the course that were never drawn, let into the slopes they stand on. Also a Nexus Studio place that tints a kit model its venue already has. Read when the mode loads. 0 = as before.',
  },
  {
    id: 'art.scenerySeat', label: 'Aero Aces scenery stands on ground it could stand on (1) / wherever it was put, walls too (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · venues',
    source: 'lib/babylon/racing/aeroScenery.ts SCENERY_SEAT',
    hint: 'Every rock, tree, lamp and gate pylon on the five courses. A piece on ground too steep for it slides to the nearest gentle ground (the foot of the wall, a ledge, the rim), rocks lie to their slope, trees stand upright, and all are let in to their base. The same for every player. Read when the course loads. 0 = as before.',
  },
  {
    id: 'art.dressPlacesOwn', label: 'The Adventure: each world draws its own grass, rocks and trees (1) / a model two worlds use is drawn at one of them only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · venues',
    source: 'lib/babylon/adventure/world/dress.ts DRESS_PLACES_OWN',
    hint: 'The worlds shared one shape a model, and the engine keeps the places on the shape. At 1 each world has its own. Read when the props load, a second into play. 0 = as before.',
  },
  // ── br-online (lane/br-online, 2026-12-24): the battle royale with friends ──
  {
    id: 'net.brOnline', label: 'Online: the battle royale with up to six people, bots for the rest (1) / offline only (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Online play',
    source: 'lib/net/br/knobs.ts NET_BR_ONLINE',
    hint: 'Ships 0. It needs the game server updated (docs/BR-ONLINE.md) and a test on real devices. 1 = Start together offers it, and its page has a party button and a pickup game for verified adults. Overrides here are off in online runs: turn it on in the code.',
  },
  // ── one-look (lane/one-look, 2026-12-24): one look standard every mode is held to (docs/ONE-LOOK.md) ──
  {
    id: 'look.oneLook', label: 'One look: off (0) / the eleven modes it is proven on (1) / every mode, to preview it (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/oneLook.ts ONE_LOOK',
    hint: 'One standard for the whole picture: light with a direction, a sky that belongs to the place, no large surface left one flat colour, and people and props that stand on the ground on a phone too. Skateboarding, Karate Versus, the Dunk and the Dunk Duel already have their look and never change. Set it before a game loads. 0 = every mode as before.',
  },
  // ── court hours and beds (owner 2026-12-25): each picked hoops court lit by its own hour, with its own sound under the crowd ──
  {
    id: 'court.ownLight', label: 'Each picked court lit by its own hour (1) / the golden hour on every court (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Courts · hour and sound',
    source: 'lib/babylon/scene/courtHours.ts COURT_OWN_LIGHT',
    hint: '1v1, 3v3 and 3-Point on Blossom Park, Orbit, the Canopy Court and the Night Rooftop: the sun, the sky fill, the grade, the rim light on the players and what the end of a game does belong to the place (the rooftop is a floodlit night that deepens, Orbit does not change). Venice keeps its sunset. Numbers on lights that are already there: no draw, mesh or texture is added. Tuned on frozen frames until no readability number fell more than 2 % against the golden hour; nobody has judged it by eye. Set it before a game loads. 0 = as before.',
  },
  {
    id: 'court.ownSound', label: 'Each court has its own sound under the crowd (1) / the crowd alone (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Courts · hour and sound',
    source: 'lib/babylon/audio/court/courtBed.ts COURT_OWN_SOUND',
    hint: '1v1 and 3v3: waves and gulls at Venice, birds and leaves at Blossom Park and the Canopy Court, a low hum in Orbit, wind and the low rumble of the city on the Night Rooftop. Made on the device, no recordings. It plays through the SFX level, ducks under every voice and is silent when the crowd bed is. Set it before a game loads. 0 = as before.',
  },
  {
    id: 'court.ownSoundLevel', label: 'The sound of each court: how loud (× the table)', def: 1, min: 0, max: 1.5, step: 0.05, unit: '×', group: 'Courts · hour and sound',
    source: 'lib/babylon/audio/court/courtBed.ts COURT_OWN_SOUND_LEVEL',
    hint: 'Multiplies every layer of the sound of the court (wind, waves, birds, gulls, hum). 1 = the first values, which nobody has listened to yet. 0 = silent. Read when a game loads.',
  },
  // ── court-look (owner 2026-12-26: "Should each basketball court get its own floor color, and should Night Rooftop get darker?" -> "Yes to both") ──
  {
    id: 'court.ownFloor', label: 'Each picked court has its own floor colours (1) / one blue floor on every court (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Courts · look',
    source: 'lib/babylon/nexus/courtPaint.ts COURT_OWN_FLOOR',
    hint: 'Blossom Park, Orbit, the Canopy Court and the Night Rooftop, in every basketball mode: the floor, the paint area, the lines, the border and the kerb take the colours of the place. The same canvas is painted, so no draw, mesh or texture is added. Blossom Park also gives the ring of the player a dark edge. Venice keeps its blue. Read when a game loads. On since 2026-12-27 (owner: I like them. Turn it on). 0 = as before.',
  },
  {
    id: 'court.rooftopNight', label: 'Night Rooftop: a real night under its own lamps (1) / the lilac evening it was (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Courts · look',
    source: 'lib/babylon/nexus/rooftopNight.ts ROOFTOP_NIGHT',
    hint: 'The sky, the roof and the walls go dark; the light on the players and the ball keeps its strength. Four lamp heads stand behind the hoop and their light lies in a pool on the court. The rooftop also takes its own dark floor, whatever court.ownFloor says. In the Dunk it replaces the beach light the rooftop had there. Read when a game loads. On since 2026-12-27 (owner: I like them. Turn it on). 0 = as before.',
  },
  // ── five-on-five (slice 1, 2026-12-25): 5-on-5 full court, online first. Foundations only; nothing reads this yet ──
  {
    id: 'hoops.fiveOn', label: '5-on-5 full court: off (0) / the mode may mount, once it is built (1)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · 5-on-5',
    source: 'lib/babylon/hoops/fullcourt/knobs.ts FIVE_ON',
    hint: 'Ships 0. Slice 1 built the full-court rules, the five roles, ten seats and a headless ten-AI game (docs/FIVE-ON-FIVE-PLAN.md); there is no playable mode yet, so 1 changes nothing today. Ten humans online also needs the game server updated and switched on, which is the owner\u2019s to do.',
  },
  // ── five-on-five, the AI's three (owner, decision card 2026-12-26): "an open three by a pro-level AI goes in about 40%" ──
  {
    id: 'hoops.fiveThreeProPct', label: '5-on-5: an open three by a PRO-level AI goes in this often', def: 0.4, min: 0.2, max: 0.6, step: 0.01, unit: '', group: 'Hoops · 5-on-5',
    source: 'lib/babylon/hoops/fullcourt/threes.ts FIVE_THREE_PRO_OPEN',
    hint: 'A first value for the owner to feel (0.4 = 40%). Only 5-on-5 reads it, and 5-on-5 has no playable mode yet, so today it moves the headless ten-AI game only (scripts/probes/five/five-sim.mts). A contested three goes in less, by the shared shot model\u2019s own falloff. ROOKIE (30%) and ELITE (45%) are fixed beside it and are assumptions. Twos, and 1v1 / 3v3, are untouched.',
  },
  // ── the clothes-and-Closet pass (owner decision card 2026-12-26: whole outfits; docs/OUTFITS.md) ──
  {
    id: 'closet.outfits', label: 'Closet: whole outfits by style family (1) / item lists only, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Closet · outfits',
    source: 'lib/outfits/switches.ts CLOSET_OUTFITS',
    hint: 'The Wearables tab opens with outfit cards (pro athletic, adventurer, fighter, streetwear), each a whole set with its own colours and trim. The four first sets are built in code and stand in for tailored art (docs/OUTFITS.md). The item lists stay underneath. 0 = the item lists only.',
  },
  {
    id: 'closet.wearEarned', label: 'Closet: looks you earned are listed so you can wear them (1) / store items only (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Closet · outfits',
    source: 'lib/outfits/switches.ts CLOSET_WEAR_EARNED',
    hint: 'A season, chapter, Training Kit, friends or Lab Credits look you own shows beside the store items of its slot with a Wear button. Earned looks are never priced. A look whose name draws nothing yet (a trail, an aura) is listed as "not wearable yet". 0 = store items only: an earned look could be owned and never put on.',
  },
  {
    id: 'closet.stageV2', label: 'Closet stage: soft shadow under the feet and the fabric light (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Closet · outfits',
    source: 'lib/outfits/switches.ts CLOSET_STAGE_V2',
    hint: 'A soft dark patch under the feet on the plinth (one more draw), a warmer and lower key light, a neutral fill and a softer cyan back light, so cloth shows its colour and form. Read when the Closet opens. 0 = the stage as before.',
  },
  {
    id: 'closet.outfitSwing', label: 'Outfits: coat tails and sashes swing on their own chains (1) / left off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Closet · outfits',
    source: 'lib/outfits/switches.ts CLOSET_OUTFIT_SWING',
    hint: 'An outfit that has swinging pieces (the coat set\'s tails, the wrap set\'s sash ends) puts them on when you wear it. Each is a bendable piece on its own short chain; the 22-bone body is not changed. Applies the next time you put the outfit on. 0 = those pieces are left off.',
  },
  {
    id: 'closet.tailored', label: 'Outfits: draw the tailored file where an outfit has one (1) / the code-built stand-in (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Closet · outfits',
    source: 'lib/outfits/switches.ts CLOSET_TAILORED',
    hint: 'An outfit with a tailored file (cut in Blender by scripts/avatar/outfits, docs/OUTFITS.md) is drawn from that file: real thickness, collar, belts, boots, baked cloth maps. The code-built pieces show until the file has loaded and if it does not load. Only an outfit asks for it, and outfits are behind closet.outfits. 0 = the code-built stand-in.',
  },
  // ── the exercise library against the anatomy bar, slice 1 (owner decision card 2026-12-26; docs/LIBRARY-VS-BAR.md) ──
  {
    id: 'library.musclesLit', label: 'Exercise demo: the working muscles lit on your athlete while it moves (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Library · demo',
    source: 'lib/library/musclesLit.ts LIBRARY_MUSCLES_LIT',
    hint: 'On the Demo tab the main muscles of the exercise are lit strongly and the others softly, on the skin and on the clothes over them, with a Muscles switch and a legend that names each one. One colour (crimson), no extra draw and no texture. Zones are areas of the body, not muscle shapes. Read when an exercise opens. 0 = the demo as before: nothing is loaded or drawn for it.',
  },
  // ── the foot planter and a body on the floor (owner 2026-12-26: "Yes make both fixes.."; docs/LIBRARY-VS-BAR.md class D) ──
  {
    id: 'anim.plantDownOff', label: 'Foot plant: a kneeling or lying leg is not planted, exercise library only (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Anim · floor',
    source: 'lib/babylon/anim/FootPlanting.ts PLANT_DOWN_OFF_ON',
    hint: 'With 1, on the exercise library stage a leg whose knee is on the floor holds no foot plant, so floor flows are not dragged. Game modes are not touched either way.',
  },
  // ── lane/workout-moves (2026-12-28): what the hands hold in an exercise demo ──
  {
    id: 'library.heldGear', label: 'Exercise demo: the bar, dumbbells or kettlebells drawn in the hands (1) / hands closed on nothing, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Library · demo',
    source: 'lib/library/heldGearKnob.ts HELD_GEAR_ON',
    hint: 'With 1, a lift shows what the exercise itself lists: a barbell, two dumbbells, a kettlebell or a cable handle, plain and our own, carried by the closed hands. An exercise that lists none of them, or whose own weight the loop cannot show (a rope, one bell in both hands), draws nothing. The hands close round it either way. Read when an exercise opens.',
  },
  {
    id: 'ui.closetBuilderTabs', label: 'Closet builder: ten builder tabs (1) / today’s Closet tabs (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/ui/closetBuilderTabs.ts CLOSET_BUILDER_TABS',
    hint: '1 = the Closet builder shows Body, Hairstyle, Eyebrow, Ear, Eyes, Pupils, Nose, Mouth & Jaw, Features and Voice, with Parts, Paint, Clothing, Wearables and Card Skins still reachable. 0 = today’s Closet, unchanged.',
  },
  {
    id: 'ui.closetFaceMorphs', label: 'Closet builder: face presets on the 3D body and the coach hairstyle (1) / today’s face and hair (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/faceMorphSwitch.ts CLOSET_FACE_MORPHS',
    hint: '1 = the nose, mouth, brow and eye-shape presets change the 3D builder body, and the builder offers the coach hairstyle. The kit bodies load copies that carry the coach body\'s face morphs. 0 = today’s builder bodies and hair, unchanged.',
  },
  {
    id: 'ui.heightSilhouette', label: 'Body height and athletic silhouette (1) / today’s body size (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/heightSilhouetteSwitch.ts HEIGHT_SILHOUETTE',
    hint: '1 = the coach body stands at 1.91 m in the Closet preview and casual modes, the builder stands at the height the Height control chooses, in metres, and the builder bodies take athletic shoulder, arm and leg proportions. Ranked and standard-frame modes stay at 1.0. 0 = today’s bodies, unchanged.',
  },
  {
    id: 'ui.clothingFabric', label: 'Fabric on the kit and coach garments (1) / today’s garments (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/clothingFabricSwitch.ts CLOTHING_FABRIC',
    hint: '1 = the builder kit tops and shorts, the kit garment sets, the baseball and football tops, and the coach garments load copies with fabric weave, seams and folds. 0 = today’s garments, unchanged.',
  },
  {
    id: 'ui.phoneFullBodies', label: 'Phones load the full fabric and face files (1) / the light files (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/clothingFabricSwitch.ts PHONE_FULL_BODIES',
    hint: '0 = a phone keeps the light body files: no fabric copies, and in a match the bigger face file only for a look that uses it. 1 = the same files as a computer, about 150 MB more picture memory in a match.',
  },
  {
    id: 'ui.skinTrue', label: 'The skin a player picks is the skin the body has (1) / the match of before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/closet/skinColour.ts SKIN_TRUE',
    hint: 'At 0 the deep and middle skins come out lighter than the swatch and the four lightest nearly alike. At 1 the middle of the skin is the swatch; the four deepest stay a little over it, or the face would go dark. The finished bodies wear the same. The Physics Arena and Karate Endless keep the match of before. A look saved in the new builder has this already.',
  },
  {
    id: 'ui.skinLight', label: 'Light through the skin: the same red on every skin (0) / in the skin’s own colour (1) / less only on skins deeper than the starting one (2)', def: 1, min: 0, max: 2, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/skinLight.ts SKIN_LIGHT',
    hint: 'What makes the deepest skins look red-brown on a court. 1 comes closest to the picked colour and also darkens the starting skin; 2 leaves the starting skin and every lighter one alone. Best with the picked skin switch on. The Physics Arena and Karate Endless keep 0.',
  },
  {
    id: 'ui.skinSoft', label: 'Skin on the body: the swatch’s own orange (0) / natural brown (1)', def: 1, min: 0, max: 1.4, step: 0.05, unit: '×', group: 'Look',
    source: 'lib/closet/skinColour.ts SKIN_SOFT',
    hint: 'The middle tones read as paint under a low sun or a lamp. This takes colour strength out of them, on the body only: the swatches stay as they are, and so does how light each tone is. With the picked skin switch on.',
  },
  {
    id: 'ui.skinForm', label: 'Light on a deep face in the dark: none (0) / a little (1)', def: 1, min: 0, max: 3, step: 0.1, unit: '×', group: 'Look',
    source: 'lib/babylon/core/skinForm.ts SKIN_FORM',
    hint: 'A soft light from above and beside the camera on the four deepest skins and a little on the fifth, so cheek, brow, nose and jaw are seen at night. The skin stays as deep. Where the place itself lights the skin it steps back. The coach and the opponents with a deep skin get the same. With the picked skin switch on.',
  },
  {
    id: 'ui.skinOthers', label: 'The coach, the opponents and the story’s people: the player’s new skin (1) / the skin of before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/skinOthers.ts SKIN_OTHERS',
    hint: 'The light through their skin and its glow take the skin’s own colour, so a deep skin is no longer lifted to red-brown or gray. The onlookers, the characters of a Studio game, the Physics Arena and Karate Endless keep the skin of before. Read when a body arrives.',
  },
  {
    id: 'ui.phoneLight', label: 'The soft shading on phones too (1) / phones keep today’s light (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/phoneLight.ts PHONE_LIGHT',
    hint: 'Waits for a try on a real phone. The emulated phone shows no cost in the game’s script; what it costs the graphics chip only a real phone can tell. To try it on your own phone for one visit, open a game with ?playtest=1&phonelight=1 at the end of its address. Needs the soft shading switch on.',
  },
  {
    id: 'ui.stylizedShading', label: 'Soft skin, hair highlights and matte fabric shading (1) / today’s shading (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/stylizedShadingSwitch.ts STYLIZED_SHADING',
    hint: '1 = smooth soft shadows on skin, soft highlights on hair, matte cloth without plastic shine, and subtle rim light for clean background separation on builder bodies, never the coach: his scan keeps its own colours. Computers only: phones have their own switch (ui.phoneLight). 0 = today’s shading, unchanged.',
  },
  {
    id: 'ui.cleanRigging', label: 'Clean ball-in-hand, grounded feet and steady joints (1) / today’s rigging (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/cleanRiggingSwitch.ts CLEAN_RIGGING',
    hint: '1 = keeps the left hand cleanly on the basketball without clipping through it, keeps feet at or above the floor on standing, running and jump clips, and keeps shoulders, elbows, hips and knees holding clean shape in motion. 0 = today’s rigging, unchanged.',
  },
  {
    id: 'ui.anatomicalSculpt', label: 'Muscle and body detail on the coach and the crowd (1) / today’s bodies (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/anatomicalSculptSwitch.ts ANATOMICAL_SCULPT',
    hint: '1 = the coach’s body and the crowd get baked muscle, tendon and collar detail, on computers. A player’s own body does not change (the finished bodies replace it), and phones keep their light files. 0 = today’s bodies, unchanged.',
  },
  {
    id: 'ui.muscleDeformation', label: 'Joint and muscle volume in motion (1) / today’s motion (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/core/muscleDeformationSwitch.ts MUSCLE_DEFORMATION',
    hint: '1 = keeps shoulders, arms, thighs and calves holding natural shape through overhead reaches, squats, sprints and swings across player, coach and crowd bodies. 0 = today’s motion, unchanged.',
  },
  // quality wave 15 (pass 6, item 62: personal records on the Athlete Brain). Its own group, so the pinned Mirror & coaching loop group is as it was.
  {
    id: 'athleteBrain.records', label: 'Athlete Brain: also show the bests in the kept sets and the workout log (1) / the brain as it was (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Mirror & coaching loop · brain records (wave 15)',
    source: 'lib/mirror-loop/brainPrs.ts MIRROR_LOOP_BRAIN_RECORDS',
    hint: 'Needs the Athlete Brain on. Best kept set per Mirror movement, longest session per workout area, most sessions in a week. Each is linked only to the saved record that set it. Nothing new is stored or sent. Unseen.',
  },
  {
    id: 'combat.bars', group: 'Combat · bars and supers', label: 'Clear combat bars and nearby foe bars (off by default)',
    min: 0, max: 1, step: 1, def: 0, unit: '',
    source: 'lib/babylon/adventure/combat/barsTuning.ts COMBAT_BARS_ON',
    hint: '1 = adds a thin stamina bar under Heart, relabels Magic, shows untouched foes within 20 m up to 12 bars, and turns the locked target readout into a bar. 0 = today’s HUD, unchanged.',
  },
  {
    id: 'combat.react', group: 'Combat · bars and supers', label: 'Per-hit sparks, stagger rings and knockdown reactions (off by default)',
    min: 0, max: 1, step: 1, def: 0, unit: '',
    source: 'lib/babylon/adventure/combat/barsTuning.ts COMBAT_REACT_ON',
    hint: '1 = distinct light, heavy, launch and guard-break geometric sparks and rings plus live stagger and knockdown cues. 0 = today’s hit sparks, unchanged.',
  },
  {
    id: 'combat.lockHud', group: 'Combat · bars and supers', label: 'Lock-on distance, combo counter and perfect-block chime (off by default)',
    min: 0, max: 1, step: 1, def: 0, unit: '',
    source: 'lib/babylon/adventure/combat/barsTuning.ts COMBAT_LOCK_HUD_ON',
    hint: '1 = adds lock bracket ticks, distance readout, combo hit counter, capped hit popups and a perfect-block chime. 0 = today’s lock ring, unchanged.',
  },
  {
    id: 'combat.brIslandEdge', group: 'Combat · bars and supers', label: 'Adventure battle royale: nobody can jump or be knocked off the island (1) / one jump over the rim was a fall without end (0)',
    min: 0, max: 1, step: 1, def: 1, unit: '',
    source: 'lib/babylon/adventure/br/edge.ts BR_ISLAND_EDGE',
    hint: 'A repair. The rim, the walls and flight are as before, and the rim can still be climbed and stood on; past it there is no ground, and nobody goes there now. Read when a match starts.',
  },
  {
    id: 'combat.lockRingLow', group: 'Combat · bars and supers', label: 'Lock ring lies under the foe (1) / hangs in front of it, over a small one or a flyer its face (0)',
    min: 0, max: 1, step: 1, def: 1, unit: '',
    source: 'lib/babylon/adventure/host/lockRing.ts COMBAT_LOCK_RING_LOW',
    hint: '1 = the ring that marks a locked foe lies flat round its feet, or just below one in the air, as wide as its body. A lock on a weak point keeps the ring where it was, on the point. What the lock picks and where blows go is unchanged.',
  },
  {
    id: 'combat.energy', group: 'Combat · bars and supers', label: 'Drive meter and Guard plus Heavy tier moves (off by default)',
    min: 0, max: 1, step: 1, def: 0, unit: '',
    source: 'lib/babylon/adventure/combat/barsTuning.ts COMBAT_ENERGY_ON',
    hint: '1 = enables the 3-segment Drive meter and Guard plus Heavy Special, Finisher and Ultimate tiers when Clear combat bars is on. 0 = today’s supers, unchanged.',
  },
  {
    id: 'combat.cutins', group: 'Combat · bars and supers', label: 'Tier move camera push-in fallback (off by default)',
    min: 0, max: 1, step: 1, def: 0, unit: '',
    source: 'lib/babylon/adventure/combat/barsTuning.ts COMBAT_CUTINS_ON',
    hint: '1 = frames Special, Finisher and Ultimate hits with a short in-engine camera push-in when Drive is on; steady banner in reduced motion. 0 = no push-in.',
  },
  {
    id: 'combat.koBurst', group: 'Combat · bars and supers', label: 'Light-burst KO dissolve and stagger aura pop (on, 0 = as before)',
    min: 0, max: 1, step: 1, def: 1, unit: '',
    source: 'lib/babylon/adventure/combat/barsTuning.ts COMBAT_KO_BURST_ON',
    hint: '1 = dissolves KO’d foes in rising starlight motes within 0.6 s instead of leaving bodies on the floor, and pops a brief stagger aura on poise break. 0 = today’s KO tip.',
  },
  // ── the real PRQ (owner 2026-12-27): six ratings from body results, compared with your age and sex ──
  {
    id: 'prq.realOn', group: 'PRQ · the real rating', label: 'PRQ from real body results: off, the old PRQ (0) / on (1)',
    min: 0, max: 1, step: 1, def: 1, unit: '',
    source: 'lib/prq-real/shipped.ts PRQ_REAL_ON',
    hint: '1 = no game reads or prints the old PRQ, which starts from random numbers: everyone plays at READY, speed 1.0 (docs/PRQ-REAL-PLAN.md section 7). This panel reaches games only; the body rating page follows the shipped number.',
  },
  {
    id: 'prq.coachSignals', group: 'PRQ · the real rating', label: 'Test news for coaches, what to do next, card colour from games: off (0) / on (1)',
    min: 0, max: 1, step: 1, def: 1, unit: '',
    source: 'lib/prq-real/shipped.ts PRQ_COACH_SIGNALS',
    hint: '1 = the coach board says what a test did since the last one, what is due and whose week is done, only for athletes who share; the Profile names one next step; a card colour stops reading the old PRQ. Pages follow the shipped number, not this panel.',
  },
  {
    id: 'prq.casualOn', group: 'PRQ · the real rating', label: 'Real body results nudge casual hoops: off, as today (0) / on (1)',
    min: 0, max: 1, step: 1, def: 0, unit: '',
    source: 'lib/prq-real/casual.ts PRQ_CASUAL_ON',
    hint: '1 = a Jump, Speed, Agility or Strength rating over 75 raises finishing, speed or defense a little in 1v1 and 3v3. Never lowers anything. Never in ranked, staked, arena, challenge, online or party runs.',
  },
  {
    id: 'prq.casualPoints', group: 'PRQ · the real rating', label: 'Casual nudge: builder points a 99 adds',
    min: 0, max: 20, step: 1, def: 10, unit: 'pts',
    source: 'lib/prq-real/casual.ts PRQ_CASUAL_POINTS',
    hint: 'Needs the switch above at 1. 75 and under add nothing, 99 adds all of it. 10 points is a quarter of the way from 50 to 90, so a quarter of each band.',
  },
  {
    id: 'hoops.handChangeSmoothOn', label: 'Smooth carry-led hand changes (1) / today (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · quality phase 4',
    source: 'lib/babylon/hoops/phase4Switches.ts HAND_CHANGE_SMOOTH_ON',
    hint: '1 = ball crosses first with old arm following and new arm meeting, arm turn capped at 25 deg per frame. 0 = unchanged.',
  },
  {
    id: 'hoops.contactReactVariedOn', label: 'Varied direction contact reactions (1) / single clip (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · quality phase 4',
    source: 'lib/babylon/hoops/phase4Switches.ts CONTACT_REACT_VARIED_ON',
    hint: '1 = front, left and right upper-body additive contact reactions with forearm turn capped at 25 deg per frame. 0 = unchanged.',
  },
  {
    id: 'hoops.swatLiveBoardOn', label: 'Swats go straight to live rebound (1) / 900 ms pause (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · quality phase 4',
    source: 'lib/babylon/hoops/phase4Switches.ts SWAT_LIVE_BOARD_ON',
    hint: '1 = swats in 1v1 and 3v3 start the live rebound immediately on the swat frame. 0 = unchanged 900 ms delay.',
  },
  {
    id: 'hoops.threePtSkillShotOn', label: 'Three-point contest skill shot rule (1) / rim draw (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · quality phase 4',
    source: 'lib/babylon/hoops/phase4Switches.ts THREE_PT_SKILL_SHOT_ON',
    hint: '1 = inside the green makes and outside misses with no dice draw in the three-point contest. 0 = unchanged.',
  },
  {
    id: 'hoops.rimNetFeelOn', label: 'Distinct rim, backboard and net response (1) / today (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · quality phase 4',
    source: 'lib/babylon/hoops/phase4Switches.ts RIM_NET_FEEL_ON',
    hint: '1 = distinct swish, rim-in, rim-out and glass visual and audio responses. 0 = unchanged.',
  },
  {
    id: 'hoops.shotBodyFeelOn', label: 'Aligned release frame and planted feet in 1v1 and 3v3 (1) / today (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Hoops · quality phase 4',
    source: 'lib/babylon/hoops/phase4Switches.ts SHOT_BODY_FEEL_ON',
    hint: '1 = aligns ball release with clip release frame and limits planted-foot slide in 1v1 and 3v3. 0 = unchanged.',
  },
  // lane/fel-quality-phase5 (2026-12-25): ships 0 = exactly as before; turning it on is the owner call
  {
    id: 'look.p5KeyLight', label: 'Phase 5 key light per time of day (0 off / 1 on)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/phase5KeyLight.ts P5_KEY_LIGHT',
    hint: 'One clear key light direction per time of day on uncovered modes. 0 = today.',
  },
  // lane/fel-quality-phase5 (2026-12-25): ships 0 = exactly as before; turning it on is the owner call
  {
    id: 'look.p5ContactGround', label: 'Phase 5 grounded contact shadows (0 off / 1 on)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/visual/phase5ContactGround.ts P5_CONTACT_GROUND',
    hint: 'Contact grounding discs under props, NPCs and ungrounded bodies. 0 = today.',
  },
  // lane/fel-quality-phase5 (2026-12-25): ships 0 = exactly as before; turning it on is the owner call
  {
    id: 'look.p5SkyHaze', label: 'Phase 5 cohesive skies and distance haze (0 off / 1 on)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/phase5SkyHaze.ts P5_SKY_HAZE',
    hint: 'Procedural dojo sky band, distance haze and procedural palms on allowed modes. 0 = today.',
  },
  // lane/fel-quality-phase5 (2026-12-25): ships 0 = exactly as before; turning it on is the owner call
  {
    id: 'look.p5CourtSurfaces', label: 'Phase 5 court and floor surfaces (0 off / 1 on)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/visual/phase5CourtSurfaces.ts P5_COURT_SURFACES',
    hint: 'Dojo planks and plaster, world surface roughness and seeded graffiti. 0 = today.',
  },
  // lane/fel-quality-phase5 (2026-12-25): ships 0 = exactly as before; turning it on is the owner call
  {
    id: 'look.p5NightArena', label: 'Phase 5 night arena lighting (0 off / 1 on)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look',
    source: 'lib/babylon/scene/phase5NightArena.ts P5_NIGHT_ARENA',
    hint: 'Floodlight floor pools, soft floor sheen and cyan backboard edge at night. 0 = today.',
  },
  // lane/fel-quality-phase5 (2026-12-25): ships 0 = exactly as before; turning it on is the owner call
  {
    id: 'venue.p5LivingArena', label: 'Phase 5 living arenas (0 off / 1 on)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Venue',
    source: 'lib/babylon/visual/phase5LivingArena.ts P5_LIVING_ARENA',
    hint: 'Benches, chain-link fences, plain signage and non-blocking crowd seats on non-Venice arenas. 0 = today.',
  },
  // lane/fel-quality-phase5 (2026-12-25): ships 0 = exactly as before; turning it on is the owner call
  {
    id: 'city.p5CrossroadsDress', label: 'Phase 5 Crossroads Court dressing (0 off / 1 on)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'City',
    source: 'lib/adventure/city/phase5CrossroadsDress.ts P5_CROSSROADS_DRESS',
    hint: 'Facade atlas, lit windows, street kit, tapered lamps and square dressing in Crossroads Court. 0 = today.',
  },
  // ── FEL Quality Phase 6 Audio (#31–#36, all default OFF = 0) ──
  {
    id: 'audio.p6PlantWeight', label: 'Phase 6 audio: plant and takeoff footstep weight on wood and asphalt (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sound',
    source: 'lib/babylon/audio/phase6/plantWeightSfx.ts P6_PLANT_WEIGHT',
    hint: 'Procedural wood and asphalt footstep weight with 4 anti-repeat variations, grade modifiers, and 90 ms cooldown. Non-dunk, non-Karate-Endless modes only. 0 = off.',
  },
  {
    id: 'audio.p6CutSqueaks', label: 'Phase 6 audio: sneaker squeaks tied to cuts, stops, and pivots (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sound',
    source: 'lib/babylon/audio/phase6/cutSqueakSfx.ts P6_CUT_SQUEAKS',
    hint: 'Strict zero-squeak deadzone while standing or walking; fires dual-formant squeak only on lateral cuts, hard stops, and pivots with 280 ms cooldown. 0 = off.',
  },
  {
    id: 'audio.p6RimNetSfx', label: 'Phase 6 audio: distinct swish, rim-in, rim-out, and backboard sounds (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Sound',
    source: 'lib/babylon/audio/phase6/rimNetSfx.ts P6_RIM_NET_SFX',
    hint: 'Maps each hoop touch to one of four procedural signatures (swish, rim-in, rim-out, backboard) with bounce damping and 45 ms dedup. 0 = off.',
  },
  {
    id: 'audio.p6CombatLayers', label: 'Phase 6 audio: layered combat impacts and telegraph release cue (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sound',
    source: 'lib/babylon/audio/phase6/combatImpactSfx.ts P6_COMBAT_LAYERS',
    hint: 'Five clean-combat procedural impact stacks (light, heavy, launch, parry, guard break) synced to hit-stop plus stereo telegraph cue. 0 = off.',
  },
  {
    id: 'audio.p6CrowdMusicDyn', label: 'Phase 6 audio: smooth crowd swell and hysteresis dynamic music (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sound',
    source: 'lib/babylon/audio/phase6/crowdMusicDyn.ts P6_CROWD_MUSIC_DYN',
    hint: 'Replaces stepped crowd bed jumps with smooth setTargetAtTime ramps and calm/intense music state machine with hysteresis. 0 = off.',
  },
  {
    id: 'audio.p6MixPhoneOrder', label: 'Phase 6 audio: mix hierarchy, phone translation, and quiet UI bus (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Sound',
    source: 'lib/babylon/audio/phase6/mixPhoneOrder.ts P6_MIX_PHONE_ORDER',
    hint: 'Enforces voice over sfx over music/crowd over quiet UI bus, -1.2 dB brickwall limiter ceiling, and 3 to 6 dB impact ducking. 0 = off.',
  },
  // ── FEL Quality Phase 7 UI/UX (#37–#42, all default OFF = 0) ──
  {
    id: 'ui.p7PurpleGlass', label: 'Phase 7 UI: purple frosted glass menus, shelf, profile, and coach dashboard (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'UI · Phase 7',
    source: 'lib/ui/phase7/switches.ts P7_PURPLE_GLASS',
    hint: 'Applies smoked dark glass panels and purple accent to menus, shelf, profile, and coach dashboard only. In-arena HUD stays cyan and gold. 0 = off.',
  },
  {
    id: 'ui.p7ReadableFloor', label: 'Phase 7 UI: readable text and tap target floor on splash, Arena, Studio, and Mirror (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'UI · Phase 7',
    source: 'lib/ui/phase7/switches.ts P7_READABLE_FLOOR',
    hint: 'Enforces 14 px body, 12 px label, 4.5:1 contrast, and 24 px tap target floor on non-dunk splash, Arena, Studio, and Mirror. 0 = off.',
  },
  {
    id: 'ui.p7First60Onboarding', label: 'Phase 7 UI: signed-out free game shelf and Season Pass below games (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'UI · Phase 7',
    source: 'lib/ui/phase7/switches.ts P7_FIRST60_ONBOARDING',
    hint: 'Opens a free Guest Play Shelf on signed-out /play, links 404 recovery to free games, and places Season Pass below games. 0 = off.',
  },
  {
    id: 'ui.p7PlainWords', label: 'Phase 7 UI: plain everyday words for duels, Lab Credits, and game families (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'UI · Phase 7',
    source: 'lib/ui/phase7/switches.ts P7_PLAIN_WORDS',
    hint: 'Replaces stake, pot, forfeit, and bare LC with entry, prize, no-show win, Lab Credits, and plain family descriptions. 0 = off.',
  },
  // quality pass 9 rows (keep this line)
  // quality pass 9 (plan Phase 2, Characters and the avatar builder: the builder tabs, heights and rig fixes). All three 0: nobody has seen this build; 0 is the app as before.
  {
    id: 'chars.builderTabs', label: 'Studio: one tool row on every tab with Undo, Redo and Reset this tab, plain words, height in words (1) / the Studio as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Characters · quality pass 9',
    source: 'lib/creator/look/studio/tabGuide.ts CHARS_BUILDER_TABS',
    hint: 'A reset is one undo step. Face options with no 3D shape yet move under one heading that says so. Unseen: check it on a phone.',
  },
  {
    id: 'chars.heightOneSource', label: 'Height: the hoops playing height replaces the Closet height on the drawn body (1) / they multiply, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Characters · quality pass 9',
    source: 'lib/babylon/core/drawnHeight.ts CHARS_HEIGHT_ONE_SOURCE',
    hint: 'Venice only so far. At 0 a 104 percent Closet body at the tallest playing height is drawn at 108 percent. Drawing only: reach is not read there.',
  },
  {
    id: 'chars.rigSafeFit', label: 'Rig: no unmeasured headband on a body whose head joint is misplaced (1) / the reference hoop shows meanwhile, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Characters · quality pass 9',
    source: 'lib/babylon/core/rigSanity.ts CHARS_RIG_SAFE_FIT',
    hint: 'Ten of the 24 rivals have the head joint at or under the neck joint. The joints need Blender; this only hides a band until it is measured.',
  },
  // quality pass 21 rows (keep this line)
  // quality pass 21 (audit Phase 14: live tournaments and spectator arenas). Both switches ship 0: nothing was seen or played; 0 is the app as before. Neither opens a way to reach another person, and nothing is paid, won or staked.
  {
    id: 'tourney.solo', label: 'Tournaments: the solo tournament card on Train, the draw, and the end card counting a bracket game (1) / no tournaments (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Tournaments · quality pass 21',
    source: 'lib/tournaments/switches.ts TOURNEY_SOLO',
    hint: 'Audit Phase 14. One player against city roster characters: knockout, everyone plays everyone, or a ladder day. Each game is the real mode on its real route and its result is read from the end card. Kept in this browser only. The name in the draw does not change who the mode fields: a stand-in. Unseen.',
  },
  {
    id: 'tourney.reputation', label: 'Tournaments: a tournament won counts once at its venue through Reputation (1) / a title is words only (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Tournaments · quality pass 21',
    source: 'lib/tournaments/switches.ts TOURNEY_REPUTATION',
    hint: 'Needs tourney.solo, and counts nothing unless rep.reputation is on. Uses the existing World Event entry with its daily caps, once per tournament. No currency, no prize. Unseen.',
  },
  // quality pass 24 rows (keep this line)
  // quality pass 24 (audit Phase 15 second pass: Chapter 3 scaffold, side stories). Both ship 0: nobody has seen or played either, and neither holds owner-approved words. 0 = the story as before.
  {
    id: 'story.ch3', label: 'Story: the Chapter 3 draft scaffold after Chapter 2 (1) / the story ends where it did (0). Needs story.ch2 on', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · story (pass 24)',
    source: 'lib/babylon/adventure/story/ch3.ts STORY_CH3',
    hint: 'Pass 24. A draft outline of ten beats, not an approved chapter: every spoken line is an open slot that shows as a pause, and it plays in the hub and Stormside as stand-ins because the home continent is not built. For review only. Ships off. Nobody has played it.',
  },
  {
    id: 'advStory.sideStories', label: 'Story: side stories are offered in free roam (1) / no side stories (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · story (pass 24)',
    source: 'lib/babylon/adventure/story/sideStories.ts ADV_STORY_SIDE_STORIES',
    hint: 'Pass 24. Short optional arcs for a mentor or a rival, picked up by standing on the south landing of the hub in free roam. The two that exist are drafts with open slots for the owner. The rival one also needs story.ch2 on and Chapter 2 finished. Ships off. Nobody has played it.',
  },
  // quality pass 25 rows (keep this line)
  {
    id: 'coast.ground', label: 'Coast: the named places, walk lines and anchors are handed to stories, events and roaming that ask (1) / nobody gets any, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · quality pass 25',
    source: 'lib/adventure/coast/coastGround.ts COAST_GROUND',
    hint: 'Data only: draws nothing and moves nothing. Nothing asks for the anchors yet, so on its own this changes no screen. See docs/COAST-AND-ISLANDS.md.',
  },
  {
    id: 'coast.events', label: 'Coast: three small things to do turn up (tidy the beach, light the sandbar, show the lookout) (1) / none, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Coast · quality pass 25',
    source: 'lib/adventure/coast/coastEvents.ts COAST_EVENTS',
    hint: 'One ring marker (one draw, no texture, a stand-in shape) and one prompt chip. No reward of any kind. Kept on this device only. Unseen and unplayed.',
  },
  // quality pass 30 rows (keep this line)
  // quality pass 30 (#55, the owner 2026-12-28: arena streaming means late dressing). Ships 0: nothing was measured on a phone or seen. 0 = every mode builds its dressing inside its load, as before.
  {
    id: 'perf.lateDressing', label: 'Load: pilot modes show the playable course first and build the scenery just after, a few ms a frame (1) / all of it inside the load, as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Performance · late dressing (wave 9)',
    source: 'lib/babylon/core/lateDressing.ts LATE_DRESSING',
    hint: 'Quality plan #55. Pilot: Free Run only (the props and yard beside the course; no collider, no light). They land together on one frame after READY: it pops, no fade. Read when a course is built. Not measured, not seen. Proof owed: a phone, the PERF report each way.',
  },
  // quality pass 26 rows (keep this line)
  // quality pass 26 (audit Phase 15, last pass: the other worlds and planets). Ships 0: the proving world is a stand-in made of boxes that nobody has seen. 0 = the story map and the hub as before.
  {
    id: 'worlds.proving', label: 'Worlds: the proving world, a stand-in made of plain boxes, joins the Open Run map with a gate in the hub (1) / the map and the hub as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Worlds · quality pass 26',
    source: 'lib/babylon/adventure/worlds/switches.ts WORLDS_PROVING',
    hint: 'Read when Open Run loads, so change it and reload. It is a test fixture and not a place: no art, no story, no foes. Not measured on a phone, and the story row has almost no room. Unseen.',
  },
  // quality pass 27 rows (keep this line)
  // quality pass 27 (audit Phase 16: a WebGPU route). Every switch 0: nothing was run on a GPU; 0 is the engine made exactly as before.
  {
    id: 'gpu.webgpuRoute', label: 'Engine: an allowed mode on an allowed device tries WebGPU and falls back to WebGL (1) / WebGL as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Platform · quality pass 27',
    source: 'lib/babylon/core/webgpuRoute/switches.ts WEBGPU_ROUTE',
    hint: 'Read when a game loads, so change it and reload. Only modes on the allow list (threepoint to start). A bad start keeps the tab on WebGL until it is closed. Unproven: no GPU was used to build it.',
  },
  {
    id: 'gpu.webgpuPhones', label: 'Engine: the WebGPU route may run on a phone or tablet (1) / desktop only (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Platform · quality pass 27',
    source: 'lib/babylon/core/webgpuRoute/switches.ts WEBGPU_ROUTE_PHONES',
    hint: 'Only with the route on. A guess that phones should wait until one has been measured.',
  },
  {
    id: 'gpu.webgpuBadge', label: 'Engine: a small corner label says which engine is live (1) / no label (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Platform · quality pass 27',
    source: 'lib/babylon/core/webgpuRoute/switches.ts WEBGPU_ROUTE_BADGE',
    hint: 'Shown on this device only. It also says why the route stepped aside, when it did.',
  },
  {
    id: 'gpu.probeTimeoutMs', label: 'Engine: how long the WebGPU adapter request may take before WebGL is used', def: 1500, min: 250, max: 10000, step: 250, unit: 'ms', group: 'Platform · quality pass 27',
    source: 'lib/babylon/core/webgpuRoute/switches.ts WEBGPU_PROBE_TIMEOUT_MS',
    hint: 'Only with the route on. A guess: this wait is added to the load when the adapter is slow.',
  },
  {
    id: 'gpu.initTimeoutMs', label: 'Engine: how long the WebGPU engine may take to start before WebGL is used', def: 6000, min: 1000, max: 30000, step: 500, unit: 'ms', group: 'Platform · quality pass 27',
    source: 'lib/babylon/core/webgpuRoute/switches.ts WEBGPU_INIT_TIMEOUT_MS',
    hint: 'Only with the route on. A guess. The half-started engine is thrown away before WebGL starts.',
  },
  // quality pass 18 rows (keep this line)
  // quality pass 18 (audit Phase 13, last third: roaming encounters and co-op challenges). Both switches 0: nobody has played this build; 0 is every world as before.
  {
    id: 'advRoam.encounters', label: 'Adventure roaming: small groups of restless foes may turn up out of sight in a world, to restore or to walk away from (1) / worlds as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · roaming (pass 18)',
    source: 'lib/babylon/adventure/roam/switches.ts ROAM_ENCOUNTERS',
    hint: 'Pass 18. One group at a time, a warning before it comes, a leash so it lets you go, a day limit. The story sets it aside while a chapter runs. Needs a reload. Ships off. Nobody has played it.',
  },
  {
    id: 'advRoam.challenges', label: 'Adventure roaming: challenge circles stand in a world, four kinds, played with your partner (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · roaming (pass 18)',
    source: 'lib/babylon/adventure/roam/switches.ts ROAM_CHALLENGES',
    hint: 'Pass 18. Hold the ring, restore three groups, guide the cart, break the aura. The partner the game drives is the second player. Two people together is not built. Needs a reload. Ships off. Unplayed.',
  },
  {
    id: 'advRoam.maxLive', label: 'Adventure roaming: the most roaming foes in the world at once', def: 5, min: 1, max: 8, step: 1, unit: '', group: 'Adventure · roaming (pass 18)',
    source: 'lib/babylon/adventure/roam/switches.ts ROAM_MAX_LIVE',
    hint: 'A phone never holds more than 3 whatever this says. The body budget of the scene still applies. A guess.',
  },
  {
    id: 'advRoam.spawnMinM', label: 'Adventure roaming: a group never turns up nearer than this (m)', def: 40, min: 25, max: 80, step: 1, unit: '', group: 'Adventure · roaming (pass 18)',
    source: 'lib/babylon/adventure/roam/switches.ts ROAM_SPAWN_MIN_M',
    hint: 'It also has to be out of the camera view or behind something solid. A guess.',
  },
  {
    id: 'advRoam.cooldownSec', label: 'Adventure roaming: the quiet after a group has been fought (s)', def: 120, min: 30, max: 600, step: 10, unit: '', group: 'Adventure · roaming (pass 18)',
    source: 'lib/babylon/adventure/roam/switches.ts ROAM_COOLDOWN_SEC',
    hint: 'The zone it stood in rests twice as long. A guess.',
  },
  {
    id: 'advRoam.groupsPerDay', label: 'Adventure roaming: the most groups in one day', def: 6, min: 1, max: 12, step: 1, unit: '', group: 'Adventure · roaming (pass 18)',
    source: 'lib/babylon/adventure/roam/switches.ts ROAM_GROUPS_PER_DAY',
    hint: 'The day limit on roaming fights and on what they pay. Counted on this device only. A guess.',
  },
  // quality pass 20 rows (keep this line)
  // quality pass 20 (audit Phase 14: crews and the social layer). Every switch ships 0: nothing was seen; 0 is the app as before. None opens an invite, a join, a message or a network call.
  {
    id: 'crew.card', label: 'Crews: the crew card on a squad or team page, with the name, member count, home place and crew standing (1) / no card (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Social · quality pass 20',
    source: 'lib/crews/switches.ts CREW_CARD',
    hint: 'Audit Phase 14. A crew is the squad or team seen as a crew: no new group, no new member, no new invite. The standing is your own step at the home place on this device, so rep.reputation must be on to show one. Read-only. Unseen.',
  },
  {
    id: 'crew.identity', label: 'Crews: pick a crew colour, emblem and home place from fixed lists, kept on this device (1) / the group colour and a star (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Social · quality pass 20',
    source: 'lib/crews/switches.ts CREW_IDENTITY',
    hint: 'Needs crew.card. Eight colours, twelve emblems and the city places: nothing is typed and nothing is uploaded. Kept in this browser only, so other members do not see the pick. Unseen.',
  },
  {
    id: 'crew.rivalry', label: 'Crews: the crew rivals on the card, the city rivals at the home place first (1) / no rivals on the card (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Social · quality pass 20',
    source: 'lib/crews/switches.ts CREW_RIVALRY',
    hint: 'Needs crew.card, rep.reputation and rep.rivalries. A crew rival is a city roster character, never a real player or another crew. Two at most, each with a link to the real game. Unseen.',
  },
  // quality pass 23 rows (keep this line)
  // quality pass 23 (audit Phase 15: Chapter 2, audited and finished). Ships 0: nobody has seen or played it; 0 is the story as before. It does not turn Chapter 2 on (that is story.ch2).
  {
    id: 'advStory.chapter2Polish', label: 'Story Chapter 2: the finish pass (1) / Chapter 2 as it was built (0). Needs story.ch2 on to show', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · story (pass 23)',
    source: 'lib/babylon/adventure/story/ch2Polish.ts ADV_STORY_CH2_POLISH',
    hint: 'Pass 23. Stormside in the city relights beat by beat, the choice of beat 13 is answered, and the flight up cannot strand you. Five draft lines the owner has not read. Ships off. Nobody has played it.',
  },
  {
    id: 'advStory.keepFused', label: 'Story Chapter 2: the party fuses again if the flight up to the gate runs out (1) / fused once, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · story (pass 23)',
    source: 'lib/babylon/adventure/story/ch2Polish.ts ADV_STORY_KEEP_FUSED',
    hint: 'The finish pass has this too; here it is alone, with no new line. A fusion lasts 30 to 60 seconds, and a player who lingers in beat 2 is left 8 m under the gate until a reload. Fused again after 3 seconds on the ground.',
  },
  // quality pass 28 rows (keep this line)
  // quality pass 28 (audit Phase 16: world audio). Every switch 0: nobody has heard this build; 0 is the city sounding as before, with no new audio node.
  {
    id: 'audio.districtAmbienceOn', label: 'City: each district has its own ambience, crossfaded at the borders (1) / the hub bed alone, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Audio · world (pass 28)',
    source: 'lib/audio/world/worldSwitches.ts DISTRICT_AMBIENCE_ON',
    hint: 'Seven synthesised beds: open air, a far crowd, a market murmur, harbour water, night insects, a city hum, trees. Quieter in a room. A phone plays three at once. Unheard.',
  },
  {
    id: 'audio.districtAmbienceVolume', label: 'City: the ambience level', def: 1, min: 0, max: 2, step: 0.05, unit: '', group: 'Audio · world (pass 28)',
    source: 'lib/audio/world/worldSwitches.ts DISTRICT_AMBIENCE_VOLUME',
    hint: 'Only with the district ambience on. At 1 the beds together are capped at the level of the ocean bed the hub already plays. A guess.',
  },
  {
    id: 'audio.weatherSoundOn', label: 'City: rain by the ground and muffled in a room, gusts and soft far thunder (1) / the weather sounds as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Audio · world (pass 28)',
    source: 'lib/audio/world/worldSwitches.ts WEATHER_SOUND_ON',
    hint: 'Reads the weather and never changes it. Heard only when city.weather or the Block Court makes rain. The older rain and thunder stand down while it is on. Thunder swells in over 1.2 s. Unheard.',
  },
  {
    id: 'audio.weatherSoundVolume', label: 'City: the weather sound level', def: 1, min: 0, max: 2, step: 0.05, unit: '', group: 'Audio · world (pass 28)',
    source: 'lib/audio/world/worldSwitches.ts WEATHER_SOUND_VOLUME',
    hint: 'Only with the weather sound on. At 1 the rain is at the level the older weather beds were measured at. A guess for the gusts and the thunder.',
  },
  {
    id: 'audio.cityRadioOn', label: 'City: the soundtrack is heard at the radios and fades with distance (1) / one level everywhere, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Audio · world (pass 28)',
    source: 'lib/audio/world/worldSwitches.ts CITY_RADIO_ON',
    hint: 'Sets at courts, small places and some rooms. Plays only what the soundtrack already plays, by its own rules. Away from every set the music fades to nothing. Dips under a greeting line or an event prompt. Unheard.',
  },
  {
    id: 'audio.cityRadioVolume', label: 'City: the radio level at a set', def: 1, min: 0, max: 2, step: 0.05, unit: '', group: 'Audio · world (pass 28)',
    source: 'lib/audio/world/worldSwitches.ts CITY_RADIO_VOLUME',
    hint: 'Only with the radio on. At 1 the song beside a set is as loud as it is everywhere today. A guess.',
  },
  // quality pass 11 rows (keep this line)
  // quality pass 11 (audit Phase 11: the other districts dressed; interiors). Both 0: nobody has seen this build; 0 is the city and its rooms as before.
  {
    id: 'city.dressAll', label: 'City: every district that has a dressing spec is dressed by the kit, all twelve (1) / only what the pass 7 and pass 10 switches dress (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · quality pass 11',
    source: 'lib/adventure/city/cityDressSwitches.ts CITY_DRESS_ALL',
    hint: 'Ten more districts in data, each with its own palette. Three draws at most, the full ring only, held under the kit triangle cap by leaving the farthest pieces out. Vertex colour scenery, not final art. Needs a reload. Unseen.',
  },
  {
    id: 'city.dressRooms', label: 'City: a room you go into gets its dressing, such as banners, a wall band, lamps, plants, a bench (1) / the room as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · quality pass 11',
    source: 'lib/adventure/city/cityDressSwitches.ts CITY_DRESS_ROOMS',
    hint: 'All 23 rooms, ten themes. At most two more meshes a room, no texture, nothing solid: a dressing bench can be walked through. Read when you go in. Unseen.',
  },
  // quality pass 15 rows (keep this line)
  {
    id: 'city.peopleReputation', label: 'Living world: city people are warmer where a place knows you, read from Reputation (1) / everyone reads you as new (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Living world · quality pass 15',
    source: 'lib/adventure/city/cityRepLink.ts CITY_PEOPLE_REPUTATION',
    hint: 'Audit Phase 12. Needs rep.reputation and city.peopleReact. It hands the place step to the people, nothing else: no stat, score or payout reads it. Unseen.',
  },
  {
    id: 'rep.hype', label: 'Living world: Tournament Hype builds toward the next big game at a venue, in words, posters and what people say (1) / no hype (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Living world · quality pass 15',
    source: 'lib/hype/switches.ts REP_HYPE',
    hint: 'Needs rep.reputation. A fixed calendar; hype rises with the days left, your standing at the venue and a hot rival there, and never falls for resting. It changes words only. Unseen.',
  },
  {
    id: 'city.worldEvents', label: 'Living world: World Events turn up in the city, short heroic and mentor moments where someone needs a hand (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Living world · quality pass 15',
    source: 'lib/adventure/city/cityEvents.ts CITY_WORLD_EVENTS',
    hint: 'Four events, one on offer at a time, three a day at most. Walking past ends one quietly. A finished one adds Reputation only (rep.reputation), kept on this device. Unseen.',
  },
  // quality pass 16 rows (keep this line)
  // quality pass 16 (audit Phase 13, first third: elemental skill trees). The switch is 0: nobody has seen or played this build; 0 is the story as before.
  {
    id: 'advSkills.trees', label: 'Story skills: a skill tree for each of the 8 elements, opened from the story pause screen, and owned skills change your casts a little (1) / no skill trees, every cast as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · skill trees (pass 16)',
    source: 'lib/babylon/adventure/skills/switches.ts ADV_SKILL_TREES',
    hint: 'Audit Phase 13. Ships off. Points are counted from the story level, chapters, restored bosses and the partner bond; giving them all back is free. A whole tree stays inside stated bands (no cooldown under 75%, no cast over 115% strength). Story only: the yard and the Battle Royale never read it. Every number is a guess until played.',
  },
  // quality pass 17 rows (keep this line)
  // quality pass 17 (audit Phase 13: posture and shield breaks, ring-outs, light-burst KOs as win conditions). Every switch 0: nobody has felt this build; 0 is the fight as before.
  {
    id: 'advWin.posture', label: 'Adventure fights: every fighter has a posture meter that breaks and opens them (1) / no posture (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts WIN_POSTURE',
    hint: 'Pass 17. Guarded hits fill the guard, a parry fills the attacker, clean hits fill a little. Ships off. Nobody has felt it.',
  },
  {
    id: 'advWin.postureMax', label: 'Adventure fights: the size of a posture meter', def: 100, min: 40, max: 300, step: 5, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts POSTURE_MAX',
    hint: 'Pass 17. A guess. A guarded hit adds 1.5 times its damage, a parry 40, a clean hit half its poise damage.',
  },
  {
    id: 'advWin.postureDrainPerSec', label: 'Adventure fights: posture lost per second when left alone', def: 14, min: 0, max: 60, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts POSTURE_DRAIN_PER_SEC',
    hint: 'Pass 17. A guess. Starts 1.2 s after the last fill, and not while the guard is held.',
  },
  {
    id: 'advWin.postureBreakSec', label: 'Adventure fights: how long a fighter stays open after a posture break (s)', def: 1.6, min: 0.6, max: 3, step: 0.1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts POSTURE_BREAK_SEC',
    hint: 'Pass 17. A guess. The same fighter cannot be opened again for 4 s after the window.',
  },
  {
    id: 'advWin.shield', label: 'Adventure fights: a foe with an aura must have it broken before its health moves (1) / no auras (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts WIN_SHIELD',
    hint: 'Pass 17. Yard brute 40, caster 20, placeholder boss 120 and back with each phase. Story foes have none. Ships off.',
  },
  {
    id: 'advWin.knockback', label: 'Adventure fights: knockback reads posture and a guarded hit pushes the guard back (1) / the push as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts WIN_KNOCKBACK',
    hint: 'Pass 17. An open fighter is pushed 1.6 times as far; a guard takes 0.35 of the push. Ships off.',
  },
  {
    id: 'advWin.knockbackScale', label: 'Adventure fights: knockback multiplier', def: 1, min: 0, max: 3, step: 0.05, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts KNOCKBACK_SCALE',
    hint: 'Pass 17. Read only with the knockback switch on. 1 is the push each move already had.',
  },
  {
    id: 'advWin.ringOut', label: 'Adventure fights: an arena with a ring can be won by pushing a foe out of it (1) / health only (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts WIN_RING_OUT',
    hint: 'Pass 17. Only the test yard boss arena declares a ring, and it can ring the player out too. No story arena does. Ships off.',
  },
  {
    id: 'advWin.teeterSec', label: 'Adventure fights: how long a fighter pushed to the ring edge teeters there (s)', def: 0.9, min: 0, max: 3, step: 0.1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts RING_TEETER_SEC',
    hint: 'Pass 17. A guess. A second push inside it sends them out; 0 means the edge is the end.',
  },
  {
    id: 'advWin.postureFinish', label: 'Adventure fights: a finisher on an open foe ends the fight, a boss drops one phase (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts WIN_POSTURE_FINISH',
    hint: 'Pass 17. Yard foes only, and only once the aura is gone. Never a player. Ships off.',
  },
  {
    id: 'advWin.result', label: 'Adventure fights: every end writes one result and goes in the light burst (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts WIN_RESULT',
    hint: 'Pass 17. Restored, out of the ring, or cleared. Uses the light burst of the combat feel pass. Ships off.',
  },
  {
    id: 'advWin.airFollow', label: 'Adventure fights: a launcher lifts an open foe for two air hits (1) / launches as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts WIN_AIR_FOLLOW',
    hint: 'Pass 17. No new clip. The foe comes down on its feet. Ships off.',
  },
  {
    id: 'advWin.hud', label: 'Adventure fights: posture bar, aura pips, ring edge warning and result line on the HUD (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts WIN_HUD',
    hint: 'Pass 17. Each part shows only while its own switch is on too. Not seen on a phone yet.',
  },
  {
    id: 'advWin.bossesOnly', label: 'Adventure fights: posture and auras in boss fights only (1) / every foe the data names (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Adventure · win conditions (pass 17)',
    source: 'lib/babylon/adventure/combat/winSwitches.ts WIN_BOSSES_ONLY',
    hint: 'Crowds measured 7 to 23 % harder with posture and auras, so they stay as they were. Read only with those switches on. An assumption, for the owner to feel.',
  },
  // quality pass 10 rows (keep this line)
  // quality pass 10 (audit Phase 11: a repeatable dressing kit; one district to final art). Both 0: nobody has seen this build; 0 is the city as before.
  {
    id: 'city.dressKit', label: 'City: a dressed district is drawn by the dressing kit, Floodlight Hill included when its own switch is on (1) / by the pass 7 builder (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · quality pass 10',
    source: 'lib/adventure/city/cityDressSwitches.ts CITY_DRESS_KIT',
    hint: 'One set of three near meshes for every dressed district, no texture. Floodlight Hill comes out vertex for vertex the same. Needs a reload. Unseen.',
  },
  {
    id: 'city.dressCrossroads', label: 'City: Crossroads Court is dressed, with lanterns, a compass in the paving, stalls and awnings (1) / the city as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City · quality pass 10',
    source: 'lib/adventure/city/cityDressSwitches.ts CITY_DRESS_CROSSROADS',
    hint: 'The district a first visit lands in. Vertex colour scenery, three draws at most, near pieces only. A bench can be walked through. No phone record exists at this stop. Needs a reload. Unseen.',
  },
  // quality pass 12 rows (keep this line)
  // quality pass 12 (audit Phase 11, the traversal kit: climbing, vaults, the super-jump, the hover board). Every switch 0: nobody has played
  // this build; 0 is the open world as before. Every number is a guess until played.
  {
    id: 'traverse.climb', label: 'Climb: a ledge in reach is caught and climbed in the hub and the city (1) / no climbing, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_CLIMB',
    hint: 'Jump at a face within a standing reach, or fly into a ledge within the hands reach. Only onto a top with room to stand. Any traversal switch also makes faces solid in the air. Next game load. Unseen.',
  },
  {
    id: 'traverse.vault', label: 'Vault: a jump press at a run goes over a low thin obstacle (1) / the plain jump, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_VAULT',
    hint: 'Obstacles up to 1.4 m tall and the depth below, with level ground beyond. The Free Run pace gate, 2.6 m/s. Next game load. Unseen.',
  },
  {
    id: 'traverse.superJump', label: 'Super-jump: stand still, hold dash to charge, jump to let it go (1) / none, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_SUPER_JUMP',
    hint: 'A strong jump off two feet, no spin and no flip. The charge is kept a beat after dash is let go, so one thumb can do both. From the ground only. Next game load. Unseen.',
  },
  {
    id: 'traverse.hoverBoard', label: 'Hover board: the city board floats, boosts on dash and glides off a ledge (1) / the board as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_HOVER_BOARD',
    hint: 'Needs the city bike and board switch. The float is drawing only. The board still steps off where the ground is not flat, so a glide ends the ride. Next game load. Unseen.',
  },
  {
    id: 'traverse.climbGroundM', label: 'Climb: the tallest ledge climbed straight from the ground', def: 2.2, min: 1, max: 3, step: 0.1, unit: 'm', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_CLIMB_GROUND_M',
    hint: 'A guess at a standing reach. Taller ledges need a jump first, then the catch below.',
  },
  {
    id: 'traverse.grabReachM', label: 'Climb: how far above the feet a ledge is still caught in the air', def: 1.9, min: 1, max: 2.6, step: 0.1, unit: 'm', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_GRAB_REACH_M',
    hint: 'A guess at the hands reach. With the plain jump this tops a 4 m wall, with a full super-jump about 6.9 m.',
  },
  {
    id: 'traverse.climbSpeed', label: 'Climb: how fast the body rises up the face', def: 4, min: 1.5, max: 8, step: 0.5, unit: 'm/s', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_CLIMB_SPEED',
    hint: 'A guess. The top-out over the edge adds 0.22 s.',
  },
  {
    id: 'traverse.vaultMaxDepthM', label: 'Vault: the deepest obstacle vaulted, along the run', def: 2, min: 0.6, max: 3, step: 0.1, unit: 'm', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_VAULT_MAX_DEPTH',
    hint: 'A guess. The Map Stone is 1.8 m across; a park bench is 0.55 m.',
  },
  {
    id: 'traverse.superJumpApexM', label: 'Super-jump: the height of a full charge', def: 5, min: 3, max: 8, step: 0.5, unit: 'm', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_SUPER_APEX_M',
    hint: 'A guess. The plain jump is about 2.2 m. The no-go walls stay solid at any height.',
  },
  {
    id: 'traverse.superJumpChargeSec', label: 'Super-jump: how long a full charge takes', def: 0.6, min: 0.2, max: 1.5, step: 0.05, unit: 's', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_SUPER_CHARGE_SEC',
    hint: 'A guess. Under 0.15 s of charge the jump is the plain one.',
  },
  {
    id: 'traverse.hoverFloatM', label: 'Hover board: how high the board and rider float', def: 0.35, min: 0.1, max: 0.8, step: 0.05, unit: 'm', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_HOVER_FLOAT_M',
    hint: 'Drawing only. A guess until seen.',
  },
  {
    id: 'traverse.hoverBoostMult', label: 'Hover board: the boost, as a share of the board top speed', def: 1.35, min: 1, max: 2, step: 0.05, unit: '×', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_HOVER_BOOST_MULT',
    hint: 'A dash press on the board. Lasts 1.2 s, then waits 3 s. A guess.',
  },
  {
    id: 'traverse.hoverGlideSink', label: 'Hover board: the fastest the board sinks off a ledge', def: 2.5, min: 1, max: 8, step: 0.5, unit: 'm/s', group: 'Traversal · quality pass 12',
    source: 'lib/adventure/traverse/traverseTune.ts TRAVERSE_HOVER_GLIDE_SINK',
    hint: 'Lower glides further. A guess.',
  },
  // quality wave 10 (ledger pass 12, the part it left: "no wall-run"). Its own group, so pass 12's pinned group is as it was. The switch 0: nobody
  // has played it; 0 is the open world as before. Every number is a guess until played.
  {
    id: 'traverse.wallRun', label: 'Wall-run: run along a tall wall in the air, and jump off it, in the hub and the city (1) / none, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Traversal · wall-run (wave 10)',
    source: 'lib/adventure/traverse/traverseWallRun.ts TRAVERSE_WALL_RUN',
    hint: 'In the air at a run, beside a wall, with the stick held: the body runs along it, sinking, for under a second. Jump leaves the wall. One wall an airtime. Also makes faces solid in the air. Next game load. Unseen.',
  },
  {
    id: 'traverse.wallRunSec', label: 'Wall-run: the longest it lasts', def: 0.9, min: 0.3, max: 2, step: 0.1, unit: 's', group: 'Traversal · wall-run (wave 10)',
    source: 'lib/adventure/traverse/traverseWallRun.ts WALL_RUN_MAX_SEC',
    hint: 'The run sinks faster the longer it goes. A guess.',
  },
  {
    id: 'traverse.wallJumpApexM', label: 'Wall-run: how high the jump off the wall rises', def: 1, min: 0, max: 2, step: 0.1, unit: 'm', group: 'Traversal · wall-run (wave 10)',
    source: 'lib/adventure/traverse/traverseWallRun.ts WALL_JUMP_APEX_M',
    hint: 'This is all the height a wall adds to one airtime. A guess.',
  },
  // quality wave 14 (audit Phase 11's grapple). Its own group. The switch 0: nobody has played it; 0 is the open world as before. Every number is a guess.
  {
    id: 'traverse.grapple', label: 'Grapple: the lock button pulls the body to a ledge ahead, in the hub and the city (1) / none, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Traversal · grapple (wave 14)',
    source: 'lib/adventure/traverse/traverseGrapple.ts TRAVERSE_GRAPPLE',
    hint: 'Aim with the stick. The first face ahead in range, tall enough and not too tall, with room to stand on top: the body is pulled to the lip and stands. No line is drawn yet. Also makes faces solid in the air. Next game load. Unseen.',
  },
  {
    id: 'traverse.grappleRangeM', label: 'Grapple: how far ahead a ledge is reached', def: 14, min: 4, max: 30, step: 1, unit: 'm', group: 'Traversal · grapple (wave 14)',
    source: 'lib/adventure/traverse/traverseGrapple.ts GRAPPLE_RANGE_M',
    hint: 'Over the ground, along the aim. A guess.',
  },
  {
    id: 'traverse.grappleMaxRiseM', label: 'Grapple: the tallest ledge reached, above the feet', def: 9, min: 3, max: 20, step: 0.5, unit: 'm', group: 'Traversal · grapple (wave 14)',
    source: 'lib/adventure/traverse/traverseGrapple.ts GRAPPLE_MAX_RISE_M',
    hint: 'This is the height one grapple adds. Roofs under it can be stood on. A guess.',
  },
  {
    id: 'traverse.grappleSpeed', label: 'Grapple: how fast the line pulls', def: 18, min: 6, max: 40, step: 1, unit: 'm/s', group: 'Traversal · grapple (wave 14)',
    source: 'lib/adventure/traverse/traverseGrapple.ts GRAPPLE_SPEED',
    hint: 'A guess.',
  },
  // quality pass 13 rows (keep this line)
  // quality pass 13 (audit Phase 12, first third: city people react to the player and remember them). Every switch 0: nobody has seen this build; 0 is the city as before.
  {
    id: 'city.peopleReact', label: 'City people: they glance, turn to you, step aside and cheer when you come near (1) / they carry on, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City people · quality pass 13',
    source: 'lib/adventure/city/cityReact.ts CITY_PEOPLE_REACT',
    hint: 'Needs city.lifeNpcs. Kind only: nobody is afraid, cross or after you. The people are the baked crowd, so a wave is a full turn held (the bake has no wave clip) and a cheer is its clap. Nobody is solid. Needs a reload. Unseen.',
  },
  {
    id: 'city.peopleRemember', label: 'City people: the named ones remember you on this device, after a reload too (1) / everyone is a stranger (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City people · quality pass 13',
    source: 'lib/adventure/city/cityMemory.ts CITY_PEOPLE_REMEMBER',
    hint: 'Needs city.peopleReact. Days met, the last day and the last thing they saw, in this browser only: no server, no account, nothing about who you are. 1, 3 and 7 days met make a familiar face, someone who knows you, a friend. Needs a reload.',
  },
  {
    id: 'city.peopleGreetLines', label: 'City people: a greeting is a short line over the person too (1) / the turn alone (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'City people · quality pass 13',
    source: 'lib/adventure/city/cityReact.ts CITY_PEOPLE_GREET_LINES',
    hint: 'Needs city.peopleReact. One line at a time, drawn by the page over the canvas. With city.peopleRemember on, a familiar face says back again and names the last thing they saw. Needs a reload. Unseen.',
  },
  {
    id: 'city.peopleReactRadius', label: 'City people: how near you must be before someone facing you notices', def: 7, min: 2, max: 20, step: 0.5, unit: 'm', group: 'City people · quality pass 13',
    source: 'lib/adventure/city/cityReact.ts CITY_PEOPLE_REACT_RADIUS_M',
    hint: 'A guess until seen. Someone with their back to you notices at half this. Needs a reload.',
  },
  {
    id: 'city.peopleReactCap', label: 'City people: the most reacting at once on a desktop or TV', def: 3, min: 0, max: 8, step: 1, unit: '', group: 'City people · quality pass 13',
    source: 'lib/adventure/city/cityReact.ts CITY_PEOPLE_REACT_CAP',
    hint: 'A guess until seen. 0 is nobody. Needs a reload.',
  },
  {
    id: 'city.peopleReactCapPhone', label: 'City people: the most reacting at once on a phone', def: 1, min: 0, max: 4, step: 1, unit: '', group: 'City people · quality pass 13',
    source: 'lib/adventure/city/cityReact.ts CITY_PEOPLE_REACT_CAP_PHONE',
    hint: 'A guess until measured: each turning person sets one small buffer again a few times a second. 0 is nobody. Needs a reload.',
  },
  {
    id: 'city.peopleReactCooldown', label: 'City people: how long one person carries on after reacting', def: 20, min: 2, max: 120, step: 1, unit: 's', group: 'City people · quality pass 13',
    source: 'lib/adventure/city/cityReact.ts CITY_PEOPLE_REACT_COOLDOWN_S',
    hint: 'A guess until seen. A step aside is never held back by this. Needs a reload.',
  },
  // quality pass 14 rows (keep this line)
  {
    id: 'rep.reputation', label: 'Reputation: places get to know you from accepted games, training and city errands, counted on this device (1) / nothing counted (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Reputation · quality pass 14',
    source: 'lib/reputation/switches.ts REP_REPUTATION',
    hint: 'Audit Phase 12. Five named steps per place, daily caps, a slow drift after a week away, never down for losing. It changes words only: no stat, score or payout reads it.',
  },
  {
    id: 'rep.rivalries', label: 'Reputation: city rivals with a head-to-head record, heat and a rematch offer (1) / no rivals (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Reputation · quality pass 14',
    source: 'lib/reputation/switches.ts REP_RIVALRIES',
    hint: 'Needs rep.reputation. Eight roster rivals, each tied to a mode and a place; heat rises with close games and cools with time. The on-court body is not forced to be the named rival yet.',
  },
  {
    id: 'rep.card', label: 'Reputation: the card on Train with your step, the way to the next one in words, and your rivals (1) / no card (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Reputation · quality pass 14',
    source: 'lib/reputation/switches.ts REP_CARD',
    hint: 'Needs rep.reputation. Read-only; the number is never shown. Not seen on a screen yet.',
  },
  // quality pass 8 rows (keep this line)

  {
    id: 'ui.p7MeAndShop', label: 'Phase 7 UI: unified Me page, top Accessibility settings, and unified Shop door (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'UI · Phase 7',
    source: 'lib/ui/phase7/switches.ts P7_ME_AND_SHOP',
    hint: 'Adds Me quick bar on /profile, moves Accessibility settings to the top of /account, and unifies Store and Wallet under /shop. 0 = off.',
  },
  {
    id: 'ui.p7ClearResultsEmpty', label: 'Phase 7 UI: single primary next step on results and helpful empty screens (1) / off (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'UI · Phase 7',
    source: 'lib/ui/phase7/switches.ts P7_CLEAR_RESULTS_EMPTY',
    hint: 'Highlights one clear primary next step on non-dunk result screens and shows plain explanations with start actions on empty screens. 0 = off.',
  },
  // ── group sessions (owner 2026-12-26: "Make my training sessions in the app group sessions"; docs/GROUP-SESSIONS-PLAN.md) ──
  // The switch ships 0. The three timings are FIRST VALUES nobody has felt: the owner gave the two 25-minute blocks and
  // "5-6 stations, quick rotations", not the seconds.
  {
    id: 'train.groupSessions', label: 'Group sessions: may be offered once their pages exist (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Train · group sessions',
    source: 'lib/group-sessions/switches.ts GROUP_SESSIONS_ON',
    hint: 'Live station-circuit sessions for 3 to 8 athletes and a coach. Nothing a player can reach reads this yet: the screens are on the dev harness only. Leave 0.',
  },
  {
    id: 'train.groupStrengthWorkSec', label: 'Group session: seconds of work at a strength and conditioning station', def: 40, min: 10, max: 180, step: 5, unit: 's', group: 'Train · group sessions',
    source: 'lib/group-sessions/switches.ts GROUP_STRENGTH_WORK_SEC',
    hint: 'A first value. With five stations, five rounds and a 20 second move, 40 makes the block 24 minutes 40.',
  },
  {
    id: 'train.groupSkillWorkSec', label: 'Group session: seconds of work at a skill, movement or plyometric station', def: 30, min: 10, max: 180, step: 5, unit: 's', group: 'Train · group sessions',
    source: 'lib/group-sessions/switches.ts GROUP_SKILL_WORK_SEC',
    hint: 'A first value. With five stations, six rounds and a 20 second move, 30 makes the block 24 minutes 40.',
  },
  {
    id: 'train.groupRotateSec', label: 'Group session: seconds to move to the next station and set the phone', def: 20, min: 5, max: 180, step: 5, unit: 's', group: 'Train · group sessions',
    source: 'lib/group-sessions/switches.ts GROUP_ROTATE_SEC',
    hint: 'A first value, for both blocks. The owner asked for quick rotations.',
  },
  // ── three more courts (owner decision cards 2026-12-26/27: a rec gym, a car-park court with a hoop on a vehicle, a night event court; docs/SPEC-COURT-LOCATIONS.md) ──
  {
    id: 'court.recGym', label: 'Rec Gym: on the court picker (1) / not offered (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Courts · three more',
    source: 'lib/babylon/nexus/courtSets.ts COURT_REC_GYM',
    hint: 'An indoor community gym: pale walls, blue wall pads behind the basket, a blond wood floor, a running-track balcony, a scoreboard, players waiting on a bench. Built in code, no files. Off: the court is not offered and a remembered pick of it plays Venice. Read when a page loads.',
  },
  {
    id: 'court.lotCourt', label: 'Lot Court: on the court picker (1) / not offered (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Courts · three more',
    source: 'lib/babylon/nexus/courtSets.ts COURT_LOT',
    hint: 'A court painted on a car park in daylight, the hoop on a rig off the back of a parked vehicle, palms, shop fronts and people round the lines. The vehicle is an original design. Off: not offered, and a remembered pick plays Venice. Read when a page loads.',
  },
  {
    id: 'court.nightRun', label: 'Night Run: on the court picker (1) / not offered (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Courts · three more',
    source: 'lib/babylon/nexus/courtSets.ts COURT_NIGHT_RUN',
    hint: 'A night event in a dark hall: green and purple light tubes, a lit truss, a glossy dark floor, a crowd packed to the lines with lit phones up. The court itself is floodlit so the ball and the lines read. Off: not offered, and a remembered pick plays Venice. Read when a page loads.',
  },
  {
    id: 'court.setPeople', label: 'The three new courts: how many people stand round them (× the table)', def: 1, min: 0, max: 1.5, step: 0.25, unit: '×', group: 'Courts · three more',
    source: 'lib/babylon/nexus/courtSets.ts COURT_SET_PEOPLE',
    hint: 'At 1: the gym 11 people (5 on a phone), the car park 26 (10), the night court 44 (14), beside the sideline watchers. They are the crowd bodies already loaded, one draw a body. 0 = nobody. Read when a game loads.',
  },
  {
    id: 'court.phoneLights', label: 'Night Run: the crowd hold lit phones up (1) / no phone lights (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Courts · three more',
    source: 'lib/babylon/nexus/courtSets.ts COURT_PHONE_LIGHTS',
    hint: 'Small steady lights over about half the crowd, one draw. They are torches, not flashes: each only drifts a little in brightness over three seconds or more and never switches off, and with reduced motion they do not change at all. Read when a game loads.',
  },
  {
    id: 'court.lotPartnerSkin', label: 'Lot Court vehicle: the original design (0) / a named partner skin, only if one is filled in (1)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Courts · three more',
    source: 'lib/babylon/nexus/courtSets.ts COURT_LOT_PARTNER_SKIN',
    hint: 'Ships 0 and the partner slot ships empty, so 1 changes nothing today. The owner fills the slot (a name and three colours, no logo art) and turns this on only once the partner has agreed in writing (docs/OWNER-DECISIONS.md, 2026-12-26/27).',
  },
  // ── lane/lock-swarm (owner: "Better lock on mechanics. Better swarm of enemies mechanics."): the lock, its view, the arrow and the KO burst are on by the owner, 2026-12-29; the crowd rules and the Hundred's turns are built and off by the owner, the same day; lockFeet waits at 0 for its clips ──
  {
    id: 'combat.lockAim', group: 'Combat · lock and crowds', label: 'Lock-on: goes where you point and at who is about to strike, passes on after a knock-out, helps spells aim (1) / as before (0)',
    min: 0, max: 1, step: 1, def: 1, unit: '',
    source: 'lib/babylon/adventure/combat/swarmTuning.ts LOCK_AIM_ON',
    hint: '1 = a fresh lock follows the stick, then the view, then danger and distance; a flick goes by the screen; a defeated target hands the lock to the next enemy; one behind a wall is taken back when it shows again; with no lock chosen a spell aims at the likely enemy. 0 = as before.',
  },
  {
    id: 'combat.lockCam', group: 'Combat · lock and crowds', label: 'Lock-on: the view keeps you and the enemy in the picture and holds still when you switch (1) / as before (0)',
    min: 0, max: 1, step: 1, def: 1, unit: '',
    source: 'lib/babylon/adventure/combat/swarmTuning.ts LOCK_CAM_ON',
    hint: '1 = the fight view steps back until both are in the picture, upright phones included, turns at an even pace, comes in instead of passing through a wall, and a flick of the stick no longer swings it. 0 = as before.',
  },
  {
    id: 'combat.lockFeet', group: 'Combat · lock and crowds', label: 'Lock-on: side steps and back steps, facing the enemy in the air too (1) / as before (0)',
    min: 0, max: 1, step: 1, def: 0, unit: '',
    source: 'lib/babylon/adventure/combat/swarmTuning.ts LOCK_FEET_ON',
    hint: '1 = the body side-steps and steps back while locked instead of running forwards on the spot, and stays turned to the enemy in a jump and in flight. 0 = as before.',
  },
  {
    id: 'combat.swarm', group: 'Combat · lock and crowds', label: 'Crowds: enemies take turns, hold rings round you, close the gaps, and rush only after a call (1) / as before (0)',
    min: 0, max: 1, step: 1, def: 0, unit: '',
    source: 'lib/babylon/adventure/combat/swarmTuning.ts SWARM_ON',
    hint: 'Built, off by default (owner, 2026-12-29). 1 = with three or more enemies a few attack and the rest circle, feint and wait; no two strike on the same beat; one outside the picture shows itself first; now and then a called rush, then a breather; one wide strike on three scatters them. 0 = as before.',
  },
  {
    id: 'combat.swarmRoles', group: 'Combat · lock and crowds', label: 'Crowds: runners, throwers, a guard in front of them and a leader (1) / everyone alike (0)',
    min: 0, max: 1, step: 1, def: 0, unit: '',
    source: 'lib/babylon/adventure/combat/swarmTuning.ts SWARM_ROLES_ON',
    hint: 'Built, off by default (owner, 2026-12-29). Needs the crowd switch. 1 = heavy ones stand in front of throwers, quick ones dart in from further out, and the toughest of five or more leads: only it calls a rush, and its fall shakes the others for a moment. 0 = everyone alike.',
  },
  {
    id: 'combat.edgeWarn', group: 'Combat · lock and crowds', label: 'Crowds: an arrow at the edge of the screen for an enemy about to strike from outside the picture (1) / off (0)',
    min: 0, max: 1, step: 1, def: 1, unit: '',
    source: 'lib/babylon/adventure/combat/swarmTuning.ts EDGE_WARN_ON',
    hint: '1 = a small arrow on the side it comes from, with a sound from that side, while an enemy you cannot see winds up. 0 = no arrow.',
  },
  {
    id: 'combat.hordeTurns', group: 'Combat · lock and crowds', label: 'The Hundred: the crowd takes turns', source: 'lib/babylon/core/HordeTurns.ts HORDE_TURNS_ON', def: 0, min: 0, max: 1, step: 1, unit: '',
    hint: '1 = waiting fighters step back to a ring and circle, wind-ups start a beat apart, and one behind you shows a red arrow first. 0 = they press at arms length as before.',
  },
  // ── lane/magic-fx (2026-12-28): the magic and effects pass. Spells and strikes ON (owner, 2026-12-28), the fight modes ON (owner, 2026-12-29) ──
  {
    id: 'fx.magicOne', label: 'Magic: spells with a charge, a flight, a landing and a mark, one shape an element (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Magic · effects',
    source: 'lib/babylon/visual/magicFx/switches.ts FX_MAGIC_ONE',
    hint: 'Adventure and Battle Royale. The spell gathers in the hand, leaves from it, and lands in its own shape: fire in tongues, ice in blades, wind in sickles. The ward and the insight can be seen for as long as they last. 0 = the plain ball and spark.',
  },
  {
    id: 'fx.hitsOne', label: 'Strikes: hits, blocks, parries, slips, falls and enemy shots each with their own shape (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Magic · effects',
    source: 'lib/babylon/visual/magicFx/switches.ts FX_HITS_ONE',
    hint: 'Adventure and Battle Royale. Gold for a hit, steel for a guard, cyan for a slip, stars for a fall. What enemies throw is a black heart in crimson thorns. The warning circles stay on top. 0 = the same sparks for all of them.',
  },
  {
    id: 'fx.fightOne', label: 'Fight modes: the same shapes for hits, and a full streak behind a weapon (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Magic · effects',
    source: 'lib/babylon/visual/magicFx/switches.ts FX_FIGHT_ONE',
    hint: 'Karate VS, Showdown, the Duel and Mixed Combat. 0 = the star, the sparks and the thin streak they had before.',
  },
  // (on since the owner's "Yes to the picks", 2026-12-29)
  {
    id: 'fx.clearOne', label: 'Magic, second look: wind in flight, the wind ring and the dodge with a dark edge (1) / as now (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Magic · second look',
    source: 'lib/babylon/visual/magicFx/switches.ts FX_CLEAR_ONE',
    hint: 'The three that were hard to see on pale stone. Same places and same time; only the edge and a little width are new. Needs the magic and strikes switches at 1.',
  },
  {
    id: 'fx.auraOne', label: 'Fight modes: the aura as a meter one can read, an arc round the feet with flames on it (1) / the column of light (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Magic · second look',
    source: 'lib/babylon/visual/magicFx/switches.ts FX_AURA_ONE',
    hint: 'Karate VS, Showdown, the Duel and Mixed Combat. The arc is as long as the meter is full; at full, two threads wind up round the fighter. Never in Karate Endless.',
  },
  {
    id: 'fx.limbOne', label: 'Strikes: the streak follows the fist or foot that lands the blow (1) / whichever is fastest (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Magic · third look',
    source: 'lib/babylon/visual/magicFx/switches.ts FX_LIMB_ONE',
    hint: 'Adventure and Battle Royale. A kick keeps its streak on the foot even when an arm swings faster. Needs the strikes switch at 1.',
  },
  {
    id: 'fx.heatOne', label: 'Magic: hot air bends the picture over fire spells, computers only (1) / off (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Magic · third look',
    source: 'lib/babylon/visual/magicFx/switches.ts FX_HEAT_ONE',
    hint: 'Uses the heat pass the fire pits have. Never on a phone or with reduced motion. Read when a place loads.',
  },
  {
    id: 'fx.amount', label: 'Magic and strikes: how much of it (glow and loose sparks)', def: 1, min: 0.3, max: 1.4, step: 0.1, unit: 'x', group: 'Magic · effects',
    source: 'lib/babylon/visual/magicFx/switches.ts FX_AMOUNT',
    hint: 'Works with the switches above. The shapes stay; the glow and the number of loose pieces go down or up.',
  },
  {
    id: 'city.districtDressed', label: 'City: Floodlight Hill is dressed, with streets, concourses and venue entrances (1) / the city as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Environments · quality pass 7',
    source: 'lib/adventure/city/cityDress.ts CITY_DISTRICT_DRESSED',
    hint: 'Item 68. Three draws at most, near pieces only, no texture. Scenery: a bench can be walked through. Unseen.',
  },
  // ── Quality Phases 8, 9, 10 (Progression, Mirror & coaching loop, Performance · QA gate) — all default 0 ──
  {
    id: 'progress.focusGrade', label: 'Progression: the Teammate grade (3v3) and the Form grade (1v1, dunk contest, 3-point) on the end card (1) / not shown (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Progression',
    source: 'lib/progress/switches.ts PROGRESS_FOCUS_GRADE',
    hint: 'Item 48. The letter and its top 2 reasons, from the Performance Grade parts and cut lines. Feedback only: it pays nothing and is never sent.',
  },
  {
    id: 'progress.unlockWords', label: 'Progression: the closet lists how every look is earned, in plain words (1) / no list (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Progression',
    source: 'lib/progress/switches.ts PROGRESS_UNLOCK_WORDS',
    hint: 'Item 49. Words only, read from the catalogues. Built at 0: the earned looks still carry placeholder names.',
  },
  {
    id: 'progress.challenges', label: 'Progression: daily and weekly challenges on the end card of hoops and dunk games (1) / none (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Progression',
    source: 'lib/progress/switches.ts PROGRESS_CHALLENGES',
    hint: 'Item 50. Counted on this device from runs the server accepted. Progress and a Done line only: no XP, credits, coins or looks.',
  },
  {
    id: 'progress.playerCard', label: 'Progression: the player card under the hoops builder (1) / no card (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Progression',
    source: 'lib/progress/switches.ts PROGRESS_PLAYER_CARD',
    hint: 'Item 51. Private, drawn on the device. Sharing needs a verified adult and the opt-in tick. No name, place or age is ever on it.',
  },
  {
    id: 'progress.yearGrid', label: 'Progression: the year grid, monthly hours and target countdown on Train (1) / not shown (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Progression',
    source: 'lib/progress/switches.ts PROGRESS_YEAR_GRID',
    hint: 'Item 61. The minutes and the target date are the athlete entries, kept on this device and sent nowhere.',
  },
  {
    id: 'mirrorLoop.captureGuide', label: 'Quick Screen: the frame guide, the four set-up checks and the match-last-time outline on the camera stage (1) / not shown (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Mirror & coaching loop',
    source: 'lib/mirror-loop/switches.ts MIRROR_LOOP_CAPTURE_GUIDE',
    hint: 'Item 44. A failed check warns and lowers the set-up trust; it never blocks the capture. Adults only: the camera stage is behind the 18+ rule. Nothing is kept or sent.',
  },
  {
    id: 'mirrorLoop.capturePixels', label: 'Quick Screen set-up: read a 32 x 18 grey copy of the preview for the light and background checks (1) / no pixel is read (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Mirror & coaching loop',
    source: 'lib/mirror-loop/switches.ts MIRROR_LOOP_CAPTURE_PIXELS',
    hint: 'Item 44. Owner decision needed before 1: the trust rating was built on "no pixel is read" (PM 2026-10-23). The copy is read and dropped on the device.',
  },
  {
    id: 'mirrorLoop.rescreenReveal', label: 'Quick Screen results: last time against today, front, side and back, with each measure and its trust (1) / not shown (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Mirror & coaching loop',
    source: 'lib/mirror-loop/switches.ts MIRROR_LOOP_RESCREEN_REVEAL',
    hint: 'Item 45. Last time is the saved re-screen of a verified adult who opted in. A Low-trust change is never shown as a win.',
  },
  {
    id: 'mirrorLoop.winsFocus', label: 'Quick Screen results: up to 3 wins and 1 to 2 next-focus cues in plain words (1) / not shown (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Mirror & coaching loop',
    source: 'lib/mirror-loop/switches.ts MIRROR_LOOP_WINS_FOCUS',
    hint: 'Item 46. Says "postural assessment". The focus cues are the ones the cards already show.',
  },
  {
    id: 'mirrorLoop.planLinks', label: 'Train: each change of the last check with the plan block that targeted it, and the next focus in the plan (1) / not shown (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Mirror & coaching loop',
    source: 'lib/mirror-loop/switches.ts MIRROR_LOOP_PLAN_LINKS',
    hint: 'Item 47. Links only from saved plan rows. The athlete sees a plan change only after the coach approves it.',
  },
  {
    id: 'mirrorLoop.strainMap', label: 'Train: the front and back muscle map and the 7-day strain summary (1) / not shown (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Mirror & coaching loop',
    source: 'lib/mirror-loop/switches.ts MIRROR_LOOP_STRAIN_MAP',
    hint: 'Item 59. From the workouts logged on this device and the Mirror sets this phone keeps. Nothing is sent.',
  },
  {
    id: 'mirrorLoop.nutritionLog', label: 'Kitchens Fuel (adults): the plain-text meal log and the calorie, protein, carb and fat rings (1) / not shown (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Mirror & coaching loop',
    source: 'lib/mirror-loop/switches.ts MIRROR_LOOP_NUTRITION_LOG',
    hint: 'Item 60. In-house parser and food list, no outside service. The food figures need the owner check before 1. Never on the under-18 floor.',
  },
  {
    id: 'mirrorLoop.athleteBrain', label: 'Train: the Athlete Brain, as a list and a flat map of linked records (1) / not shown (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Mirror & coaching loop',
    source: 'lib/mirror-loop/switches.ts MIRROR_LOOP_ATHLETE_BRAIN',
    hint: 'Item 62. Every saved record once, links only from saved records. The 3D map is not built.',
  },
  {
    id: 'perf.heroPhoneFile', label: 'Phone: a request for the forge hero loads its phone file (1) / the full file (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Performance · QA gate',
    source: 'lib/babylon/core/heroPhoneFile.ts HERO_PHONE_FILE',
    hint: 'Quality plan #54. Same body, smaller pictures (2.24 MB against 3.17 MB). The scan, the coach and both kit bodies already load phone files on a phone. Needs a reload. Proof owed: a phone network log.',
  },
  {
    id: 'perf.ladderHoldBackoff', label: 'Phone quality ladder: hold the longer wait while quality keeps flapping (1) / as shipped (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Performance · QA gate',
    source: 'lib/babylon/core/PerfGovernor.ts LADDER_HOLD_BACKOFF',
    hint: 'Quality plan #53. As shipped the wait before quality steps back up falls back to 20 s once it reaches its 2 minute limit. 1 keeps it at 2 minutes until the phone has been calm for 2 minutes. Read when a game starts. Proof owed: a phone.',
  },
  // Visual Upgrade V2 P1 switches (all default 0; Venice dunk and Karate Endless excluded)
  {
    id: 'look.v2LightRig', label: 'Visual upgrade: time-of-day light, softer shadows and a grounded shadow under feet and props (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look · Visual upgrade',
    source: 'lib/babylon/scene/visualV2Switches.ts LOOK_V2_LIGHT_RIG',
    hint: 'Visual upgrade, first pass. Ships off (0). One colour pass owns the picture, so colours are not processed twice. Never in the Venice dunk, Dunk Duel or Karate Endless.',
  },
  {
    id: 'look.v2SkyHaze', label: 'Visual upgrade: smooth sky for each time of day and soft distance haze (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look · Visual upgrade',
    source: 'lib/babylon/scene/visualV2Switches.ts LOOK_V2_SKY_HAZE',
    hint: 'Visual upgrade, first pass. Ships off (0). No purple in the sky. Never in the Venice dunk, Dunk Duel or Karate Endless.',
  },
  {
    id: 'look.v2PhoneAutoTier', label: 'Visual upgrade: phones pick lighter or fuller effects from their graphics chip and speed (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look · Visual upgrade',
    source: 'lib/babylon/scene/visualV2Switches.ts LOOK_V2_PHONE_AUTO_TIER',
    hint: 'Visual upgrade, first pass. Ships off (0). Slower phones get smaller detail pictures and fewer glow effects.',
  },
  {
    id: 'coast.v2BoardwalkLook', label: 'Visual upgrade: Coast and Venice ground gets asphalt grain and depth (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · Visual upgrade',
    source: 'lib/babylon/scene/visualV2Switches.ts COAST_V2_BOARDWALK_LOOK',
    hint: 'Visual upgrade, first pass. Ships off (0). Painted court lines stay. In the Venice hub only the small grain picture is added, and the hub keeps its current palms, so the hub stays well under its phone memory limit. Never in the Venice dunk.',
  },
  {
    id: 'combat.v2ArenaLook', label: 'Visual upgrade: Storm Duel dojo gets a wood floor, textured walls and a calm sky backdrop (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look · Visual upgrade',
    source: 'lib/babylon/scene/visualV2Switches.ts COMBAT_V2_ARENA_LOOK',
    hint: 'Visual upgrade, first pass. Ships off (0). Never in Karate Endless.',
  },
  {
    id: 'ui.v2MenuGlass', label: 'Visual upgrade: dark smoked-glass Home and menu panels with cyan and gold accents (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · Visual upgrade',
    source: 'lib/babylon/scene/visualV2Switches.ts UI_V2_MENU_GLASS',
    hint: 'Visual upgrade, first pass. The menus and the pause card (not in the dunk contest, the dunk duel, the endless karate run or the physics arena). Readable text, easy-to-tap buttons, short animations, no purple.',
  },
  {
    id: 'ui.v2ArenaHubGlass', label: 'Visual upgrade: dark smoked-glass Arena Hub with cyan and gold accents (1) / as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'Look · Visual upgrade',
    source: 'lib/babylon/scene/visualV2Switches.ts UI_V2_ARENA_HUB_GLASS',
    hint: 'Visual upgrade, first pass. Ships off (0). Cyan marks what you can tap, gold marks rewards.',
  },
  {
    id: 'hud.v2UnifiedType', label: 'Visual upgrade: one readable style for the in-game display, kept to the top strip (1) / as before (0)', def: 0, min: 0, max: 1, step: 1, unit: '', group: 'Look · Visual upgrade',
    source: 'lib/babylon/scene/visualV2Switches.ts HUD_V2_UNIFIED_TYPE',
    hint: 'Visual upgrade, first pass. Ships off (0). Never in the Venice dunk, Dunk Duel or Karate Endless.',
  },
  {
    // quality plan phase 3, the decision card of 2026-12-29: ships 1 (owner: "One main action, two others, rest under "More""); 0 = the tray as before
    id: 'ui.endActionsMore', label: 'End of a run: one main button, two others, the rest under More (1) / every button in two rows, as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'In-game screens',
    source: 'lib/ui/inGameKit.ts END_ACTIONS_MORE',
    hint: 'Quality plan phase 3 (Q18). On: Play again is the one main button; All modes and Home sit under it; More opens Challenge a friend, Share proof and the way back to Venice, the city or the coast. Every button is 48 px tall and keeps the controller focus ring. Off: the six pills in two rows, exactly as before. Read when the end card opens.',
  },
  {
    // quality plan phase 3, the decision card of 2026-12-29: ships 1 (owner: "Same arrangement as the other 13 modes"); 0 = each bar as before
    id: 'ui.scoreBarsOne', label: 'Big Air, sprint, Brain Brawl, the timing games, the Duel: score left, clock or round right (1) / each as before (0)', def: 1, min: 0, max: 1, step: 1, unit: '', group: 'In-game screens',
    source: 'lib/ui/inGameKit.ts SCORE_BARS_ONE',
    hint: 'Quality plan phase 3 (slice 8). On: the five modes that wrote their own top row draw it like the other 13: the score at the left end, the clock or the round at the right end, the mode\'s own readouts between or under. Off: each exactly as before. Words and numbers do not change. The Duel only shows this row when its fight bars are off.',
  },

];

export const FEEL_KNOB_BY_ID: ReadonlyMap<string, FeelKnob> = new Map(FEEL_KNOBS.map((k) => [k.id, k]));

/** Decimal places of a step (0.05 → 2, 0.001 → 3, 1 → 0). */
export function stepDecimals(step: number): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot < 0 ? 0 : s.length - dot - 1;
}

/** A value made safe for a knob: finite, inside [min, max], on the step grid. null for anything that is not a finite number. */
export function clampKnob(k: FeelKnob, v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const c = Math.min(k.max, Math.max(k.min, v));
  const onGrid = k.min + Math.round((c - k.min) / k.step) * k.step;
  return Number(Math.min(k.max, Math.max(k.min, onGrid)).toFixed(stepDecimals(k.step)));
}
