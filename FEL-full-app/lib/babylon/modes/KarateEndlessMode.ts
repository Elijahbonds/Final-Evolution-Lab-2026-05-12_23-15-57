// KarateEndlessMode v6 — "AGENT WAVES." REPLACES the M45 file. A structural
// rebuild toward the third-person action-horde feel: you (and an ally)
// against escalating waves of identical, suited pursuers in a stylized
// digital arena. Four concrete systems, all new:
//   1. THIRD-PERSON OVER-THE-SHOULDER CAMERA — CameraDirector's new
//      'fightShoulder' preset (COMBAT-AI), locked behind your facing direction
//      rather than the nearest-enemy midpoint, the way action games frame
//      combat instead of a fighting-game side-view.
//   2. CO-OP-READY ALLY — a second fighter built on PlayerSlot (M48): today
//      driven by a simple always-on AI (PartnerAISource), but because both
//      bodies already read from the same ControlSource abstraction, turning
//      this into real two-player co-op later is "implement
//      NetworkInputSource against a transport," not "rewrite combat." Same
//      honest scope boundary M48 drew for basketball.
//   3. DODGE WITH A REWARD WINDOW — quick-tap BLOCK (X) instead of holding
//      it: a directional dodge roll with real i-frames, and slipping a
//      strike at the last instant triggers a brief slow-motion beat local
//      to this mode (not a global engine hijack) — the "you weren't fast
//      enough" moment these games are built around.
//   4. HORDE-SCALE WAVES — bigger counts, faster ramp, and every new enemy
//      materializes with a glitch-burst spawn-in instead of just appearing.
//
// KARATE-NEO-COOP (2026-09-07) — the owner's eye on the live soft-OPEN: "co-op beat-em-up, waves of hordes, feel like
// Neo, Matrix slow-mo juice, NOT knocked down so easily, clean". Measured per rendered frame before this pass (fake
// pad, 24 s): the hero was DOWN 0.16 s after START on the first touch and spent 20 of the 24 s on the floor (three
// downs from three contacts — the one-tap the owner rejected); an agent that had touched you stood in idle_stand at
// 0.24 m for the rest of the wave (contact → MobSteering's `onContactResolved` → idle forever: the zombie); a KO'd
// agent stood back up into the stance while it sank (neverBindPose's chain after the knockdown); 0 slow-mo beats.
// The LOGIC lives in core/NeoCombatCore (pure, headless-tested by scripts/karate-neo-tests.ts); this file renders it:
//   · TOUGHNESS (PlayerVitals): an HP pool — an agent's STRIKE (not its touch) costs enemyHitDamage(wave) (18 → 26,
//     the kick ×1.4), a landed hit buys VITALS.hurtIframeSec (the horde cannot double-tap), the guard chips and floors
//     at 1 (a guard never drops you), HP regens after HP_REGEN_DELAY_SEC out of contact, a revive restores
//     VITALS.reviveRatio with VITALS.reviveIframeSec. DOWN only at 0.
//   · AGENTS ATTACK, READABLY (EnemyBrain): contact starts a WIND-UP (karate_windup_hold, a held telegraph), then the
//     strike clip with the hit on the clip's contact beat, then a recovery in the stance, then the chase again. At most
//     maxAttackers(wave) agents wind up at once; the rest ORBIT in the guard step (ENEMY_ATTACK.orbitSpeed) and press
//     again; the pack fans out (separate()). A BeatOwner per agent is the ONE owner of its clips (MobSteering reports
//     loco through a hook, never plays); they chase on the guard step, not the shared jog.
//   · MATRIX SLOW-MO (SlowMoLatch): one clock on the gameplay dt AND scene.animationTimeScale (the bodies themselves
//     slow — dt-scaling alone left every clip at full speed), latched once with a cooldown, short: a perfect dodge, a
//     heavy KO, the jab-jab-UPPERCUT finisher (ComboTracker), the wave clear, the chi burst (the player's special —
//     always fires). Never a soft freeze: input runs, the camera runs.
//   · REAL MOVES: jab / kick / heavy are the GLB clips; the dodge is the authored slip (karate_evade) with a stick held
//     and the bullet-time LEAN (karate_lean_dodge) with none; a perfect read is the lean in slow motion.
//   · PERKS / PICKUPS (PerkShop, DropDirector): the between-wave shop is REAL (◀ ▶ browse, A buy, B fight, SHOP_SEC),
//     priced in the run's shards; KOs drop shards, a chi orb every fourth, a health orb when you are hurt (with pity);
//     a wave clear drops DROPS.waveClearShards — walk over them.
//
// IP NOTE: built to match the requested FEEL (third-person combat vs waves
// of identical suited pursuers, a slow-motion dodge) using entirely
// original naming, dialogue-free enemies, and a cyan/white palette — no
// franchise names, characters, or their specific green-code visual motif
// appear anywhere in this file, consistent with this project's standing
// original-content-only rule (already enforced for NeuroArena/Who Scene It).

import { HORDE_TURNS, clearOfHero, hordeTurnsOn, mayGoIn, mayPress, mayStart, ringOf, ringStep } from '../core/HordeTurns';   // lane/lock-swarm
import { aimTurn, STRIKE_READS, strikeSyncOn } from '../combat/strikeReads';   // lane/fight-moves
import { evadeWay, modeStrikesOn, OUT_OF_ROLL_SEC, outOfDodge, reachDist } from '../combat/modeForms';   // lane/fight-moves
import { cloneForTint, SLOT_KEYS } from '../core/playerIdentity';   // EYE SORES: the agents wear a kit, their skin stays skin (IMPROVE 2026-10-06: from a cache, dressAgent)
import { stepFeet } from '../core/fightFootwork';
import { mountPlayerRing, type PlayerRingHandle } from '../visual/PlayerRing';   // PLAYER RING (owner): who you are, and the gauge at your feet
import { readPlayerIcon } from '../visual/playerIcon';
import { prqMaxHp, prqSpeedMult } from '../core/PrqVitals';
import { prqGrade } from '../../prq';
import { mookMaxHp, damageMook, mookHp01, mookBarHex } from '../core/MookHealth';
import { EvadeMoves } from '../core/EvadeMoves';
import { FOCUS, FocusMeter, WALL_RUN, wallRunAvailableOn, startWallRunOn, wallRunOnAt, wallRunOnSide, startWallKick, wallKickAt, kickHits, type WallRunOn, type WallKickState } from '../core/MatrixFocus';   // MATRIX FOCUS (2026-09-18)
import { readCombatArena, arenasFor, arenaClamp, knockTo, hazardAt, spawnRadius, describeArena, insideBy, crowdRing, CROWD_GAP, CROWD_PHASE, ROPES, type CombatArena, type ArenaWall } from '../combat/arenas';   // COMBAT ARENAS (2026-09-18)
import { buildArena, type ArenaHandle } from '../combat/arenaBuild';
import { mountCinemaRig, type CinemaRig } from '../combat/cinemaRig';   // WAVE 3 (lane/w3-present): the 100th-KO finisher is a cinematic camera laid OVER the Hundred camera's frame (which is untouched)
import { finisherAt, bearingAbout } from '../combat/fightShots';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import { mountCombatFx, hitKindOf, auraLevel, uncastShadow, type CombatFx } from '../combat/combatFx';   // VISUAL PASS (2026-10-13): the hit language, the chi aura, the agents' arrival ring
import { mountPresentation, type Presentation } from '../combat/presentation';   // the chi burst's grade swing, speed lines, the impact frame
import { HORDE_WINDOW_SEC } from '../core/DodgeRead';
import { Color3, Matrix, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, Vector3, type Material, type TargetCamera } from '@babylonjs/core';
import { CharacterLibrary, type SpawnedCharacter } from '../core/CharacterLibrary';
import { Mob, MobPool, STEERING_PRESETS } from '../core/MobSteering';
import { HundredCamera, limitCameraStep, type Foe as CamFoe } from '../core/HundredCamera';   // CAM-FIXES (2026-10-13): the damped, continuous crowd shot
// BIOMECH-WAVE2 (2026-09-09) — the game-wide bar on the gauntlet (SPEC-FEL-BIOMECH-GAMEWIDE G1–G6). Two findings:
//   G1/G4  a strike SNAPPED the fighter onto the nearest agent in one frame (`player.root.rotation.y = atan2(to)` at
//          the top of `strike()`, up to 180° in a single frame with the swing clip already crossfading in) — the exact
//          "random mid-clip pop that inverts facing" the spec names. It is a TURN now: aimed on the press, and slewed
//          to arrive inside the strike's own 150 ms startup so the arc test still measures the line it committed to.
//   G5     nothing in the mode touched the thoracic chain or the head, so the hero and the ally never looked at the
//          horde — the Posture Poses layer now carries them (the agents keep the clip-only body they had: up to 20
//          rigs a wave is not a budget this layer belongs in, and their read is the WIND-UP silhouette, not the chest).
import { mountPostureLayer, type PostureLayer } from '../anim/PostureLayer';
import { combatPose, COMBAT_INPUT_IDLE, type CombatPostureInput } from '../core/CombatPosture';
import { BodyMotion, dynamicPose, COMBAT_DYNAMIC } from '../core/DynamicPosture';   // footwork answers its MOTION
import { slewYaw, wrapYaw } from '../core/Biomech';
import { neverBindPose } from '../anim/importSanitizer';
import { installSafePlay, SPORT_CLIP } from '../anim/clipRegistry';
import { applyInertialBlend } from '../anim/inertialize';   // GAMEPLAY-CLEAN P2 #2
import { fightTally, resetFightTally, fightTallyStats } from '../combat/fightTally';   // lane/fight-perf: the Performance Grade's counts
import { mountFightSetBatcher } from '../combat/fightSetBatch';   // lane/fight-perf: the set's twin pieces on a phone
import { hordeBakedBody, hordeFullNear, hordePhoneBodies, hordePhoneCrowd, hordePhonePlain } from '../combat/fightPhone';   // lane/fight-perf: the horde's lighter, plain bodies on a phone
import { rememberHips, standUp } from '../combat/hordeReuse';   // lane/fight-b (combat.hordeStandUp)
import { perfLiveSnapshot, perfLiveSource } from '@/lib/performance-grade/live';   // lane/fight-perf: the Performance Grade's live tally (the HUD chip, the end card)
import { CombatAnimTree, type CombatAnimInput, type StrikeWeight } from '../anim/combatTree';
import { BeatOwner } from '../anim/beatOwner';
import type { ControlSource, Intent } from '../core/PlayerSlot';
import { PlayerSlot, LocalInputSource } from '../core/PlayerSlot';
import { attachNetplay, type NetplayHandle } from '../../net/attach';   // opt-in co-op: ?net=<room>
import { SoundKit } from '../audio/SoundKit';
import { refuse } from '../core/Refusal';   // SCORECARD CONTROLS: a press a rule forbids is answered, not swallowed
import {
  BASELINE_RATINGS, ratingsFrom, ratingsForBand, routeFor, routeHitStopMs, routeShake, cancelWindowSec,
  type FightRatings, type RouteStrike,
} from '../core/FighterStyle';   // the same named routes the duel modes use, read for a CROWD
import { EffectsKit } from '../visual/EffectsKit';
import { Onlookers } from '../visual/Onlookers';
import { VenueKit } from '../visual/VenueKit';
import { mountVenue, type VenueHandle } from '../core/NexusVenue';  // M74
import type { ModeContext, ModeDefinition } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import { KARATE_CONFIG as CFG } from './modeConfigs';
import {
  hordeLiveCap, canTopUp, waveDone, HUNDRED_PHONE_ONLOOKERS, hordeSpeedMult, capWarning, waveLesson,
  PARTNER_STRIKE, partnerTarget, PARTNER_MAX_HP, chasesPartner, partnerHitDamage,
} from '../core/HundredPacing';   // IMPROVE (2026-10-06)
import { markShadowMover } from '../scene/ShadowCache';   // lane/fight-b
import { mountHordeBodies, type HordeBodies } from '../combat/hordeBody';   // lane/fight-b: the horde's one-mesh bodies on a phone (perf.hordeBakedBody)
import { waveSpec, spawnRing, DownRevive, REVIVE_RANGE, inArc, CROWDCLEAR_RADIUS, CROWDCLEAR_MIN_SURROUNDED } from '../core/OnslaughtCore';
import {
  PlayerVitals, VITALS, enemyHitDamage, SlowMoLatch, SLOWMO, type SlowMoKind,
  EnemyBrain, ENEMY_ATTACK, windupSecFor, maxAttackers,
  DropDirector, DROPS, type DropKind, PerkShop, NEO_PERKS, NEO_PERKS_TIER2,
} from '../core/NeoCombatCore';
// THE-HUNDRED-COMBAT-DYNAMICS (2026-09-14) — the feel layer: cancel + queue, the string book, crowd stun, redirect, the
// body throw. Pure and tested in core/HordeDynamics(.test); this file only renders it. See that header for the base
// measurement (12 presses → 3 swings: nine eaten by a full-clip lock under a 140 ms buffer).
import {
  StringBook, StrikeQueue, STRIKE_TIMING, QUEUE_SEC, MOVES, THROW, FLINCH_SEC, TARGET,
  pickTarget, stickDirTo, lungeFor, crowdStun, pathHits, pickGrab,
  type HordeMove, type StrikeBtn,
} from '../core/HordeDynamics';
// MOVEMENT PLAY P7 (2026-09-25): the body's own strikes, guard and dodges — behind its flag until the live probe measures 0
// misfires (bodyFightFlags; READY says "coming" meanwhile)
import { BodyFightDriver, DefenseLedger, DeferredHits, BodyDriveTracker, PadBlock, BODY_HORDE_PERFECT_SEC, FIGHT_CLAIMS, FIGHT_CARD_LINES } from '../combat/bodyFight';
import { bodyFightOn } from '../combat/bodyFightFlags';
import { readBodyKicks } from '@/lib/move/bodyPlayChoice';
import type { BodyEvent } from '@/lib/pose/BodyReader';
import type { BodyView } from '../core/ModeHarness';
import { readBlend, blendTraits, blendName, SCHOOLS } from '../combat/schools';
import { hordeStyle, type HordeStyle } from '../combat/loadout';
import { styleVariant, styleLabel, hasRootTrack, styleMotionOf } from '../anim/styleMotion';   // the picked style's own moves (2026-09-15)
import { Freeflow, type FlowEvent, type FlowBroken } from '../core/Freeflow';
import { combatUltimatesOn, combatBars2On, supersOf, type SuperDef } from '../combat/supers';   // lane/combat-hud: the three-tier supers (combat.ultimates), the shared bars (combat.bars2)
import { mountSuperDirector, type SuperDirector } from '../combat/superDirector';
import { mountOverheadBars, type OverheadBars, type OverheadIn } from '../combat/overheadBars';   // THE HUNDRED: Arkham freeflow — the count means something

/**
 * THE PLAY AREA — the history behind the arena's size (the size itself is data now: the picked arena's shape in
 * combat/arenas.ts, grown by ARENA_SCALE; this file kept a `const ARENA_RADIUS = 7.5` nothing read until 2026-10-06).
 *
 * It is INSET from the mat. The camera's bounds come from the ground mesh, so a play area the same size as
 * the mat leaves it nowhere to stand: at the old ±8 on a 16x16 mat the camera was
 * clamped to ±6.8 and ended up 1.2m behind a player at the edge, putting them out
 * of frame. 7.5 on a 24x24 mat kept 3.3m clear behind the fightShoulder rig at
 * its 3.1m predecessor; at 4.0 m × HUNDRED_CAM_PULL the mat's 12 m half-extent still cleared. IMPROVE (2026-10-06):
 * ARENA_SCALE 1.25 makes that a 9.375 disc on a 30x30 mat (floorHalf grows with it), 5.6 m clear, and
 * scripts/fight-balance-tests D holds every arena's furthest point plus the camera's pullback inside its floor.
 *
 * The fighter is held inside a DISC, not a square. A square clamp has corners, and a corner is the one place a
 * facing-derived camera at a 3.1m radius cannot swing behind its subject:
 * every [FEL-FRAME] this mode had left was a fighter pinned at (+-7.5, +-7.5).
 * Karate VS is fought on a disc for the same reason, and the venue now paints
 * this ring on the mat so the edge is seen rather than only felt.
 */
const STANCE = SPORT_CLIP.karateStance;
// ANIM-READABILITY (combat, 2026-09-07): the player and the partner are driven by the CombatAnimTree, the ONE owner of
// their clips — the same jumble Karate VS had (a per-frame stance / step play racing the strike's onEnd chain, the
// knockdown cut to 0.08 s by the per-frame stance, guard steps on the spot). KARATE-NEO-COOP: the agents are owned by
// a BeatOwner each (stance / guard step / wind-up loops, strike / knockdown beats) — MobSteering never plays a clip here.
const IDLE_CLIP = 'karate_idle_stance';
const SHOVED_STEP_MPS = 1.0;   // ANIM-WIRING (new, visual only): moved faster than this, a standing agent steps
const AGENT_STEP = SPORT_CLIP.combatStep;          // the chase: guard up, a fighter's step (was the shared jog)
const AGENT_WINDUP = SPORT_CLIP.karateWindup;      // the telegraph: rear fist chambered, weight back (a HOLD)
const AGENT_FLOOR = 'karate_floor_hold';
const LEAN_DODGE = 'karate_lean_dodge';            // the bullet-time lean (dodge with no stick held)
const DODGE_SLIP = 'karate_evade';                 // the directional slip (the tree's default — authored, not the football juke)
const IMPACT_SEC = 0.24, STRIKE_MAX_SEC = 1.5, REACT_SEC = 0.32;
type Strike = { weight: StrikeWeight; clip: string; until: number; distM?: number } | null;
// THE HORDE GRAMMAR (owner lock 2026-09-03: Matrix Revolutions / Pirate
// Warriors). Every strike hits EVERYONE in its arc; the heavy LAUNCHES, and an
// airborne enemy is helpless and takes JUGGLE_DAMAGE_MULT. Before this each
// strike resolved against the single nearest enemy — a queue of duels.
const STRIKES = {
  A: { clip: SPORT_CLIP.karateJab, dmg: 12, range: 1.5, arcDeg: 100, launch: false },
  B: { clip: SPORT_CLIP.karateKick, dmg: 18, range: 1.9, arcDeg: 150, launch: false },
  Y: { clip: SPORT_CLIP.karateHeavy, dmg: 24, range: 1.6, arcDeg: 90, launch: true },
} as const;
/** THE-HUNDRED: ground speed (m/s) — was 3 (2.83 measured under the stride filter). The horde is circled, not walked. */
const MOVE_SPEED = 4.4;
/** RESULTS-TRUTH / GC-F1: a horde run always posts — three minutes on the clock, then the card. */
const HUNDRED_SESSION_CAP_SEC = 180;
/** A held stick cuts a swing's recovery this long after its cancel point (the jab keeps its extension on screen). */
const MOVE_CANCEL_EXTRA_SEC = 0.1;
/** The ring the crowd stun throws (unlit, on the floor): peak radius is the move's stun radius. */
const SHOCK_SEC = 0.32;
/** The running hit count decays after this long without a hit (the Musou number). */
const HIT_CHAIN_MS = 1400;
/** A takedown reaches the nearest body this close (metres). */
const TAKEDOWN_REACH = 2.8;
/** The partner revives this many knockdowns in a run; the next one is out. */
const MAX_REVIVES = 2;
/** A launched body is helpless for the knockdown and the get-up (the two captures, 0.7 s + 1.05 s, less the blend). */
const LAUNCH_FLOOR_SEC = 1.6;

// horde sizing — deliberately bigger/faster than the old wave-survival pace
// A+ identity P0 (PM brief 2026-09-06): ONE SOLID STRIKE DROPS A BODY. No enemy HP pool, no chip — the wave escalates
// by count and speed, never by sponge. (hpBase 22 / hpPerWave 4 made jab 12 / kick 18 chip and only heavy one-tapped.)
const DODGE_TAP_MS = 220;          // hold longer than this = block, not dodge
const DODGE_IFRAME_SEC = 0.38;
const DODGE_DISTANCE = 3.2;
const WALL_JUMP_SEC = 0.72;        // the jump back off the wall: the flip's own length, so its safe frames are unchanged
const DODGE_SLIDE_SEC = 0.36;      // the slide, on the GAME clock — a perfect read stretches it with the slow-mo
// The perfect-read window now lives in core/DodgeRead alongside the duel's, so the two cannot drift apart
// unnoticed — they are deliberately different sizes (a horde is not one telegraph) and that difference is
// documented there rather than being an accident of two files.
// (M45 had this backwards: it rewarded a strike landing in the LAST 90 ms — a dodge thrown 0.3 s early.)
const PERFECT_WINDOW_SEC = HORDE_WINDOW_SEC;

// ── KARATE-NEO-COOP: the player's toughness (VITALS in NeoCombatCore) + what only the renderer knows ──
const HP_REGEN_DELAY_SEC = 3.5, HP_REGEN_PER_SEC = 4;   // out of contact the pool refills — a beating survived, not attrition
const ORBIT_SEC = 0.34;            // a capped-out agent circles this long before it presses again (0.5 → 0.34, 2026-09-19)
const AGENT_STRIKE_ARC_DEG = ENEMY_ATTACK.arcDeg + 20;  // the renderer's arc is a hair wider than the core's (the hit-check happens on a body that may have stepped)
const AGENT_TURN_RATE = 9;         // rad/s — a wound-up agent tracks you
/** The middle of each band, for re-deriving the grade's own speedMult from a band name. */
const BAND_SCORE = { RECOVERING: 20, READY: 50, PRIMED: 70, ELITE: 90 } as const;
/** The floating health bar: width in metres and how far above the root it rides. */
const BAR_W = 0.62, BAR_Y = 2.05;

// M110 — CHI BURST. The chi meter (filled by hits/dodges) used to top out at
// 100 and do nothing. It now powers a screen-clearing special: at full chi,
// press R1 to knock back + heavily damage every enemy in range, then chi
// resets. Code-level rollback: flip CHI_BURST_ENABLED to false.
const CHI_BURST_ENABLED = true;
const CHI_BURST_RADIUS = 4.6;
const CHI_BURST_KNOCKBACK = 3.4;

// ── pickups (DropDirector decides WHAT drops; this is how they look and how close you walk) and the shop ──
const PICKUP_BOB_HZ = 1.6;
const SHOP_SEC = 5;                            // the between-wave window; B fights early (8 s was a third of a horde run standing still, measured)
const PICKUP_STYLE: Record<DropKind, { hex: string }> = { shard: { hex: '#FFC53D' }, chi: { hex: '#22d3ee' }, health: { hex: '#7CFFB2' } };

interface Enemy {
  mob: Mob; anim: BeatOwner; /** ANIM-WIRING: where it was last frame and how fast it is being moved; `stepping` = the guard step is that move's */ at?: { x: number; z: number; v: number }; stepping?: boolean; brain: EnemyBrain; hp: number; maxHp: number; /** launched: helpless and takes more until this timestamp */ airUntil: number;
  /** The floating health bar over this body (2026-09-14). Null until the first hit — a full bar on an
   *  untouched mook is eight bars of clutter the player has not earned any information from yet. */ bar: Mesh | null;
  /** capped out of a strike: circling until this game-clock time (0 = not orbiting) */ orbitUntil: number; orbitDir: 1 | -1;
  /** THE-HUNDRED: staggered (helpless, steering held) until this GAME-clock time; 0 = standing */ stunUntil: number;
  /** game-clock time of the last hit this body took (a freshly hit body is grabbable) */ hitAt: number;
  /** in the hero's hands (or in flight): out of the brain, the steering, the arcs and the targeting */ carried: boolean;
  /** Counter cue while a strike is about to land, and an arrow when the body is off screen. */ cue: Mesh | null; arrow: Mesh | null;
  /** lane/lock-swarm: since when it is off the screen (0 = seen), when it began to wait, and its ring (0 = the old shuffle). */ offAt: number; orbitAt: number; ringM: number; /** its turn to step in */ goIn: boolean; ringI: number;
  /** IMPROVE (2026-10-06): the hp fraction the bar last showed (-1 = none yet): the bar recolours only when it moves */ barK: number;
  /** IMPROVE (2026-10-06, #15): this body hunts the PARTNER while it stands (chasesPartner) — the rest come for you */ onAlly: boolean;
}
interface Pickup { kind: DropKind; mesh: Mesh; life: number; phase: number }
/** A tween on the GAME clock (so slow-mo stretches the sink, the knockback, the slide — one clock, not two). */
interface Tween { t: number; dur: number; step: (k: number) => void; done?: () => void }

// ── Ally: a self-contained AI ControlSource. Doesn't reuse PlayerSlot's
//    basketball-flavored AIBehavior (ball/hoop shape doesn't fit melee) —
//    this is the melee equivalent, same ControlSource contract so it slots
//    into PlayerSlot identically. KARATE-NEO-COOP: a downed ally comes first —
//    the partner runs to you and stands on the revive (the co-op beat). ──────
class PartnerAISource implements ControlSource {
  private cooldown = 0;
  constructor(private self: () => Vector3, private nearestEnemy: () => Vector3 | null, private range: number, private downedAlly: () => Vector3 | null = () => null, private selfDown: () => boolean = () => false) {}
  poll(dt: number): Intent {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const neutral: Intent = { moveX: 0, moveY: 0, sprint: false, action: false, actionHeld: 0, pass: false, steal: false };
    if (this.selfDown()) return neutral;   // IMPROVE (2026-10-06): on the floor it waits for you
    const ally = this.downedAlly();
    if (ally) {
      const to = ally.subtract(this.self()); to.y = 0;
      const dist = to.length();
      if (dist > REVIVE_RANGE * 0.7) { const dir = to.normalize(); return { ...neutral, moveX: dir.x, moveY: -dir.z, sprint: true }; }
      return neutral;   // in range: the channel runs (the mode counts it)
    }
    const target = this.nearestEnemy();
    if (!target) return neutral;
    const to = target.subtract(this.self()); to.y = 0;
    const dist = to.length();
    if (dist > this.range) {
      const dir = to.normalize();
      return { ...neutral, moveX: dir.x, moveY: -dir.z, sprint: dist > 4 };
    }
    const attack = this.cooldown === 0;
    if (attack) this.cooldown = 0.9 + Math.random() * 0.4;
    return { ...neutral, action: attack };
  }
}

export const KarateEndlessMode: ModeDefinition = (() => {
  let karateVenue: VenueHandle | null = null;  // M74
  let crowd: Onlookers | null = null;   // L4 — the gauntlet's audience
  let player: SpawnedCharacter, partner: SpawnedCharacter;
  let playerSlot: PlayerSlot, partnerSlot: PlayerSlot, localSource: LocalInputSource;
  /** Null unless ?net=<room>. The PARTNER is the remote seat here — this is co-op, not versus. */
  let net: NetplayHandle | null = null;
  let pool: MobPool;
  let enemies: Enemy[] = [];
  let wave = 0, kos = 0, totalKos = 0, chi = 0;
  // lane/fight-perf: the grade's counts (combat/fightTally.ts: my blows landed, the CHI BURST and the supers that connected; blocks and
  // clean hits taken are the mode's own `stats`) and the live tally's drop; the fight reads none of it
  const perfT = fightTally(0); let perfDrop: (() => void) | null = null;
  let setBatchDrop: (() => void) | null = null;   // lane/fight-perf: the set's twin pieces batched on a phone (perf.fightPhoneSet)
  /** The mode's own counts (`stats`, kept for the whole session) as they stood when this run began: the grade reads this run's share. */
  const perfBase = { taken: 0, blocked: 0, reads: 0 };
  // KARATE-NEO-COOP: the core's objects (NeoCombatCore) — the mode renders them
  // THE POOL IS THE ATHLETE'S NOW (2026-09-14). VITALS.maxHp was a flat 100 for everyone, and prqGrade has
  // published a speedMult per band this whole time that nothing read. Rebuilt at load once the band is
  // known; a guest has none and is treated as READY, never penalised -- see core/PrqVitals.
  let vitals = new PlayerVitals();
  /** Movement multiplier from the band, 1 for a guest. Multiplies the perk tree's own, never replaces it. */
  let prqSpeed = 1;
  const slowmo = new SlowMoLatch();
  // MATRIX FOCUS (owner 2026-09-18, "add enter the matrix physics and combat"): bullet time you HOLD on the right trigger. The
  // room runs at FOCUS.worldScale on its own clocks (the enemies' and the partner's animators, the game clock) while the
  // hero moves and swings at his own (dtHero, his animator at heroScale) — the strikes come at you slow enough to step
  // around, yours land at full pace and LAUNCH. Inside Focus, L1 at the arena's edge is a WALL RUN along it and the next
  // press (or the run's end) is the KICK off it back through the pack. The latch above stays the game's own beats.
  const focus = new FocusMeter();
  let focusHeld = false, focusHud = -1, focusHudOn = false;
  let wallRun: WallRunOn<ArenaWall> | null = null, wallKick: WallKickState | null = null, wallKickY0 = 0;
  // THE ARENA (2026-09-18): picked on the splash (combat/arenas.ts) and re-read at load — the factory body runs at SSR. Its
  // shape is the clamp, its walls are what the wall run takes, its edge decides whether a shove stops, bounces or falls.
  let arena: CombatArena = arenasFor('karate')[0];
  let arenaHandle: ArenaHandle | null = null;
  let fx: CombatFx | null = null, pres: Presentation | null = null;   // VISUAL PASS: pooled hit sparks / rings / auras; the whole-screen beats
  // WAVE 3: THE HUNDREDTH KO — a finisher camera (combat/fightShots.finisherAt): a slow orbit round the fighter and the body that fell. It is an
  // overlay on the render (combat/cinemaRig), so the Hundred camera (CAM-FIXES / HundredCamera, #220) keeps running underneath, unedited, and the
  // frame after the last cinematic one is its own. Once a run, at the 100th KO, never under reduced motion.
  const HUNDREDTH_KO = 100;
  let cin: CinemaRig | null = null;
  // lane/combat-hud: the supers (combat.ultimates: Y with the stick back = the SPECIAL, Y on a low staggered body = the FINISHER, R1's
  // CHI BURST = the ULTIMATE, now once a wave) and the DOM bars over hurt bodies (combat.bars2, in place of the mesh bars). null at 0.
  let sups: SuperDirector | null = null, domBars: OverheadBars | null = null;
  const domBarList: OverheadIn[] = [];
  let finDone = false, finT = 0, finFallen = { x: 0, z: 0 }, finBearing = 0;
  let hazardTickAt = -1e9;
  const heroVel = new Vector3();
  const heroFeetS = new Vector3();   // GAMEPLAY PASS: the ramped run (fightFootwork); `vel` stays the stick's wish
  const matrixStats = { wallRuns: 0, wallKicks: 0, kickHits: 0, focusStrikes: 0 };
  const enemyLastPos = new Map<Enemy, Vector3>(); let roomMps = 0, heroMps = 0; const heroLastPos = new Vector3();   // MATRIX telemetry: who is moving at what speed
  const FOCUS_TINT = 'rgba(16, 70, 34, 0.75)';
  // THE-HUNDRED: the string book replaces the jab-only ComboTracker (A A A is still the uppercut finisher, now one of six
  // strings); the queue holds a press made before the swing's cancel point.
  const book = new StringBook();
  const queue = new StrikeQueue();
  /** The GAME clock (slow-mo scaled). Strike timing lives on it — the hit used to land on a real-time setTimeout. */
  let gameSec = 0;
  let strikeSeq = 0, strikeStartedAt = -Infinity, strikeMove: HordeMove | null = null, strikeHitDone = true;
  /** The body in the hero's hands. `swinging` while the 360 sweep runs. */
  let carry: { e: Enemy; since: number; swinging: boolean } | null = null;
  let shockRings: { mesh: Mesh; t: number; r: number }[] = [];
  /** SCORECARD VISUALS (2026-09-15): WHICH ONE IS ME. The frame review could not find the hero inside a mob of identical
   *  bodies — a ring on the floor under the player, the one thing a beat-em-em-up crowd cannot cover. */
  let youRing: Mesh | null = null;
  let ring: PlayerRingHandle | null = null;   // PLAYER RING (owner): the hp gauge at the feet + the creator glyph — replaces the bare torus
  let turnClock: { at: number; deg: number } | null = null;
  /** L1 pressed inside a swing before its hit: the grab waits for the hit (QUEUE_SEC), like a queued strike. */
  let grabQueuedAt = -Infinity;
  const dyn = { swings: 0, cancels: 0, queued: 0, eatenPresses: 0, redirects: 0, maxTurnDeg: 0, lunges: 0, stuns: 0, stunnedMax: 0, flinches: 0, grabs: 0, weaponSwings: 0, throws: 0, weaponHits: 0, lastMove: '', lastString: '', lastRedirect: '', lastGrabMiss: '', bowled: 0 };
  /** DYNAMIC POSTURE for the hero's footwork. A horde mode is ALL circling — you are always moving around bodies —
   *  so a flat, unbanked body is most of what the mode looks like. Exertion comes off the vitals: a fighter deep in a
   *  wave on low health carries himself like it. */
  const meMotion = new BodyMotion();
  /** The hero's planar speed in m/s this frame, for stride matching (animate() is handed normalised speeds only). */
  let myMps = 0;
  // ROUTES IN A HORDE. The duel modes pay a route off in DAMAGE, which is meaningless here: Endless is one solid
  // strike = one body down, by owner lock, so there is no damage to multiply. The horde's currency is how many
  // bodies you clear, so a completed route pays off in REACH AND ARC — the ender becomes a crowd move. That is
  // what makes a mixed-verb route worth learning in a mode where mashing one button already works.
  //
  // This sits ALONGSIDE the existing jab-jab-UPPERCUT finisher rather than replacing it: ComboTracker counts
  // LIGHT strikes and any other verb resets it, so the two cover different sequences and neither breaks.
  let myRatings: FightRatings = { ...BASELINE_RATINGS };
  let landed: RouteStrike[] = [];
  let lastLandAt = -Infinity;
  /** The Endless button -> the shared route vocabulary. */
  const ROUTE_KIND: Record<'A' | 'B' | 'Y', RouteStrike> = { A: 'jab', B: 'kick', Y: 'heavy' };
  const drops = new DropDirector();
  const shop = new PerkShop([...NEO_PERKS, ...NEO_PERKS_TIER2]);   // IMPROVE (2026-10-06, #20): a second tier in each slot
  let perks = shop.state();
  /** The school picked on the start-up screen, translated into this mode's grammar. Read in load(). */
  let style: HordeStyle = hordeStyle(SCHOOLS[0].traits);
  let hpShown = -1, lastHurtAt = -1e9;
  let hitWeight: StrikeWeight = 'light', hitUntil = 0;
  // Phase 8: down/revive, crowd-clear
  const myDown = new DownRevive();
  const partnerDown = new DownRevive();
  let revivingPartner = false;
  // IMPROVE (2026-10-06, #15): partnerDown / revivingPartner were never set — the revive-your-partner branch was dead and
  // co-op ran one way. The ally has a pool now, a share of the pack hunts it, and down it waits for YOU.
  let partnerVitals = new PlayerVitals(PARTNER_MAX_HP);
  let partnerOut = false, pLastHurtAt = -1e9, pHpShown = -1, pHitUntil = 0;
  let pHitWeight: StrikeWeight = 'light';
  /** #13: the partner's swing lands on its contact beat (game clock), aimed on the press. */
  let pHitAt = 0, pHitPending = false, pFace: number | null = null, pFaceRate = 0;
  const allyHunters = new Set<Mob>();
  const partnerUp = (): boolean => !partnerDown.downed;
  /** Where this body is going: the partner (a hunter, while the partner stands) or you. */
  const huntPos = (e: Enemy): Vector3 => (e.onAlly && partnerUp() ? partner.root.position : player.root.position);
  let timeShown = -1;
  let shards = 0;                      // the run's shards (dropped by the horde, spent in the shop) — the bezel's `coins`
  let shopOpen = false, shopUntil = 0;
  let clockSec = 0;
  let striking = false, blocking = false, dodging = false, bursting = false;
  // MOVEMENT PLAY P7: the body's fight read. A body strike is the move the body threw (the book advanced by pressMove, its
  // onset on the game clock); it waits in its own queue slot for the cancel point, as a press waits in the StrikeQueue
  // the READY screen's spin / jump kick opt-in, read when a kick is told: the toggle is offered after load (READY, or the
  // check over a pause), so a value read in load() would miss the player's tick for this match
  const bodyDriver = new BodyFightDriver({ kicksOptIn: () => readBodyKicks('karate') });
  const ledger = new DefenseLedger(), deferred = new DeferredHits(), drive = new BodyDriveTracker();
  const padBlock = new PadBlock();   // P7 (the review, 2026-09-26): the pad's X hold apart from the body's guard — a deferred hit meets both
  let bodyGuard = false;   // P7: the block is the body's (its guard up), to let go when the reader loses the guard
  let bodyQueued: { key: StrikeBtn; move: HordeMove; onsetSec: number; at: number } | null = null;
  let ctxRef: ModeContext | null = null;
  const bodyDriven = (): boolean => drive.driven(!!ctxRef?.body?.()?.read.tracking);
  let dodgeClip = DODGE_SLIP; let dodgeWay: number | undefined, dodgeSec = 0, dodgeEndSec = -1e9;   // lane/fight-moves
  // THE ONE VERB THIS MODE DID NOT HAVE (2026-09-14). Endless already owns the most developed dodge in the
  // game -- a directional roll with i-frames, the lean-vs-slip clips and a perfect read -- so it does NOT
  // take EvadeMoves' roll; it would be two rolls fighting over one body. It takes only the JUMP, which was
  // missing here as it was missing everywhere.
  const meAir = new EvadeMoves();
  let meTree: CombatAnimTree, partnerTree: CombatAnimTree;
  let myStrike: Strike = null, pStrike: Strike = null, impactUntil = 0, outFlag = false;
  let hitCount = 0, lastHitAt = 0;                 // the Musou number
  // FREEFLOW (owner 2026-09-15): the flow is kept by landing and reading, lost by whiffing near a body or getting hit. A
  // multiplier every 5, a meter the hits fill, a TAKEDOWN at 8 (L1). `hitCount` stays as the flow's mirror for the HUD's HITS.
  const flow = new Freeflow();
  const flowStats = { takedowns: 0, counters: 0, whiffBreaks: 0, hurtBreaks: 0, drops: 0, milestones: 0, clips: [] as string[] };
  /** The flow event → what a player sees and hears: the count, milestones with a camera beat, the takedown call. */
  function onFlow(ctx: ModeContext, fe: FlowEvent, label?: string): void {
    hitCount = fe.count; lastHitAt = now();
    pushFlowHud(ctx);
    if (fe.milestone) {
      flowStats.milestones++;
      ctx.camDirector.pulse?.(fe.milestone >= 20 ? 0.7 : 0.45, 0.28);
      SoundKit.play('powerUp', { pitch: 1 + Math.min(0.6, fe.milestone / 100), volume: 0.5 });
      flowBanner(ctx, `FREEFLOW ×${fe.milestone}${fe.mult > 1 ? ` · ${fe.mult}× POINTS` : ''}`, 900);
    } else if (fe.takedownUnlocked) {
      SoundKit.play('uiTick', { pitch: 1.5, volume: 0.6 });
      flowBanner(ctx, 'TAKEDOWN READY — L1', 1100);
    } else if (label) flowBanner(ctx, label, 650);
  }
  function onFlowBroken(ctx: ModeContext, br: FlowBroken | null): void {
    if (br) { if (br.reason === 'whiff') flowStats.whiffBreaks++; else if (br.reason === 'hurt') flowStats.hurtBreaks++; else flowStats.drops++; }
    hitCount = 0;
    pushFlowHud(ctx);
    if (!br || br.lost < 3) return;
    SoundKit.play('miss', { pitch: 0.8, volume: 0.45 });
    flowBanner(ctx, `COMBO ${br.reason === 'whiff' ? 'MISSED' : br.reason === 'hurt' ? 'BROKEN' : 'DROPPED'} ×${br.lost}`, 900);
  }
  let flowBannerUntil = 0;
  function flowBanner(ctx: ModeContext, text: string, ms: number): void {
    ctx.setHud({ banner: text }); flowBannerUntil = now() + ms;
    setTimeout(() => { if (now() >= flowBannerUntil - 5) ctx.setHud({ banner: '' }); }, ms);
  }
  function pushFlowHud(ctx: ModeContext): void {
    ctx.setHud({ hits: flow.count, flowMult: flow.mult(), flowMeter: Math.round(flow.meter * 100), flowReady: flow.takedownReady, flowBest: flow.best });
  }
  /** TAKEDOWN — the flow cashed in on the nearest body in reach: it ends outright, the hero throws the hammer fist, the
   *  crowd around staggers, and the whole beat is a slow-motion camera punch. Returns false when there was nothing to take. */
  function takedown(ctx: ModeContext): boolean {
    if (!flow.takedownReady || carry || myDown.downed) return false;
    const origin = player.root.position;
    let best: Enemy | null = null, bd = TAKEDOWN_REACH;
    for (const e of liveBodies()) { const d = Math.hypot(e.mob.char.root.position.x - origin.x, e.mob.char.root.position.z - origin.z); if (d < bd) { bd = d; best = e; } }
    if (!best) return false;
    const fe = flow.takedown(gameSec); if (!fe) return false;
    const tp = best.mob.char.root.position;
    faceTarget = Math.atan2(tp.x - origin.x, tp.z - origin.z); faceRate = 40;
    striking = true; strikeSeq++; strikeMove = MOVES.hammer; strikeStartedAt = gameSec; strikeHitDone = true;
    myStrike = { weight: 'finisher', clip: MOVES.hammer.clip, until: now() + STRIKE_MAX_SEC * 1000 };
    book.reset(); queue.clear();
    matrix(ctx, 'finisher');
    ctx.camDirector.pulse?.(0.9, 0.4);
    ctx.juice.hitStop(110); ctx.juice.shake(0.16, 260);
    SoundKit.play('impact', { pitch: 0.55, volume: 0.9 });
    best.hp = 0;
    landHit(ctx, best, true, 'finisher');
    stunCrowd(ctx, origin, 2.6, 0.8);
    stats.finishers++; flowStats.takedowns++;
    onFlow(ctx, fe);
    flowBanner(ctx, `TAKEDOWN ×${fe.count}`, 1000);
    return true;
  }
  // CAM-FIXES (2026-10-13): H8's discrete 'surrounded -> fightCrowd' preset flip is gone — the camera is one continuous, damped shot
  // (core/HundredCamera): crowd01 eases up and down, the facing and the aim are smoothed, a narrow screen pulls back. Its scratch:
  const hundredCam = new HundredCamera();
  const camFoes: CamFoe[] = [];
  const camFacing = new Vector3(0, 0, 1), camFocus = new Vector3(), camBefore = new Vector3();
  let camBaseFov = -1;
  let xHoldSec = -1, iframeSec = 0;
  let lastXTapSec = -1e9, lastDashSec = -1e9;   // STORM: the double tap, and the rush out of a dash
  let stickX = 0, stickY = 0;
  let lookX = 0, lookY = 0;   // R stick → camera look (MODE-STICK-FACE family, 2026-09-07)
  /** BIOMECH-WAVE2 G1: the yaw a committed strike is turning ONTO, and the rate that gets it there inside the startup. */
  let faceTarget: number | null = null, faceRate = 0;
  // THE SPIN LAYER (RECOGNISABLE ON SIGHT, 2026-09-15): a spinning move's whole-body turn, added AFTER the facing is written
  // and taken back before it is written again, so re-aiming and travel never see it and a 360 always comes back to the aim.
  let spinApplied = 0;
  let spinMove: { deg: number; sec: number; at: number; bear: number; hit: number } | null = null;
  /** BIOMECH-WAVE2 G5: the Posture Poses layer on the hero and the ally, and the bodies it is fed. */
  let mePosture: { layer: PostureLayer; dispose(): void } | null = null, partnerPosture: { layer: PostureLayer; dispose(): void } | null = null;
  const meBio: CombatPostureInput = { ...COMBAT_INPUT_IDLE }, pBio: CombatPostureInput = { ...COMBAT_INPUT_IDLE };
  let pickups: Pickup[] = [];
  let tweens: Tween[] = [];
  /** KO'd bodies still sinking out (IMPROVE 2026-10-06: dispose() finishes them — clearing `tweens` used to strand them). */
  const sinking = new Set<SpawnedCharacter>();
  const pVelS = new Vector3();
  let sceneRef: ModeContext['scene'] | null = null;
  // dev telemetry (the fake-pad probe reads scene.metadata.karateNeo) — counts, never gameplay
  const stats = { partnerDowns: 0, partnerRevives: 0, partnerHits: 0, downs: 0, strikesAt: 0, hitsTaken: 0, traded: 0, blocked: 0, dodged: 0, perfect: 0, finishers: 0, pickups: 0, shardsTotal: 0, perksBought: 0, orbits: 0 };

  const now = () => performance.now();
  /** The floor under a strike's aim turn (rad/s): a pivot on the balls of the feet, never a snap. */
  const STRIKE_TURN_RATE = 12;
  /** How fast the fighter turns onto a new travel line (rad/s): a 180° stick reversal is ~0.26 s of body, not one frame. */
  const TRAVEL_TURN_RATE = 22;   // THE-HUNDRED: was 12 (180° in 0.26 s) — 0.14 s now; a crowd fight turns on a dime
  const facingVec = () => new Vector3(Math.sin(player.root.rotation.y), 0, Math.cos(player.root.rotation.y));
  const tween = (dur: number, step: (k: number) => void, done?: () => void) => { tweens.push({ t: 0, dur, step, done }); };
  const clampDisc = (p: Vector3) => { arenaClamp(p, arena); };   // COMBAT ARENAS: the picked arena's shape, walls and pillars (was a bare disc)

  /** The Matrix beat. One clock: the latch counts real seconds; the gameplay dt and the scene's animation time both
   *  run at its scale while it holds. Latched once (cooldown in the core); the chi burst always fires. */
  function matrix(ctx: ModeContext, kind: SlowMoKind): boolean {
    if (!slowmo.fire(kind)) return false;
    ctx.scene.animationTimeScale = slowmo.scale;      // the bodies slow too — the read IS the bodies
    ctx.camDirector.pulse?.(kind === 'chiBurst' ? 0.8 : 0.55, SLOWMO[kind]);
    SoundKit.play('powerUp', { pitch: kind === 'perfectDodge' ? 0.6 : 0.5, volume: 0.45 });
    return true;
  }
  function endSlowMo(ctx: ModeContext): void { slowmo.reset(); ctx.scene.animationTimeScale = 1; }

  function publishHp(ctx: ModeContext, force = false): void {
    const shown = Math.round(100 * vitals.ratio);
    if (force || shown !== hpShown) { hpShown = shown; ctx.setHud({ hp: shown }); }
  }
  /** The shop's perk state, applied to the run. */
  function applyPerks(ctx: ModeContext, bought: string): void {
    perks = shop.state();
    vitals.setMax(perks.maxHp, bought === 'iron' || bought === 'iron2');    // IRON BODY (I and II) heals to full
    publishHp(ctx, true);
  }

  /**
   * IMPROVE (2026-10-06): REUSED RIGS. Every wave loaded 7–20 GLB rigs (accessories on) and disposed each one after its KO
   * sink — the WA-11 stagger below exists because N concurrent loads froze the frame. A KO'd body now PARKS when its sink
   * ends (its clips stopped, the root disabled) and the next spawn takes it: a new position, scale, kit colour, steering and
   * brain on the same skeleton, so after the first waves a wave start is mostly parked rigs and loads only the difference.
   * A fuller version would also drop the parked rigs' secondary-motion / foot-planting observers while they wait (they are
   * CharacterLibrary's) and pre-warm the rigs for the largest wave behind the first wave's spawn-in.
   */
  /** lane/fight-b (perf.hordeBakedBody, phone only): the agents' and the ring's one-mesh bodies; null = drawn as before. */
  let bodies: HordeBodies | null = null;
  const parkedRigs: SpawnedCharacter[] = [];
  /** Spawns in flight (a GLB still loading), bodies waiting for a rig under the phone cap, and that cap. */
  let spawning = 0, queuedSpawns = 0, liveCap = Infinity, waveCount = 0, runEpoch = 0, hordeSpeed = 1;
  /** This wave's opening bodies not yet handed to spawnEnemy (a later batch waiting out the WA-11 yield): still the wave. */
  let unlaunched = 0;
  /** Horde rigs that cost a frame now: standing, sinking out, or loading (parked rigs are disabled). */
  const rigged = (): number => enemies.length + sinking.size + spawning;
  const spawnAngle = (i: number, count: number): number => (i / count) * Math.PI * 2 + wave;
  /** A KO'd body's sink has ended: its rig goes on the shelf, and a body waiting under the cap comes in on it. */
  function parkRig(ctx: ModeContext, e: Enemy): void {
    const char = e.mob.char;
    sinking.delete(char);
    e.anim.reset();                                   // a beat's end raised by the stop below is ignored (token)
    char.animator.park();                             // every clip stopped, nothing started
    char.root.setEnabled(false);
    parkedRigs.push(char);
    pumpQueue(ctx);
  }
  /** Bodies queued under the phone cap come in as rigs free up (one at a time, each with its own spawn-in). */
  function pumpQueue(ctx: ModeContext): void {
    while (canTopUp(rigged(), queuedSpawns, liveCap)) {
      queuedSpawns--;
      const i = waveCount - queuedSpawns - 1;
      void spawnEnemy(ctx, spawnAngle(i, waveCount), i, false);
    }
  }

  /** Bring one body in. Resolves true when it LOADED a rig (a parked one is instant), false when it reused one. */
  async function spawnEnemy(ctx: ModeContext, angle: number, i: number, lightFx = false): Promise<boolean> {
    const epoch = runEpoch;
    const sr = spawnRadius(arena);
    const pos = new Vector3(Math.sin(angle) * sr, 0, Math.cos(angle) * sr); arenaClamp(pos, arena, 0.6);
    if (!clearOfHero(pos.x, pos.z, player.root.position.x, player.root.position.z)) { pos.x = -pos.x; pos.z = -pos.z; }   // lane/lock-swarm: never on top of the hero
    const skinTints = ['#a67c5b', '#8d6e52', '#c49a6c', '#7a5c3e', '#b88968'];
    const kitTint = CFG.enemyTints[(wave * 3 + i) % CFG.enemyTints.length];
    const spawnName = `horde_w${wave}_e${i}`;
    const scale = 0.92 + ((wave * 7 + i * 13) % 17) / 100;
    let char = parkedRigs.pop() ?? null;
    const loaded = !char;
    if (char) {
      char.root.position.copyFrom(pos);
      char.root.rotation.set(0, Math.atan2(-pos.x, -pos.z), 0);
      char.root.scaling.setAll(scale);
      char.root.setEnabled(true);
    } else {
      spawning++;   // counted against the cap while it loads
      try {
        char = await CharacterLibrary.spawn(ctx.scene, CFG.heroUrl, {
          position: pos, yawRad: Math.atan2(-pos.x, -pos.z),
          tint: skinTints[(wave + i) % skinTints.length],
          name: spawnName,
          accessories: !hordePhonePlain(ctx.scene),   // lane/fight-perf (perf.fightPhonePlain with perf.hordePhoneSet): a phone agents plain, a look cut
          scale,
          startClip: STANCE,
          modeId: 'karate',
          role: 'opponent',
          // lane/fight-perf (perf.hordePhoneBodies, phone only): an agent loads its LOD set's lighter body (LOD2, its KTX2 maps), the
          // way the Coast's townsfolk do; a body with no set loads as before. Its size, speed, health and moves are the same.
          ...(hordePhoneBodies(ctx.scene) ? { phoneLod: true } : {}),
          ...(bodies ? { noMerge: true } : {}),   // lane/fight-b: drawn by combat/hordeBody
        });
      } finally { if (epoch === runEpoch) spawning--; }
      if (epoch !== runEpoch) { char.dispose(); return true; }   // the run ended (or restarted) while it loaded
      neverBindPose(char.animator, STANCE);
      installSafePlay(char.animator, 'agent');
    }
    if (loaded) rememberHips(char.skeleton); else standUp(char.skeleton);   // lane/fight-b (combat.hordeStandUp): the knockdown left a reused rig waist-deep in the floor
    dressAgent(char, kitTint);
    if (bodies) { bodies.add(char); if (!loaded) bodies.dress(char); }   // lane/fight-b (perf.hordeBakedBody): one mesh, in this agent's colours
    ctx.groundLock?.track(char.root, char.skeleton);
    // materialize, don't just appear — skip heavy VFX on batched spawns (WA-11: the 2 s freeze was N concurrent GLB loads + bursts)
    const targetScale = char.root.scaling.clone();
    char.root.scaling.scaleInPlace(0.001);
    if (!lightFx) {
      fx?.ring(pos, 1.5, '#22d3ee', 0.45);   // VISUAL PASS: a cyan shockwave on the floor where the agent materialises, under the glitch pop
      fx?.edge(char.root, '#22d3ee', 0.9);   // w3-atmos: the agent's contour burns cyan as it materialises, then settles (the ink hull, recoloured: no draw)
      EffectsKit.burst(ctx.scene, pos.add(new Vector3(0, 1, 0)), 'glitch');
      SoundKit.play('powerUp', { pitch: 1.6, volume: 0.25 });
    }
    const rig = char, tiny = new Vector3(0.001, 0.001, 0.001);
    tween(lightFx ? 0.18 : 0.32, (k) => { Vector3.LerpToRef(tiny, targetScale, k, rig.root.scaling); });
    const archetype = (['striker', 'rusher', 'flanker'] as const)[i % 3];
    // IMPROVE (2026-10-06, #16): the wave's own speedMult, half of it and capped (HundredPacing.hordeSpeedMult) — the
    // horde used to chase every wave at the fixed preset; the step clip's rate follows the faster feet
    const base = STEERING_PRESETS[archetype];
    const preset = { ...base, maxSpeed: base.maxSpeed * hordeSpeed };
    // ONE owner of this body's clips: the steering reports (idle / move / down), the owner shows it.
    applyInertialBlend(char.animator, 'measured');   // ANIM-WIRING (2026-12-28): the opponent's clip changes blend as the hero's do (same switch); on the linear blend a guard to a guard step turned a forearm about 100 degrees in one frame
    const anim = new BeatOwner(char.animator);
    char.animator.setTimeScale(focus.worldScale);   // MATRIX: a body spawned inside Focus arrives on the room's clock
    const mob = new Mob(char, preset, (st) => {
      if (st === 'move') anim.loop(AGENT_STEP, { fadeSec: 0.16, speedRatio: Math.max(0.9, Math.min(1.5, preset.maxSpeed / 3)) });
      else if (st === 'idle') anim.loop(STANCE, { fadeSec: 0.2 });
      else { anim.beat(SPORT_CLIP.karateKnockdown, { fadeSec: 0.08 }); anim.loop(AGENT_FLOOR, { fadeSec: 0.15 }); }   // down: knockdown → the floor (was: the stance, standing back up while it sank). Beat BEFORE loop: a loop set first plays for a frame (a 1.45 m floor-pose flash, measured)
    });
    mob.startPursuit();
    pool.add(mob);
    const onAlly = chasesPartner(i, wave); if (onAlly) allyHunters.add(mob);
    // 2026-09-14 (owner: three hits at wave 1). These were spawned at hp 1 / maxHp 1 — a body dropped on one
    // touch, so the health fields existed and meant nothing and there was no bar worth drawing. MookHealth
    // owns the curve; it is shallow and capped on purpose, because one swing still has to clear a crowd.
    const hpPool = mookMaxHp(wave);   // `pool` above is the MOB pool — different thing, same word
    enemies.push({ mob, anim, brain: new EnemyBrain(wave), hp: hpPool, maxHp: hpPool, airUntil: 0, orbitUntil: 0, orbitDir: i % 2 ? 1 : -1, bar: null, stunUntil: 0, hitAt: -1e9, carried: false, cue: null, arrow: null, barK: -1, onAlly, offAt: 0, orbitAt: 0, ringM: 0, goIn: false, ringI: i });
    return loaded;
  }

  async function spawnWave(ctx: ModeContext): Promise<void> {
    wave++; kos = 0;
    sups?.newRound();   // lane/combat-hud: the CHI BURST, once a wave
    SoundKit.play('powerUp', { pitch: 0.9, volume: 0.5 });   // wave-start horn
    SoundKit.play('crowdCheer', { volume: Math.min(0.3 + wave * 0.06, 0.9) });
    // horde size by tier: the desktop budget takes 20 bodies, a phone 12
    const spec = waveSpec(wave, ctx.scene.metadata?.felTier === 'mobile' ? 12 : 20);
    const count = spec.count;
    void spawnRing(wave, count);
    // IMPROVE (2026-10-06): the PHONE CAP — a phone's 12-body wave stands at most HORDE_LIVE_CAP_MOBILE at once (rigged:
    // standing, sinking or loading); the rest queue and come in on a freed rig (pumpQueue). Desktop: no cap, as before.
    liveCap = hordeLiveCap(ctx.scene.metadata?.felTier);
    waveCount = count; hordeSpeed = hordeSpeedMult(spec.speedMult);
    const epoch = runEpoch;
    const first = Math.min(count, Math.max(0, liveCap - rigged()));
    queuedSpawns = count - first; unlaunched = first;
    // WA-11: stagger spawns — N concurrent GLB instantiates + VFX in one frame caused a ~2 s hitch. A batch made only of
    // parked rigs loads nothing, so it does not wait (IMPROVE 2026-10-06).
    const BATCH = ctx.scene.metadata?.felTier === 'mobile' ? 3 : 4;
    for (let b = 0; b < first; b += BATCH) {
      const proms: Promise<boolean>[] = [];
      for (let i = b; i < Math.min(b + BATCH, first); i++) {
        unlaunched--; proms.push(spawnEnemy(ctx, spawnAngle(i, count), i, i > 0));
      }
      const loadedAny = (await Promise.all(proms)).some(Boolean);
      if (b + BATCH < first && loadedAny) await new Promise<void>((r) => setTimeout(r, 48));
      if (epoch !== runEpoch) return;   // the run ended while this wave loaded
    }
    pumpQueue(ctx);   // a rig that parked while the batches loaded
    ctx.setHud({ wave, enemies: count, chi, banner: `WAVE ${wave}` });
    // IMPROVE (2026-10-06, #19): the tutorial, staged — the first waves each teach a few verbs after the WAVE call
    // (HundredPacing.WAVE_LESSONS); the full list stays the static `hint`
    const lesson = waveLesson(wave), w0 = wave;
    setTimeout(() => {
      if (shopOpen || epoch !== runEpoch) return;
      if (lesson && wave === w0) flowBanner(ctx, lesson, 2600); else ctx.setHud({ banner: '' });
    }, 900);
  }

  /** The nearest body in the fight to `from` (one squared distance per body — it was two Distance calls per body). */
  const nearest = (from: Vector3): Enemy | null => {
    let best: Enemy | null = null, bd = Infinity;
    for (const e of enemies) {
      if (e.carried) continue;
      const p = e.mob.char.root.position, dx = p.x - from.x, dz = p.z - from.z, d2 = dx * dx + dz * dz + (p.y - from.y) * (p.y - from.y);
      if (d2 < bd) { bd = d2; best = e; }
    }
    return best;
  };
  /** IMPROVE (2026-10-06): the nearest body to the hero and to the ally, worked out once a frame. Five readers asked every
   *  frame (the two posture feeds, the partner's AI and its swing, the camera); a KO clears the memo so nobody aims at a
   *  body that has gone down this frame. */
  let nearFrame = -1, nearMe: Enemy | null = null, nearAlly: Enemy | null = null, frameNo = 0;
  const nearestTo = (who: 'me' | 'ally'): Enemy | null => {
    if (nearFrame !== frameNo) { nearFrame = frameNo; nearMe = nearest(player.root.position); nearAlly = partner ? nearest(partner.root.position) : null; }
    return who === 'me' ? nearMe : nearAlly;
  };

  function gainChi(ctx: ModeContext, amount: number): void {
    const before = chi;
    chi = Math.min(100, chi + amount * perks.chiMult * style.chiMult);
    ctx.setHud({ chi: Math.round(chi) });
    // IMPROVE (2026-10-06, #18): the call is made whenever the burst can be thrown. It was gated on
    // hasFightMove('dragon') (FORCE 78; the baseline is 50) while chiBurst() itself has no such gate — the player's
    // special (see the header: "always fires"), so a normal player had a working burst that was never announced.
    if (CHI_BURST_ENABLED && !bursting && before < 100 && chi >= 100) {
      ctx.setHud({ banner: 'POWER READY · R1' });
      setTimeout(() => ctx.setHud({ banner: '' }), 900);
    }
  }

  // ── the shop (between waves; the run's shards — PerkShop) ──
  function publishShop(ctx: ModeContext): void {
    ctx.setHud({ perks: shop.hudLine(), coins: shards, banner: `WAVE ${wave} CLEAR · ${shop.selected.blurb} · ◀ ▶ browse · A buy · B fight` });
  }
  function openShop(ctx: ModeContext): void {
    if (shop.allOwned) { void spawnWave(ctx); return; }   // nothing left to buy: straight on
    shopOpen = true; shopUntil = now() + SHOP_SEC * 1000;
    shop.sel = Math.max(0, shop.offers.findIndex((p) => !shop.owned.has(p.id)));   // #20: the cursor opens on something to buy
    publishShop(ctx);
  }
  function closeShop(ctx: ModeContext): void {
    if (!shopOpen) return;
    shopOpen = false;
    ctx.setHud({ perks: '', banner: '' });
    void spawnWave(ctx);
  }
  function buySelected(ctx: ModeContext): void {
    const r = shop.buy(shards);
    if (!r.ok) { ctx.setHud({ banner: r.reason ?? 'NO' }); setTimeout(() => { if (shopOpen) publishShop(ctx); }, 600); SoundKit.play('miss', { volume: 0.3 }); return; }
    shards -= r.cost; stats.perksBought++;
    applyPerks(ctx, r.id);
    SoundKit.play('score', { pitch: 1.2, volume: 0.5 });
    EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 1.2, 0)), 'sparks');
    shopUntil = Math.max(shopUntil, now() + 2500);   // a buy buys a moment to read the next one
    if (shop.allOwned) { closeShop(ctx); return; }
    publishShop(ctx);
  }

  // ── pickups ──
  // IMPROVE (2026-10-06): the drops are POOLED — every drop built a new mesh and a material with a timestamp in its name.
  // A collected / expired drop goes back on its kind's shelf (disabled) and the next drop of that kind takes it; the three
  // kinds share one unlit material each (sharedMat).
  const pickupShelf: Record<DropKind, Mesh[]> = { shard: [], chi: [], health: [] };
  function releasePickup(p: Pickup): void {
    if (p.mesh.isDisposed()) return;
    p.mesh.setEnabled(false); pickupShelf[p.kind].push(p.mesh);
  }
  function dropPickup(ctx: ModeContext, at: Vector3, kind: DropKind): void {
    if (pickups.length >= DROPS.maxAlive) releasePickup(pickups.shift()!);
    let mesh = pickupShelf[kind].pop() ?? null;
    if (mesh && mesh.getScene() !== ctx.scene) { mesh.dispose(); mesh = null; }
    if (!mesh) {
      mesh = kind === 'shard'
        ? MeshBuilder.CreateCylinder(`ke_pick_${kind}`, { diameter: 0.34, height: 0.06, tessellation: 24 }, ctx.scene)
        : kind === 'chi' ? MeshBuilder.CreateSphere(`ke_pick_${kind}`, { diameter: 0.32, segments: 12 }, ctx.scene)
        : MeshBuilder.CreateBox(`ke_pick_${kind}`, { size: 0.28 }, ctx.scene);
      if (bodies) markShadowMover(mesh);   // lane/fight-b (phone): a drop bobs and blinks, the same
      mesh.material = sharedMat(ctx, PICKUP_STYLE[kind].hex);
      if (kind === 'shard') mesh.rotation.x = Math.PI / 2;   // a standing disc
      mesh.isPickable = false; uncastShadow(ctx.scene, mesh);   // VISUAL PASS: a pickup throws no shadow (it was drawn into the shadow map every frame)
    }
    mesh.setEnabled(true); mesh.isVisible = true;
    mesh.position.copyFromFloats(at.x, 0.45, at.z); clampDisc(mesh.position);
    pickups.push({ kind, mesh, life: DROPS.lifeSec, phase: Math.random() * Math.PI * 2 });
  }
  function collect(ctx: ModeContext, p: Pickup): void {
    stats.pickups++;
    if (p.kind === 'shard') { shards++; stats.shardsTotal++; ctx.setHud({ coins: shards }); SoundKit.play('score', { pitch: 1.5, volume: 0.35 }); }
    else if (p.kind === 'chi') { gainChi(ctx, DROPS.chiGain / perks.chiMult); SoundKit.play('powerUp', { pitch: 1.3, volume: 0.35 }); }
    else { vitals.heal(DROPS.healthHeal); publishHp(ctx); SoundKit.play('powerUp', { pitch: 1.0, volume: 0.4 }); }
    EffectsKit.burst(ctx.scene, p.mesh.position.clone(), 'sparks');
    releasePickup(p);
  }
  function tickPickups(ctx: ModeContext, dt: number): void {
    if (!pickups.length) return;
    const t = clockSec;
    const keep: Pickup[] = [];
    for (const p of pickups) {
      p.life -= dt;
      p.mesh.rotation.y += 3.2 * dt;
      p.mesh.position.y = 0.42 + 0.07 * Math.sin(t * PICKUP_BOB_HZ * Math.PI * 2 + p.phase);
      p.mesh.isVisible = p.life > DROPS.blinkSec || Math.floor(p.life * 8) % 2 === 0;   // blinks out
      if (p.life <= 0) { releasePickup(p); continue; }
      const dx = player.root.position.x - p.mesh.position.x, dz = player.root.position.z - p.mesh.position.z;
      const d = Math.hypot(dx, dz);
      if (!myDown.downed && d < DROPS.collectM) { collect(ctx, p); continue; }
      if (!myDown.downed && d < DROPS.magnetM) { const k = Math.min(1, 6 * dt); p.mesh.position.x += dx * k; p.mesh.position.z += dz * k; }   // the magnet: it comes to you
      keep.push(p);
    }
    pickups = keep;
  }

  // M110 — spend a full chi bar: an AoE knockback + heavy damage that reuses the
  // existing landHit/ko/wave-clear path, so a burst can clear a wave cleanly.
  function chiBurst(ctx: ModeContext): void {
    if (!CHI_BURST_ENABLED || chi < 100 || !swingCancelable() || carry || dodging || bursting || myDown.downed || shopOpen) return;   // a downed fighter cannot swing (the tree holds the floor)
    if (sups) {   // lane/combat-hud: the ULTIMATE — once a wave
      if (sups.ledger.spent('me')) { refuse(ctx, 'CHI BURST SPENT — NEXT WAVE'); return; }
      const u = supersOf('karate').ultimate, o = player.root.position;
      sups.start(u, { mine: true, atk: () => ({ x: o.x, z: o.z }), def: () => ({ x: o.x + Math.sin(player.root.rotation.y), z: o.z + Math.cos(player.root.rotation.y) }), windupSec: 0, noSwing: true });
    }
    // Phase 8: surrounded 3+ makes this the CROWD-CLEAR finisher — bigger
    // radius read, brief invulnerability feel (dodge window), huge payoff.
    const isCrowdClear = crowdAround(player.root.position) >= CROWDCLEAR_MIN_SURROUNDED;
    if (isCrowdClear) {
      ctx.setHud({ banner: 'CROWD CLEAR!' });
      SoundKit.play('crowdCheer', { volume: 0.9 });
    }
    bursting = true; chi = 0;
    ctx.setHud({ chi, banner: isCrowdClear ? 'CROWD CLEAR!' : 'POWER BURST' });
    setTimeout(() => { ctx.setHud({ banner: '' }); }, 900);
    matrix(ctx, 'chiBurst');                                    // the special is a Matrix beat: the uppercut at full length, the ring slowed
    vitals.iframeSec = Math.max(vitals.iframeSec, SLOWMO.chiBurst);   // untouchable through the burst
    book.reset(); queue.clear();
    SoundKit.play('crowdCheer', { volume: 0.5 });
    ctx.feel?.impact?.(0.9);
    const origin = player.root.position.clone();
    EffectsKit.burst(ctx.scene, origin.add(new Vector3(0, 1.1, 0)), 'glitch');
    EffectsKit.burst(ctx.scene, origin.add(new Vector3(0, 0.4, 0)), 'sparks');
    // VISUAL PASS: the chi burst is the Hundred's super — a gold shockwave, speed lines, the grade swings gold, one negative frame
    fx?.slam(origin, 1.5, '#ffd36b'); pres?.grade('gold', 0.45); pres?.speedLines('255,214,120', 480); pres?.impactFrame();
    striking = true; strikeSeq++; strikeMove = MOVES.typhoon; strikeStartedAt = gameSec; strikeHitDone = true;
    myStrike = { weight: 'finisher', clip: STRIKES.Y.clip, until: now() + STRIKE_MAX_SEC * 1000 };   // the tree plays it; its settle ends the swing
    let burstCaught = false;   // lane/fight-perf: for the grade's specials count
    for (const e of liveBodies()) {
      const to = e.mob.char.root.position.subtract(origin); to.y = 0;
      const d = to.length();
      if (d > CHI_BURST_RADIUS + perks.burstRadius) continue;
      const dir = d > 0.001 ? to.scale(1 / d) : facingVec();
      const from = e.mob.char.root.position.clone();
      const target = from.add(dir.scale(CHI_BURST_KNOCKBACK));
      const root = e.mob.char.root;
      tween(0.26, (k) => { root.position = Vector3.Lerp(from, target, k); });
      EffectsKit.burst(ctx.scene, from.add(new Vector3(0, 1, 0)), 'sparks');
      landHit(ctx, e, true, 'finisher');                        // the burst clears outright — that is what full chi buys
      burstCaught = true;   // lane/fight-perf
    }
    if (burstCaught) perfT.specials++;   // lane/fight-perf: the CHI BURST caught at least one body
    chi = 0; ctx.setHud({ chi });
    bursting = false;
  }

  /** lane/combat-hud: a SPECIAL (a cutting sweep through the front rank: every body in reach inside ±60° of the line takes a heavy) or a
   *  FINISHER (the low, staggered target takes the finisher, launched). The horde's own HIT_DAMAGE weights decide the damage — the
   *  supers table's share is not applied here (its pursuers are a few hits deep; see docs/FEEL-PANEL.md). */
  function hordeSuper(ctx: ModeContext, sup: SuperDef, target: Enemy | null): void {
    if (!sups) return;
    const origin = player.root.position.clone();
    const line = target ? Math.atan2(target.mob.char.root.position.x - origin.x, target.mob.char.root.position.z - origin.z) : player.root.rotation.y;
    faceTarget = line; faceRate = STRIKE_TURN_RATE * 2;
    if (sup.tier === 'special') chi = Math.max(0, chi - sup.cost01 * 100);
    ctx.setHud({ chi, banner: sups.call(sup) }); setTimeout(() => ctx.setHud({ banner: '' }), 700);
    sups.start(sup, { mine: true, atk: () => ({ x: player.root.position.x, z: player.root.position.z }), def: () => (target ? { x: target.mob.char.root.position.x, z: target.mob.char.root.position.z } : { x: origin.x + Math.sin(line), z: origin.z + Math.cos(line) }), windupSec: 0.22 });
    book.reset(); queue.clear();
    const mv = sup.tier === 'finisher' ? MOVES.uppercut : MOVES.sweep;
    striking = true; strikeSeq++; strikeMove = mv; strikeStartedAt = gameSec; strikeHitDone = true;
    myStrike = { weight: 'finisher', clip: mv.clip, until: now() + STRIKE_MAX_SEC * 1000 };
    SoundKit.play('whoosh', { pitch: 0.75, volume: 0.7 });
    tween(0.22, () => {}, () => {
      if (myDown.downed) { sups?.abort(); return; }
      let landed = 0;
      if (sup.tier === 'finisher') { if (target && !target.carried && target.hp > 0) { landHit(ctx, target, true, 'finisher'); landed++; } }
      else {
        for (const e of liveBodies()) {
          const p = e.mob.char.root.position, dx = p.x - origin.x, dz = p.z - origin.z, d = Math.hypot(dx, dz);
          if (d > sup.reachM * perks.reach * style.reachMult || Math.abs(wrapYaw(Math.atan2(dx, dz) - line)) > Math.PI / 3) continue;
          landHit(ctx, e, false, 'heavy'); landed++;
        }
      }
      if (landed) { sups?.land(sup, true); perfT.specials++; } else sups?.abort();   // lane/fight-perf: a super that connected
    });
  }

  // ── THE-HUNDRED-COMBAT-DYNAMICS: the strike pipeline ─────────────────────────────────────────────────────────────
  /** Bodies still in the fight (not in the hero's hands, not in flight). */
  const liveBodies = (): Enemy[] => enemies.filter((e) => !e.carried);
  const xz = (e: Enemy) => ({ x: e.mob.char.root.position.x, z: e.mob.char.root.position.z });
  /** OnslaughtCore.surroundedCount without building an EnemyLike per body per frame (IMPROVE 2026-10-06): standing bodies
   *  inside CROWDCLEAR_RADIUS. Same measure (3D distance, hp > 0) — onslaught-core-tests pin the core's. */
  const crowdAround = (at: Vector3): number => {
    let n = 0;
    for (const e of enemies) if (e.hp > 0 && Vector3.DistanceSquared(e.mob.char.root.position, at) <= CROWDCLEAR_RADIUS * CROWDCLEAR_RADIUS) n++;
    return n;
  };
  /** The L stick in WORLD space, or null inside the dead zone. */
  const stickWorld = (ctx: ModeContext): { x: number; z: number } | null => {
    if (Math.hypot(stickX, stickY) <= TARGET.stickDead) return null;
    const v = ctx.camDirector.stickWorldLatched(stickX, stickY);
    return { x: v.x, z: v.z };
  };
  const cancelSec = (m: HordeMove) => STRIKE_TIMING[m.weight].cancelAt * style.startupMult;
  /** A new command may cut the swing in flight: its hit has resolved and its cancel point has passed. */
  const swingCancelable = () => !striking || (!!strikeMove && strikeHitDone && gameSec - strikeStartedAt >= cancelSec(strikeMove));
  function endSwing(): void { striking = false; myStrike = null; strikeMove = null; strikeHitDone = true; }

  // ── MATRIX FOCUS ─────────────────────────────────────────────────────────────────────────────────────────────────
  function applyFocusClocks(): void {
    const room = focus.worldScale;
    for (const e of enemies) e.mob.char.animator.setTimeScale(room);
    partner?.animator.setTimeScale(room);
    player.animator.setTimeScale(focus.heroScale);
  }
  function onFocusStart(ctx: ModeContext): void {
    ctx.juice.tint(FOCUS_TINT);
    ctx.camDirector.pulse(0.45, 0.35);
    SoundKit.play('powerUp', { pitch: 0.55, volume: 0.5 });
    ctx.setHud({ banner: 'FOCUS' }); setTimeout(() => ctx.setHud({ banner: '' }), 500);
    console.info(`[MATRIX] focus on at ${Math.round(focus.value)}`);
  }
  function onFocusEnd(ctx: ModeContext, dry: boolean): void {
    ctx.juice.tint(null);
    SoundKit.play('whoosh', { pitch: 0.6, volume: 0.4 });
    if (dry) { ctx.setHud({ banner: 'FOCUS DRAINED' }); setTimeout(() => ctx.setHud({ banner: '' }), 600); }
    console.info(`[MATRIX] focus off (${dry ? 'dry' : 'released'}) after ${focus.heldSec.toFixed(2)} s`);
  }
  /** L1 inside Focus, running INTO the arena's edge: up onto the wall and along it. */
  function tryWallRun(ctx: ModeContext): boolean {
    const pos = player.root.position;
    const fv = facingVec();
    const hd = Math.hypot(heroVel.x, heroVel.z) >= 0.3 ? { x: heroVel.x, z: heroVel.z } : { x: fv.x, z: fv.z };   // pinned on the wall (hit, blocked): the body still faces it
    const hit = wallRunAvailableOn({ x: pos.x, z: pos.z }, hd, arena.walls);
    if (!hit) { if (process.env.NODE_ENV === 'development') console.info(`[MATRIX] wall run refused at (${pos.x.toFixed(2)}, ${pos.z.toFixed(2)}) heading (${hd.x.toFixed(2)}, ${hd.z.toFixed(2)}) vel ${Math.hypot(heroVel.x, heroVel.z).toFixed(2)}`); return false; }
    wallRun = startWallRunOn(hit, hd);
    matrixStats.wallRuns++;
    SoundKit.play('whoosh', { pitch: 1.1, volume: 0.45 });
    ctx.setHud({ banner: 'WALL RUN' }); setTimeout(() => ctx.setHud({ banner: '' }), 500);
    ctx.momentum.report({ kind: 'near_miss', weight: 10 });
    console.info(`[MATRIX] wall run on the ${wallRun.wall.label} dir ${wallRun.dir}`);
    return true;
  }
  /** Off the wall: a flying kick back through the ring at the nearest body (or the middle), dropping whoever it passes. */
  function wallKickOff(ctx: ModeContext): void {
    if (!wallRun) return;
    const pos = player.root.position;
    const n = nearest(pos);
    wallKick = startWallKick({ x: pos.x, z: pos.z }, n ? { x: n.mob.char.root.position.x, z: n.mob.char.root.position.z } : null);
    wallKickY0 = pos.y; wallRun = null; player.root.rotation.z = 0;
    player.root.rotation.y = Math.atan2(wallKick.dx, wallKick.dz);
    const clip = player.animator.clipNames.has('trick_jump_spin_kick') ? 'trick_jump_spin_kick' : SPORT_CLIP.karateKick;
    myStrike = { weight: 'heavy', clip, until: now() + 900 };   // the tree plays the kick; endSwing on its settle
    matrixStats.wallKicks++;
    SoundKit.play('whoosh', { pitch: 0.8, volume: 0.6 });
    ctx.setHud({ banner: 'WALL KICK' }); setTimeout(() => ctx.setHud({ banner: '' }), 600);
    console.info(`[MATRIX] wall kick toward ${n ? 'a body' : 'the middle'}`);
  }
  /** ARENA HAZARDS: whoever stands in a fire pit burns — the hero on his clock, the room on its own. Ticked at 5 Hz. */
  function tickHazards(ctx: ModeContext, dtRoom: number, dtH: number): void {
    hazardTickAt += dtRoom;
    if (hazardTickAt < 0.2) return;
    const step = hazardTickAt; hazardTickAt = 0;
    if (!myDown.downed && !wallRun && !wallKick) {
      const h = hazardAt(player.root.position, arena);
      if (h) {
        vitals.hp = Math.max(0, vitals.hp - h.dps * step * (dtH / Math.max(1e-6, dtRoom)));
        lastHurtAt = clockSec; publishHp(ctx); ctx.feel?.impact?.(0.15);
        EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 0.6, 0)), 'sparks');
        if (vitals.hp <= 0) downPlayer(ctx);
        console.info(`[ARENA] hero in the ${h.label}`);
      }
    }
    for (const e of [...enemies]) {
      if (e.carried) continue;
      const h = hazardAt(e.mob.char.root.position, arena);
      if (!h) continue;
      e.hp -= h.dps * step; e.hitAt = gameSec;
      EffectsKit.burst(ctx.scene, e.mob.char.root.position.add(new Vector3(0, 0.6, 0)), 'sparks');
      if (e.hp <= 0) { focus.gain(FOCUS.koGain); ko(ctx, e); ctx.setHud({ banner: 'BURNED!' }); setTimeout(() => ctx.setHud({ banner: '' }), 500); console.info(`[ARENA] agent burned in the ${h.label}`); }
    }
  }
  function tickMatrix(ctx: ModeContext, dt: number): void {
    if (wallRun) {
      wallRun.t += dt;
      const p = wallRunOnAt(wallRun, wallRun.t);
      player.root.position.set(p.x, p.y, p.z);
      player.root.rotation.y = p.yaw;
      player.root.rotation.z = wallRunOnSide(wallRun) * 0.42;   // leaning into the wall
      if (p.done) wallKickOff(ctx);
      return;
    }
    if (wallKick) {
      const prev = { x: player.root.position.x, z: player.root.position.z };
      wallKick.t += dt;
      const p = wallKickAt(wallKick, wallKick.t, wallKickY0);
      player.root.position.set(p.x, p.y, p.z);
      const bodies = liveBodies();
      for (const i of kickHits(prev, { x: p.x, z: p.z }, bodies.map((e) => ({ x: e.mob.char.root.position.x, z: e.mob.char.root.position.z })), WALL_RUN.kickHitM, wallKick.hit)) {
        wallKick.hit.add(i);
        const e = bodies[i];
        e.hp -= WALL_RUN.kickDamage; e.hitAt = gameSec; matrixStats.kickHits++; focus.gain(FOCUS.hitGain);
        ctx.juice.hitStop(60); ctx.feel?.impact?.(0.5);
        EffectsKit.burst(ctx.scene, e.mob.char.root.position.add(new Vector3(0, 1.1, 0)), 'sparks');
        if (e.hp <= 0) { focus.gain(FOCUS.koGain); ko(ctx, e); }
        else staggerEnemy(e, WALL_RUN.kickStunSec, WALL_RUN.kickPush01, wallKick.dx, wallKick.dz, ctx);
        console.info(`[MATRIX] wall kick hit ${i}`);
      }
      if (p.done) { wallKick = null; player.root.position.y = 0; }
    }
  }

  /** A strike button. Carrying a body: the weapon verbs. Mid-swing before the cancel point: QUEUED (fires the frame it
   *  opens). Otherwise the string book names the move, the redirect picks its target, and the swing starts NOW. */
  function strike(ctx: ModeContext, key: StrikeBtn, body?: { move: HordeMove; onsetSec: number }): void {
    // P7: a BODY strike thrown out of the guard drops the guard first, then swings (the pad's rule is "let go to swing")
    if (body && blocking && !dodging && !myDown.downed && !shopOpen) { blocking = false; xHoldSec = -1; padBlock.release(now()); }
    if (dodging && !body && !blocking && !myDown.downed && !shopOpen && modeStrikesOn()) { queue.push(key, 'n', gameSec); dyn.queued++; return; }   // lane/fight-moves (combat.modeStrikesV1): a press in the dodge is kept and thrown out of it
    if (blocking || dodging || myDown.downed || shopOpen) {
      // A swing thrown from the floor, out of a block, or mid-dodge is a RULE, and the rule used to be enforced in
      // silence (1 of 9 X and 2 of 9 Y presses in the rc19 capture answered nothing). Refusal throttles the line, so
      // a mashed button stays one callout.
      if (!shopOpen) refuse(ctx, myDown.downed ? 'GET UP FIRST' : blocking ? 'BLOCKING — LET GO TO SWING' : 'IN THE DODGE');
      return;   // a downed fighter cannot swing (the tree holds the floor)
    }
    if (carry) { if (key === 'Y') throwCarried(ctx); else swingCarried(ctx); return; }
    if (striking && !swingCancelable()) { if (body) bodyQueued = { key, ...body, at: gameSec }; else queue.push(key, 'n', gameSec); grabQueuedAt = -Infinity; dyn.queued++; return; }
    if (striking) dyn.cancels++;
    const origin = player.root.position;
    const stick = stickWorld(ctx);
    const bodies = liveBodies();
    const ti = pickTarget({ x: origin.x, z: origin.z }, stick, bodies.map((e) => ({ x: e.mob.char.root.position.x, z: e.mob.char.root.position.z, threat: e.brain.attacking })));
    const target = ti >= 0 ? bodies[ti] : null;
    // the stick variant reads against the FACING before the turn: pulled back + B is the spin kick that hits behind
    const dir = stickDirTo(stick, player.root.rotation.y);
    const tpC = target ? target.mob.char.root.position : null;
    if (sups && key === 'Y' && !body) {   // lane/combat-hud: the SPECIAL (stick back on an opener, 40% chi) or the FINISHER (a low, staggered body in reach)
      const sup = sups.pick({ stickAway: dir === 'b' && book.opensAt(gameSec), meter01: chi / 100, foeHp01: target ? target.hp / Math.max(1, target.maxHp) : 1,
        foeStaggered: !!target && target.stunUntil > gameSec, inReach: !!tpC && Math.hypot(tpC.x - origin.x, tpC.z - origin.z) <= supersOf('karate').finisher.reachM, ultimateLicensed: false });
      if (sup) { hordeSuper(ctx, sup, target); return; }
    }
    const dodgedOut = modeStrikesOn() && gameSec - dodgeEndSec < OUT_OF_ROLL_SEC && book.opensAt(gameSec) && !meAir.airborne ? outOfDodge(key, tpC ? Math.hypot(tpC.x - origin.x, tpC.z - origin.z) : 0, perks.reach * style.reachMult) : null;   // lane/fight-moves
    const move = body ? book.pressMove(body.move, key, body.onsetSec)   // P7: the body's own move, timed onset to onset
      : dodgedOut ? book.pressMove(MOVES[dodgedOut], key, gameSec)   // lane/fight-moves
      : book.press(key, dir, gameSec, { afterDash: gameSec - lastDashSec < 0.3, airborne: meAir.airborne, close: !!tpC && Math.hypot(tpC.x - origin.x, tpC.z - origin.z) < 1.35 });   // STORM: the rush out of a dash, the jump attacks in the air, the elbow chest to chest
    if (body) console.info(`[KE-STORM] body link ${move.id} string ${book.history.length}`);
    const reachMult = perks.reach * style.reachMult;
    // REDIRECT: every press re-aims — onto the target, or down the stick's line when nobody is in its cone. The turn
    // arrives inside the hit beat (never a one-frame pop: G1/G4 still hold, it is just a faster pivot).
    const lineYaw = target
      ? Math.atan2(target.mob.char.root.position.x - origin.x, target.mob.char.root.position.z - origin.z)
      : stick ? Math.atan2(stick.x, stick.z) : player.root.rotation.y;
    const turn = Math.abs(wrapYaw(lineYaw - player.root.rotation.y));
    faceTarget = lineYaw; faceRate = Math.max(STRIKE_TURN_RATE, turn / (STRIKE_TIMING[move.weight].hitAt * 0.7));
    if (turn > (100 * Math.PI) / 180) { dyn.redirects++; turnClock = { at: now(), deg: Math.round((turn * 180) / Math.PI) }; }
    dyn.maxTurnDeg = Math.max(dyn.maxTurnDeg, Math.round((turn * 180) / Math.PI));
    // the gap-close: a far target inside the move's lunge is closed on during the startup (on the game clock)
    if (target) {
      const tp = target.mob.char.root.position;
      const L = lungeFor(Math.hypot(tp.x - origin.x, tp.z - origin.z), move, reachMult);
      if (L > 0.05) {
        const from = origin.clone(), to = from.add(new Vector3(Math.sin(lineYaw), 0, Math.cos(lineYaw)).scale(L)); clampDisc(to);
        tween(Math.max(0.06, STRIKE_TIMING[move.weight].hitAt * 0.9), (k) => { if (!dodging && !myDown.downed) { player.root.position.x = from.x + (to.x - from.x) * k; player.root.position.z = from.z + (to.z - from.z) * k; } });
        dyn.lunges++;
      }
    }
    striking = true; strikeSeq++; strikeStartedAt = gameSec; strikeMove = move; strikeHitDone = false;
    // a picked STYLE's move may be a captured flip / spin with its own root track: it turns itself, so the spin layer stands down
    const played = styleVariant(move.clip, styleMotionOf(player.animator)?.vocab ?? null, player.animator.clipNames);
    const styleName = styleLabel(played);
    spinMove = move.spinDeg && !hasRootTrack(played) ? { deg: (move.spinDeg * Math.PI) / 180, sec: move.spinSec ?? 0.45, at: gameSec, bear: ((STRIKE_READS[move.clip]?.bearDeg ?? 0) * Math.PI) / 180, hit: STRIKE_TIMING[move.weight].hitAt * style.startupMult } : null;
    const tok = strikeSeq;
    const gapM = target ? Math.hypot(target.mob.char.root.position.x - origin.x, target.mob.char.root.position.z - origin.z) : Infinity, leftM = gapM - lungeFor(gapM, move, reachMult);   // lane/fight-moves (combat.modeStrikesV1): what the gap-close leaves, the body is drawn in
    myStrike = { weight: move.weight, clip: move.clip, distM: modeStrikesOn() && leftM <= move.range * reachMult ? leftM : undefined, until: now() + STRIKE_MAX_SEC * 1000 };   // the tree plays it (strikeSeq replays a same-weight link)
    if (!flowStats.clips.includes(move.clip)) flowStats.clips.push(move.clip);
    dyn.swings++; dyn.lastMove = move.id; dyn.lastString = [...book.history].join('') || key;
    SoundKit.play('whoosh', move.ender ? { pitch: 0.8, volume: 0.7 } : { pitch: 1 + book.history.length * 0.08 });
    if (move.ender || move.id === 'rush' || move.id === 'backSpin' || styleName) { ctx.setHud({ banner: styleName ?? move.label }); setTimeout(() => ctx.setHud({ banner: '' }), 600); }
    tween(STRIKE_TIMING[move.weight].hitAt * style.startupMult, () => {}, () => resolveHit(ctx, key, move, tok));
  }

  /** The hit beat of swing `tok` (game clock). */
  function resolveHit(ctx: ModeContext, key: StrikeBtn, move: HordeMove, tok: number): void {
    if (tok !== strikeSeq || !myStrike) return;          // the swing was interrupted (a clean hit taken, a dodge, a grab)
    strikeHitDone = true;
    // THE PROSPECTIVE ROUTE. It has to be resolved BEFORE the arc test, because the payoff IS the arc: the strike that
    // completes a route swings wider and further than the same strike on its own. The chain is only consumed if the
    // swing actually connects, so a whiffed route-finisher does not eat the sequence.
    const kind = ROUTE_KIND[key];
    const fresh = clockSec - lastLandAt > cancelWindowSec(myRatings) * style.chainMult;
    const seq = fresh ? [kind] : [...landed, kind];
    const route = routeFor(seq, myRatings);
    const reach = move.range * perks.reach * style.reachMult * (route ? 1.45 : 1);
    const arc = Math.min(360, move.arcDeg + perks.arcDeg + style.arcBonusDeg + (route ? (route.fx === 3 ? 110 : 60) : 0));

    // everyone in the arc, not the nearest one
    const origin = player.root.position;
    const hit = liveBodies().filter((e) => inArc(origin, player.root.rotation.y, e.mob.char.root.position, reach, arc));
    if (!hit.length) {
      // FREEFLOW: a swing that reached nobody while a body stood within a step of its reach is a MISS — the flow breaks.
      // With nobody near (between waves) it is shadow-boxing, and costs nothing.
      const near = liveBodies().some((e) => Vector3.Distance(origin, e.mob.char.root.position) <= reach + 1.2);
      const br = flow.whiff(near);
      if (br) onFlowBroken(ctx, br);
      return;
    }

    // the swing connected, so the sequence advances
    landed = seq.slice(-6);
    lastLandAt = clockSec;

    const t = now();
    if ((move.launch && move.ender) || route) matrix(ctx, 'finisher');
    else if (move.launch) matrix(ctx, 'heavyKo');
    const launches = move.launch || (route ? route.ender !== 'stun' : false) || focus.active;   // MATRIX: inside Focus every connect LAUNCHES
    if (move.ender) stats.finishers++;
    // SOUL CALIBUR WEIGHT: the connect holds for a beat that grows with the weight (hit-stop is the harness's, not a slow-mo)
    ctx.juice.hitStop(move.weight === 'light' ? 28 : move.weight === 'medium' ? 45 : 70);
    for (const e of [...hit]) landHit(ctx, e, launches, move.weight);   // the arc still reaches every body; each takes damage rather than dropping
    // FREEFLOW: every body the arc reached extends the flow (the ender's own banner already names the move)
    const fe = flow.hit(hit.length, move.weight, gameSec);
    onFlow(ctx, fe);
    // a CINEMATIC ENDER: a string's last link landing inside a real flow gets the camera punch and a longer hold
    if (move.ender && fe.count >= 5) { ctx.camDirector.pulse?.(0.6, 0.3); ctx.juice.hitStop(80); }
    if (hit.length >= 3) ctx.feel?.impact?.(0.55);
    // CROWD STUN: an ender (or the heavy) that connects staggers the whole pack around you, not only the arc
    if (move.stunRadius > 0) stunCrowd(ctx, origin, move.stunRadius * perks.reach, move.stunSec);
    // THE HORDE FEEDS THE METER. Clearing three bodies with one swing is the fantasy this mode sells and
    // the Game-Breaker layer could not see it happen.
    ctx.momentum.report({ kind: 'clean_hit', weight: Math.min(24, 6 * hit.length) });

    if (route) {
      landed = [];                                  // a completed route is spent
      const shake = routeShake(route.fx);
      ctx.juice.hitStop(routeHitStopMs(route.fx));
      ctx.juice.shake(shake.amp, shake.ms);
      ctx.feel?.impact?.(route.fx === 3 ? 0.7 : 0.45);
      ctx.momentum.report({ kind: 'chain', weight: route.fx === 3 ? 26 : 14 });
      SoundKit.play('impact', { pitch: route.fx === 3 ? 0.72 : 0.9, volume: 0.65 });
      EffectsKit.burst(ctx.scene, origin.add(new Vector3(0, 1.2, 0)), route.fx === 3 ? 'glitch' : 'sparks');
      stats.finishers += route.fx === 3 ? 1 : 0;
      ctx.setHud({ banner: `${route.label}! — ${hit.length} DOWN` });
      setTimeout(() => ctx.setHud({ banner: '' }), 900);
      console.info(`[KE-ROUTE] ${route.label} fx${route.fx} cleared ${hit.length} arc ${arc.toFixed(0)}deg reach ${reach.toFixed(2)}`);
    }
  }

  /**
   * A body takes a stagger: whatever it was doing is cancelled, the steering holds, it reacts and slides out.
   *
   * REACTIVE ENEMIES (THE HUNDRED, owner 2026-09-15). Every hit used to play the same flinch whatever landed — a jab and
   * a hammer fist read identically on the body that took them. The reaction now reads the WEIGHT of the blow:
   *   flinch  a light hit: the captured flinch (karate_mc_hit_react), a short slide
   *   reel    a medium / heavy hit or a crowd stun: the guard broken, the body reels back on its feet (karate_mc_stagger)
   *   launch  a launcher, a throw, a big stun push: knocked off the feet (karate_mc_knockdown) and back up (karate_mc_get_up),
   *           helpless for the whole fall — and a launched body BOWLS whoever it slides into (they reel, and the flow counts them)
   * The body turns to the blow first, so the reaction plays toward the hit instead of whichever way it was walking.
   */
  function staggerEnemy(e: Enemy, sec: number, push: number, dx: number, dz: number, ctx?: ModeContext): void {
    if (e.carried) return;
    e.brain.interrupt(); e.orbitUntil = 0; e.goIn = false; e.mob.hold();   // lane/lock-swarm: a body hit out of its turn gives the turn back
    const kind = push >= 0.6 ? 'launch' : sec >= FLINCH_SEC * 1.25 ? 'reel' : 'flinch';
    const root = e.mob.char.root;
    if (Math.hypot(dx, dz) > 1e-3) root.rotation.y = Math.atan2(-dx, -dz);   // face the blow (dx,dz points away from the hitter)
    if (kind === 'launch') {
      e.stunUntil = Math.max(e.stunUntil, gameSec + Math.max(sec, LAUNCH_FLOOR_SEC));
      e.airUntil = Math.max(e.airUntil, now() + 450);
      e.anim.beat(SPORT_CLIP.karateKnockdown, { fadeSec: 0.05, onSettle: () => { if (enemies.includes(e) && !e.carried) e.anim.beat('karate_get_up', { fadeSec: 0.12 }); } });
    } else {
      e.stunUntil = Math.max(e.stunUntil, gameSec + sec);
      e.anim.beat(kind === 'reel' ? 'karate_stagger' : SPORT_CLIP.karateHitReact, { fadeSec: 0.05 });   // beat BEFORE loop (a loop set first plays for a frame)
    }
    e.anim.loop(STANCE, { fadeSec: 0.15 });
    if (push > 0.01) {
      const from = root.position.clone();
      const kt = knockTo(from, from.add(new Vector3(dx, 0, dz).scale(push)), arena);
      const to = new Vector3(kt.x, 0, kt.z);
      if (kt.rebound) { e.stunUntil = Math.max(e.stunUntil, gameSec + sec + ROPES.stunSec); if (ctx) { ctx.setHud({ banner: 'OFF THE ROPES!' }); setTimeout(() => ctx.setHud({ banner: '' }), 500); } SoundKit.play('impact', { pitch: 1.4, volume: 0.4 }); console.info('[ARENA] off the ropes'); }
      const bowled = new Set<Enemy>([e]);
      tween(kind === 'launch' ? 0.3 : 0.18, (k) => {
        if (e.carried) return;
        const q = 1 - (1 - k) * (1 - k);
        const px = root.position.x, pz = root.position.z;
        root.position.x = from.x + (to.x - from.x) * q; root.position.z = from.z + (to.z - from.z) * q;
        if (kind !== 'launch' || !ctx) return;
        // BOWLING: a flying body knocks down the path — each body it passes reels off it once
        // (IMPROVE 2026-10-06: into reused scratch arrays — this ran a filter and a map per body per frame of the slide)
        let n = 0;
        for (const o of enemies) {
          if (o.carried || bowled.has(o)) continue;
          const q = bowlPtPool[n] ?? (bowlPtPool[n] = { x: 0, z: 0 });
          q.x = o.mob.char.root.position.x; q.z = o.mob.char.root.position.z;
          bowlOthers[n] = o; bowlPts[n] = q; n++;
        }
        bowlOthers.length = n; bowlPts.length = n;
        const hits = pathHits({ x: px, z: pz }, { x: root.position.x, z: root.position.z }, bowlPts, 0.6);
        if (!hits.length) return;
        const others = bowlOthers.slice();
        for (const i of hits) {
          const o = others[i]; bowled.add(o);
          staggerEnemy(o, FLINCH_SEC * 1.6, 0.4, dx, dz);
          EffectsKit.burst(ctx.scene, o.mob.char.root.position.add(new Vector3(0, 1, 0)), 'sparks');
        }
        dyn.bowled += hits.length;
        onFlow(ctx, flow.hit(hits.length, 'light', gameSec), bowled.size >= 3 ? `BOWLED ×${bowled.size - 1}` : undefined);
        SoundKit.play('impact', { pitch: 0.9, volume: 0.5 });
      });
    }
  }

  const bowlOthers: Enemy[] = [], bowlPts: { x: number; z: number }[] = [], bowlPtPool: { x: number; z: number }[] = [];
  /** CROWD STUN — every body inside the radius staggers (falloff to the edge), a floor shock-ring, a hit-stop and a shake. */
  function stunCrowd(ctx: ModeContext, origin: Vector3, radius: number, sec: number): number {
    const bodies = liveBodies();
    const hits = crowdStun({ x: origin.x, z: origin.z }, bodies.map((e) => ({ x: e.mob.char.root.position.x, z: e.mob.char.root.position.z })), radius, sec);
    shockRing(ctx, origin, radius);
    if (!hits.length) return 0;
    for (const h of hits) staggerEnemy(bodies[h.index], h.sec, h.push, h.dx, h.dz, ctx);
    dyn.stuns++; dyn.stunnedMax = Math.max(dyn.stunnedMax, hits.length);
    ctx.juice.hitStop(hits.length >= 3 ? 90 : 60);
    ctx.juice.shake(0.1 + 0.03 * Math.min(6, hits.length), 240);
    ctx.feel?.impact?.(0.6);
    SoundKit.play('impact', { pitch: 0.6, volume: 0.8 });
    if (hits.length >= 3) { ctx.setHud({ banner: `CROWD STUN ×${hits.length}` }); setTimeout(() => ctx.setHud({ banner: '' }), 800); }
    return hits.length;
  }
  /** IMPROVE (2026-10-06): the rings are POOLED (a spent ring goes back on the shelf, disabled) and share one material —
   *  every crowd stun built a torus and a material. Each ring keeps its own mesh, so its own fade (visibility). */
  const shockShelf: Mesh[] = [];
  function shockRing(ctx: ModeContext, at: Vector3, radius: number): void {
    let mesh = shockShelf.pop() ?? null;
    if (mesh && mesh.getScene() !== ctx.scene) { mesh.dispose(); mesh = null; }
    if (!mesh) {
      mesh = MeshBuilder.CreateTorus(`ke_shock_${shockRings.length}`, { diameter: 1, thickness: 0.06, tessellation: 40 }, ctx.scene);
      if (bodies) markShadowMover(mesh);   // lane/fight-b (phone): it moves; taken for scenery, its first ring re-baked every still caster in one frame (35 draws)
      mesh.material = sharedMat(ctx, '#9FF6FF'); mesh.isPickable = false; uncastShadow(ctx.scene, mesh);
    }
    mesh.setEnabled(true); mesh.visibility = 1; mesh.scaling.setAll(0.001);
    mesh.position.copyFromFloats(at.x, 0.08, at.z);
    shockRings.push({ mesh, t: 0, r: radius });
  }
  function tickShock(dt: number): void {
    if (!shockRings.length) return;
    shockRings = shockRings.filter((s) => {
      s.t += dt; const k = Math.min(1, s.t / SHOCK_SEC);
      const d = 2 * s.r * (0.25 + 0.75 * (1 - (1 - k) * (1 - k)));
      s.mesh.scaling.copyFromFloats(d, 1 + 3 * (1 - k), d);
      s.mesh.visibility = 1 - k;
      if (k >= 1) { s.mesh.setEnabled(false); shockShelf.push(s.mesh); return false; }
      return true;
    });
  }

  // ── THE BODY AS A WEAPON: L1 on a staggered body grabs it; carried, A/B swings it round (a 360° sweep), Y or L1 throws
  //    it down the aim. The grab cancels a swing once its hit has resolved, so it lives INSIDE a string. X drops it. ──
  const grabbable = (e: Enemy) => !e.carried && (e.stunUntil > gameSec || gameSec - e.hitAt < THROW.grabbableSec);
  function tryGrab(ctx: ModeContext): boolean {
    if (carry || myDown.downed || dodging || blocking || shopOpen || meAir.airborne) return false;
    if (striking && !strikeHitDone) return false;
    const bodies = liveBodies();
    const gi = pickGrab({ x: player.root.position.x, z: player.root.position.z, yaw: player.root.rotation.y },
      bodies.map((e) => ({ x: e.mob.char.root.position.x, z: e.mob.char.root.position.z, grabbable: grabbable(e) })));
    if (gi < 0) {
      const g = bodies.filter(grabbable).map((b) => Math.hypot(b.mob.char.root.position.x - player.root.position.x, b.mob.char.root.position.z - player.root.position.z));
      dyn.lastGrabMiss = `${g.length} grabbable, nearest ${g.length ? Math.min(...g).toFixed(2) : '-'} m of ${bodies.length}`;
      return false;
    }
    const e = bodies[gi];
    queue.clear(); book.reset();
    e.carried = true; e.brain.interrupt(); e.mob.hold(); e.orbitUntil = 0; e.stunUntil = 0; e.goIn = false;
    ctx.groundLock?.release(e.mob.char.root);          // it leaves the floor now
    e.anim.beat(SPORT_CLIP.karateKnockdown, { fadeSec: 0.06 }); e.anim.loop(AGENT_FLOOR, { fadeSec: 0.12 });   // limp
    carry = { e, since: gameSec, swinging: false };
    strikeSeq++; striking = true; strikeMove = MOVES.jab; strikeStartedAt = gameSec; strikeHitDone = true;   // the reach
    myStrike = { weight: 'light', clip: 'jab', until: now() + STRIKE_MAX_SEC * 1000 };
    faceTarget = Math.atan2(e.mob.char.root.position.x - player.root.position.x, e.mob.char.root.position.z - player.root.position.z); faceRate = 30;
    dyn.grabs++;
    ctx.juice.hitStop(50);
    SoundKit.play('impact', { pitch: 0.75, volume: 0.5 });
    ctx.setHud({ banner: 'GRABBED · A SWING · Y THROW' }); setTimeout(() => ctx.setHud({ banner: '' }), 700);
    return true;
  }
  /** The carried body rides in front of the hero (limp, tilted) until it is swung or thrown. */
  function holdCarried(ctx: ModeContext): void {
    if (!carry || carry.swinging) return;
    const r = carry.e.mob.char.root; const f = facingVec();
    r.position.copyFromFloats(player.root.position.x + f.x * THROW.carryDist, 0.55, player.root.position.z + f.z * THROW.carryDist);
    r.rotation.y = player.root.rotation.y + Math.PI / 2; r.rotation.z = 1.25;
    if (gameSec - carry.since > THROW.carryMaxSec) throwCarried(ctx);   // nobody holds a body for ever: it goes
  }
  /** A body the weapon (or the thrown body) passes: damage, a long stagger, a big shove outward. */
  function weaponHit(ctx: ModeContext, e: Enemy, dx: number, dz: number, weight: 'medium' | 'heavy'): void {
    dyn.weaponHits++;
    landHit(ctx, e, true, weight);
    if (enemies.includes(e)) staggerEnemy(e, THROW.hitStunSec, 1.5, dx, dz);
    ctx.juice.shake(0.14, 160);
  }
  function swingCarried(ctx: ModeContext): void {
    if (!carry || carry.swinging) return;
    const c = carry; c.swinging = true; dyn.weaponSwings++;
    const r = c.e.mob.char.root;
    strikeSeq++; striking = true; strikeMove = MOVES.whirl; strikeStartedAt = gameSec; strikeHitDone = true;
    myStrike = { weight: 'medium', clip: 'roundhouse', until: now() + STRIKE_MAX_SEC * 1000 };
    faceTarget = null;
    const y0 = player.root.rotation.y, hitSet = new Set<Enemy>();
    let prev = { x: r.position.x, z: r.position.z };
    SoundKit.play('whoosh', { pitch: 0.6, volume: 0.8 });
    ctx.setHud({ banner: 'BODY SWING' }); setTimeout(() => ctx.setHud({ banner: '' }), 600);
    tween(THROW.swingSec, (k) => {
      if (carry !== c) return;
      const a = y0 + k * Math.PI * 2;
      player.root.rotation.y = a;
      const p = { x: player.root.position.x + Math.sin(a) * THROW.swingRadius, z: player.root.position.z + Math.cos(a) * THROW.swingRadius };
      r.position.copyFromFloats(p.x, 0.85, p.z); r.rotation.y = a + Math.PI / 2; r.rotation.z = 1.45;
      const bodies = liveBodies();
      for (const i of pathHits(prev, p, bodies.map(xz), THROW.swingHitM)) {
        const e = bodies[i]; if (hitSet.has(e)) continue; hitSet.add(e);
        const ox = e.mob.char.root.position.x - player.root.position.x, oz = e.mob.char.root.position.z - player.root.position.z; const ol = Math.hypot(ox, oz) || 1;
        weaponHit(ctx, e, ox / ol, oz / ol, 'medium');
      }
      prev = p;
    }, () => {
      if (carry !== c) return;
      c.swinging = false; endSwing();
      if (hitSet.size >= 2) { ctx.setHud({ banner: `BODY SWING ×${hitSet.size}` }); setTimeout(() => ctx.setHud({ banner: '' }), 700); }
      throwCarried(ctx);                              // the swing lets go at the end of the turn: swing → throw is one verb
    });
  }
  function throwCarried(ctx: ModeContext): void {
    if (!carry || carry.swinging) return;
    const e = carry.e; carry = null; dyn.throws++;
    const r = e.mob.char.root; const origin = player.root.position;
    // the aim: the stick, else the most urgent body, else straight ahead
    const stick = stickWorld(ctx);
    const bodies = liveBodies();
    const ti = stick ? -1 : pickTarget({ x: origin.x, z: origin.z }, null, bodies.map((b) => ({ x: b.mob.char.root.position.x, z: b.mob.char.root.position.z, threat: b.brain.attacking })));
    const yaw = stick ? Math.atan2(stick.x, stick.z)
      : ti >= 0 ? Math.atan2(bodies[ti].mob.char.root.position.x - origin.x, bodies[ti].mob.char.root.position.z - origin.z)
      : player.root.rotation.y;
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    faceTarget = yaw; faceRate = 40;
    strikeSeq++; striking = true; strikeMove = MOVES.heavy; strikeStartedAt = gameSec; strikeHitDone = true;
    myStrike = { weight: 'heavy', clip: 'hook', until: now() + STRIKE_MAX_SEC * 1000 };
    const from = new Vector3(origin.x + dx * 0.8, 1.0, origin.z + dz * 0.8);
    const to = from.add(new Vector3(dx, 0, dz).scale(THROW.throwDist)); clampDisc(to);
    const hitSet = new Set<Enemy>(); let prev = { x: from.x, z: from.z };
    ctx.juice.hitStop(70);
    SoundKit.play('whoosh', { pitch: 0.5, volume: 0.9 });
    tween(THROW.throwSec, (k) => {
      const x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k;
      r.position.copyFromFloats(x, Math.max(0.15, from.y + THROW.throwApex * 4 * k * (1 - k) - 0.85 * k), z);
      r.rotation.y = yaw + Math.PI / 2; r.rotation.z = 1.4; r.rotation.x = k * Math.PI * 3;   // the tumble
      const live = liveBodies();
      for (const i of pathHits(prev, { x, z }, live.map(xz), THROW.throwHitM)) {
        const b = live[i]; if (hitSet.has(b)) continue; hitSet.add(b);
        weaponHit(ctx, b, dx, dz, 'heavy');
      }
      prev = { x, z };
    }, () => {
      r.rotation.x = 0; r.rotation.z = 0; r.position.y = 0;
      e.carried = false;
      EffectsKit.burst(ctx.scene, r.position.add(new Vector3(0, 0.3, 0)), 'dust');
      ctx.juice.shake(0.2, 260); SoundKit.play('impact', { pitch: 0.55, volume: 0.9 });
      stunCrowd(ctx, r.position.clone(), 1.9, 0.6);   // the landing knocks the ones it lands among off their feet
      ctx.setHud({ banner: hitSet.size ? `BODY THROW ×${hitSet.size}` : 'BODY THROW' }); setTimeout(() => ctx.setHud({ banner: '' }), 800);
      if (enemies.includes(e)) { e.hp = 0; ko(ctx, e); }   // a body used as a weapon is done
    });
    if (striking) tween(0.28, () => {}, () => { if (strikeMove === MOVES.heavy && !carry) endSwing(); });
  }
  /** Hands open: the carried body drops where it is (a hit taken, a dodge). */
  function dropCarried(ctx: ModeContext): void {
    if (!carry) return;
    const e = carry.e; carry = null;
    const r = e.mob.char.root; r.rotation.x = 0; r.rotation.z = 0; r.position.y = 0; clampDisc(r.position);
    e.carried = false;
    ctx.groundLock?.track(r, e.mob.char.skeleton);
    staggerEnemy(e, 0.6, 0, 0, 0);
  }

  /**
   * A land takes HEALTH off, and a KO is what happens when it runs out.
   *
   * This used to be `t.hp = 0` under a "Revolutions weight" comment — one solid strike, one body down. The
   * owner asked for the One Piece read instead (2026-09-14): bodies that absorb, with a bar you watch come
   * down. A finisher still drops a wave-1 body outright, which is what a finisher is for.
   *
   * The chi still comes on every LAND, not on every kill — a wave that takes three times the hits must not
   * also take three times as long to charge the burst, or the retune quietly nerfs the special.
   */
  function landHit(ctx: ModeContext, t: Enemy, launch: boolean, weight: 'light' | 'medium' | 'heavy' | 'finisher' = 'light', by?: Vector3): void {
    // IMPROVE (2026-10-06, #13): `by` = the PARTNER landed it. The knock comes off the partner, and the hero's meters (chi,
    // Focus — and Focus's damage) are the hero's: the ally's swings used to fill all of them
    const ally = !!by, src = by ?? player.root.position;
    const hpBefore = t.hp;
    t.hp = damageMook(t.hp, weight, launch || now() < t.airUntil);
    if (focus.active && !ally) { t.hp = Math.max(0, hpBefore - Math.round((hpBefore - t.hp) * FOCUS.damageMult)); matrixStats.focusStrikes++; }   // MATRIX: a Focus strike hits harder
    if (!ally) { focus.gain(FOCUS.hitGain); gainChi(ctx, 8); perfT.landed++; }   // lane/fight-perf: a blow of mine landed
    ctx.feel?.impact?.(launch ? 0.55 : 0.35);
    if (fx) fx.hit(t.mob.char.root.position.add(new Vector3(0, 1.1, 0)), src, hitKindOf(weight)); else EffectsKit.burst(ctx.scene, t.mob.char.root.position.add(new Vector3(0, 1.1, 0)), 'sparks');
    if (launch) EffectsKit.burst(ctx.scene, t.mob.char.root.position.add(new Vector3(0, 0.2, 0)), 'dust');
    t.hitAt = gameSec;
    if (t.hp <= 0) { if (!ally) focus.gain(FOCUS.koGain); ko(ctx, t); return; }
    // THE-HUNDRED: a connect STAGGERS — the wind-up it was in is gone, it slides back off the hit. Before this a body
    // took a jab mid-wind-up and hit you anyway (landHit never touched the brain).
    const ox = t.mob.char.root.position.x - src.x, oz = t.mob.char.root.position.z - src.z, ol = Math.hypot(ox, oz) || 1;
    const k = weight === 'light' ? 1 : weight === 'medium' ? 1.3 : 1.7;
    staggerEnemy(t, FLINCH_SEC * k * (launch ? 1.6 : 1), (launch ? 0.7 : 0.22) * k, ox / ol, oz / ol, ctx);
    dyn.flinches++;
    // still standing: the bar is the feedback that the hit counted
    SoundKit.play('impact', { pitch: 1.15, volume: 0.35 });
    updateBar(ctx, t);
  }

  /**
   * The ONE place this mode makes an unlit material.
   *
   * The StandardMaterial ratchet (visual/standardMaterialRatchet.test.ts) allows deliberately unlit
   * markers — a material with `disableLighting` cannot clip to white under a PBR rig because nothing lights
   * it — but it still counts occurrences, and it should: the point is that new ones stop appearing. The
   * pickups and the health bars want exactly the same thing, so they share one factory and the file's
   * count stays where it was rather than creeping because two features each wrote their own.
   */
  function unlitMat(ctx: ModeContext, name: string, hex: string): StandardMaterial {
    const m = new StandardMaterial(name, ctx.scene);
    m.disableLighting = true;
    m.emissiveColor = Color3.FromHexString(hex);
    m.diffuseColor = Color3.Black();
    m.specularColor = Color3.Black();
    return m;
  }
  /** IMPROVE (2026-10-06): ONE unlit material per colour for the run — the bars' three, the threat cue, the off-screen
   *  arrow, the three pickups, the shock ring. Each bar, cue, arrow, drop and ring used to build (and later dispose) its
   *  own, and the bars rebuilt their colour every frame. Disposed in dispose(). */
  const sharedMats = new Map<string, StandardMaterial>();
  function sharedMat(ctx: ModeContext, hex: string): StandardMaterial {
    let m = sharedMats.get(hex);
    if (!m || m.getScene() !== ctx.scene) { m = unlitMat(ctx, `ke_unlit_${hex}`, hex); sharedMats.set(hex, m); }
    return m;
  }

  /**
   * IMPROVE (2026-10-06): the agents' kit, from a run-wide cache. tintGarmentSlot cloned a material per body per slot
   * (jersey and shorts: up to 40 clones a wave) for five kit colours. The key is the slot, the garment it was cut from
   * (its material's name and the image behind its albedo map, so two roster bodies' different jerseys never share) and the
   * colour; a reused rig (respawnRig) carries its key in the material's metadata and swaps straight to the new colour.
   * Never disposed with a body (inst.dispose leaves materials alone); disposed in dispose().
   */
  type KitMat = Material & { albedoColor?: Color3; diffuseColor?: Color3; albedoTexture?: { getInternalTexture(): { uniqueId: number } | null; name: string } | null; diffuseTexture?: { getInternalTexture(): { uniqueId: number } | null; name: string } | null };
  const kitMats = new Map<string, KitMat>();
  const KIT_SHORTS_HEX = '#161b24';
  function dressAgent(char: SpawnedCharacter, kitHex: string): void {
    for (const mesh of char.meshes) {
      const m = mesh.material as KitMat | null;
      if (!m) continue;
      const meta = m.metadata as { keKit?: string; keSlot?: string } | null;
      const name = `${mesh.name} ${m.name}`.toLowerCase();
      const slot = meta?.keSlot ?? (SLOT_KEYS.jersey.some((k) => name.includes(k)) ? 'jersey' : SLOT_KEYS.shorts.some((k) => name.includes(k)) ? 'shorts' : null);
      if (!slot) continue;
      const tex = m.albedoTexture ?? m.diffuseTexture ?? null;
      const garment = meta?.keKit ?? `${m.name}|${tex ? tex.getInternalTexture()?.uniqueId ?? tex.name : '-'}`;
      const hex = slot === 'jersey' ? kitHex : KIT_SHORTS_HEX;
      const key = `${slot}|${garment}|${hex}`;
      let worn = kitMats.get(key);
      if (!worn || worn.getScene() !== mesh.getScene()) {
        const clone = cloneForTint(m, `${m.name}_kit_${hex}`) as KitMat | null;
        if (!clone) continue;
        (clone.albedoColor ?? clone.diffuseColor)?.copyFrom(Color3.FromHexString(hex));
        clone.metadata = { ...(clone.metadata ?? {}), keKit: garment, keSlot: slot };
        kitMats.set(key, clone); worn = clone;
      }
      mesh.material = worn;
    }
  }

  /**
   * The floating health bar (2026-09-14).
   *
   * A billboarded unlit quad, built ON FIRST DAMAGE rather than at spawn: a full bar over every untouched
   * body in a wave of eight is eight pieces of clutter telling the player nothing they did not already
   * know. It appears when you hit something, which is also when it starts being information.
   *
   * Scaled on x from the left edge rather than centred, so it drains in one direction like a bar and not
   * like a shrinking stick, and coloured through MookHealth so no surface picks its own thresholds.
   */
  // IMPROVE (2026-10-06): this ran every frame for every damaged body — a Color3.FromHexString, a new Vector3 and a
  // material per bar. The bar now RECOLOURS only when its fraction moves (a hit, a burn) from the three shared colour
  // materials, and the per-frame part is a position copy.
  function updateBar(ctx: ModeContext, e: Enemy): void {
    if (domBars) return;   // lane/combat-hud (combat.bars2): the DOM bars draw it instead (no mesh, no draw call)
    const k = mookHp01(e.hp, e.maxHp);
    if (!e.bar) {
      const bar = MeshBuilder.CreatePlane(`mook_bar_${Math.random().toString(36).slice(2, 8)}`, { width: BAR_W, height: 0.055 }, ctx.scene);
      bar.billboardMode = Mesh.BILLBOARDMODE_ALL;
      bar.isPickable = false; uncastShadow(ctx.scene, bar);   // VISUAL PASS: a health bar casts no shadow (it was drawn into the shadow map every frame)
      bar.renderingGroupId = 1;                      // over the bodies, never inside one
      e.bar = bar; e.barK = -1;
    }
    if (k !== e.barK) {
      e.barK = k;
      e.bar.material = sharedMat(ctx, mookBarHex(k));   // unlit: a lit bar reads as world geometry
      e.bar.scaling.x = Math.max(0.001, k);
    }
    const p = e.mob.char.root.position;
    // the left edge stays put while the right one comes in
    e.bar.position.copyFromFloats(p.x - (BAR_W * (1 - k)) / 2, p.y + BAR_Y, p.z);
  }

  function ko(ctx: ModeContext, e: Enemy): void {
    if (carry?.e === e) carry = null;
    e.bar?.dispose(); e.bar = null;
    e.cue?.dispose(); e.cue = null;                             // (the materials are the run's shared ones)
    e.arrow?.dispose(); e.arrow = null;
    enemies = enemies.filter((x) => x !== e);
    nearFrame = -1; enemyLastPos.delete(e);
    kos++; totalKos++;
    if (totalKos === HUNDREDTH_KO && !finDone) hundredth(ctx, e.mob.char.root.position);   // WAVE 3
    e.mob.down();                                               // the owner: knockdown → the floor hold
    pool.remove(e.mob);                                         // IMPROVE (2026-10-06): a corpse is not steered or separated
    allyHunters.delete(e.mob);
    ctx.groundLock?.release(e.mob.char.root);
    SoundKit.play('crowdCheer', { volume: 0.4 });
    EffectsKit.burst(ctx.scene, e.mob.char.root.position.add(new Vector3(0, 1, 0)), 'glitch');
    const root = e.mob.char.root;
    const at = root.position.clone();
    const drop = drops.onKo(vitals.ratio);
    if (drop) dropPickup(ctx, at, drop);
    // the body holds the floor for a beat, then sinks and shrinks out (on the game clock — a slow-mo beat slows it too)
    const y0 = at.y, s0 = root.scaling.clone();
    const char = e.mob.char;
    sinking.add(char);                                          // IMPROVE (2026-10-06): dispose() finishes a sink it cuts short
    tween(2.4, (k) => {
      const q = Math.max(0, (k - 0.3) / 0.7);                  // the first 0.7 s: the body lies there
      root.position.y = y0 - 1.6 * q;
      s0.scaleToRef(Math.max(0.02, 1 - q * q), root.scaling);
    }, () => parkRig(ctx, e));                                  // IMPROVE (2026-10-06): parked for the next spawn, not disposed
    ctx.setHud({ kos: totalKos });
    if (waveDone(enemies.length, spawning + unlaunched, queuedSpawns)) {   // (IMPROVE 2026-10-06: a queued or loading body is still the wave)
      SoundKit.play('whistle');
      matrix(ctx, 'waveClear');
      ctx.setHud({ banner: `WAVE ${wave} CLEAR · ${kos} DOWN` });
      for (let i = 0; i < DROPS.waveClearShards; i++) { const a = (i / DROPS.waveClearShards) * Math.PI * 2; dropPickup(ctx, at.add(new Vector3(Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7)), 'shard'); }
      setTimeout(() => { ctx.setHud({ banner: '' }); openShop(ctx); }, CFG.waveClearBeatMs);
    }
  }

  /** WAVE 3: the 100th KO — the finisher camera, the existing 'finisher' slow-mo beat (its tuned 0.5 s: nothing new), a gold grade swing, a call. */
  function hundredth(ctx: ModeContext, fallenAt: Vector3): void {
    finDone = true;
    ctx.juice.callout('THE HUNDREDTH', '#ffd36b', 1600);
    pres?.grade('gold', 0.5);
    if (!cin || !motionPolicy().travel) return;
    matrix(ctx, 'finisher');
    finT = 0; finFallen = { x: fallenAt.x, z: fallenAt.z };
    const cam = ctx.scene.activeCamera;
    finBearing = cam ? bearingAbout(cam.position, { x: player.root.position.x, z: player.root.position.z }) : 0;
    cin.play((live) => finisherAt(finT, { me: { x: player.root.position.x, z: player.root.position.z }, fallen: finFallen, startBearing: finBearing, spin: 1 }, live),
      () => ({ x: player.root.position.x, y: 0, z: player.root.position.z }));
  }

  // ── the agents' attack cycle (EnemyBrain steps on the GAME clock — the slow-mo slows the telegraph, that is the point) ──
  const attackers = () => { let n = 0; for (const e of enemies) if (e.brain.attacking) n++; return n; };   // lane/lock-swarm: no array a frame
  const inside = () => { let n = 0; for (const e of enemies) if (e.goIn) n++; return n; };
  let lastStartAt = -1;   // lane/lock-swarm (combat.hordeTurns): the last wind-up's start

  /** The steering reached the player: the agent squares up and winds up — or, capped out, circles and presses again. */
  function agentContact(ctx: ModeContext, e: Enemy, i: number): void {
    e.mob.hold();
    const turns = hordeTurnsOn();   // lane/lock-swarm: starts a beat apart, and one behind the camera shows its arrow first
    if (turns ? mayStart(attackers() < maxAttackers(wave), clockSec - lastStartAt, !e.offAt, e.offAt ? clockSec - e.offAt : 0) : attackers() < maxAttackers(wave)) {
      lastStartAt = clockSec;
      const kick = wave >= ENEMY_ATTACK.kick.fromWave && (i + wave) % 3 === 0;
      e.brain.engage(kick ? 'kick' : 'jab');
      e.anim.loop(AGENT_WINDUP, { fadeSec: 0.12 });
      SoundKit.play('uiTick', { pitch: 0.7, volume: 0.25 });
    } else {
      waitTurn(e, turns ? e.ringI : -1);
    }
  }
  /** No slot: circle on the guard step. lane/lock-swarm: ring >= 0 (combat.hordeTurns) steps back to that ring until its turn; -1 = the old shuffle. */
  function waitTurn(e: Enemy, ring: number): void {
    e.orbitUntil = clockSec + (ring >= 0 ? HORDE_TURNS.holdMaxSec : ORBIT_SEC); e.orbitAt = clockSec; e.ringM = ring >= 0 ? ringOf(ring) : 0; e.goIn = false; stats.orbits++;
    e.anim.loop(AGENT_STEP, { fadeSec: 0.16, speedRatio: 0.8 });   // circling on the guard step
  }
  function tickAgents(ctx: ModeContext, dt: number): void {
    // the pack fans out — a horde, not a conga line. IMPROVE (2026-10-06): ONE separation, MobPool's (every standing body,
    // half the overlap each, held by MobSteering.test); this file ran NeoCombatCore.separate on the chasers on top of it
    // every frame, a second O(n²) pass at a different spacing (0.9 vs BODY_SPACING 0.82) that the two fought over. What
    // the old pass did that the pool's does not — keep a pushed body inside the arena — is the clamp below.
    for (const e of enemies) if (!e.carried) clampDisc(e.mob.char.root.position);
    // ANIM-WIRING (2026-12-28): a body the game moves STEPS. Shoved, or pushed out of a neighbour, an agent slid up to 0.8 m in its standing
    // guard (measured); it takes the guard step while it covers ground, backwards when it gives it, and is back in the guard when it stops.
    if (dt > 1e-4) for (const e of enemies) {
      const p = e.mob.char.root.position, vx = (p.x - (e.at?.x ?? p.x)) / dt, vz = (p.z - (e.at?.z ?? p.z)) / dt, yaw = e.mob.char.root.rotation.y;
      (e.at ??= { x: 0, z: 0, v: 0 }).x = p.x; e.at.z = p.z; const v = Math.hypot(vx, vz); e.at.v += ((v < 15 ? v : 0) - e.at.v) * 0.3;
      if (e.anim.baseLoop === STANCE && e.at.v > SHOVED_STEP_MPS) { e.anim.loop(AGENT_STEP, { fadeSec: 0.1, speedRatio: vx * Math.sin(yaw) + vz * Math.cos(yaw) < 0 ? -1 : 1 }); e.stepping = true; }
      else if (e.stepping && (e.anim.baseLoop !== AGENT_STEP || e.mob.state === 'pursuing' || e.orbitUntil > 0)) e.stepping = false;
      else if (e.stepping && e.at.v < SHOVED_STEP_MPS * 0.4) { e.stepping = false; e.anim.loop(STANCE, { fadeSec: 0.2 }); }
    }
    // THE-HUNDRED: a stagger that ran out puts the body straight back on the chase
    for (const e of enemies) if (e.stunUntil > 0 && !e.carried && gameSec >= e.stunUntil) { e.stunUntil = 0; e.mob.resume(); }
    const turns = hordeTurnsOn();
    for (const e of enemies) {
      const root = e.mob.char.root;
      const busy = e.brain.phase !== 'pursue' || e.orbitUntil > 0;
      if (!busy && !e.carried && turns && !e.goIn && e.stunUntil === 0 && e.mob.state === 'pursuing') {   // lane/lock-swarm: at its ring: in, or wait there
        const h = huntPos(e), dx = h.x - root.position.x, dz = h.z - root.position.z, near = ringOf(e.ringI) + 0.2;
        if (dx * dx + dz * dz < near * near) { if (mayGoIn(inside(), maxAttackers(wave))) e.goIn = true; else { e.mob.hold(); waitTurn(e, e.ringI); } }
      }
      if (!busy || e.carried) continue;
      const me = huntPos(e);   // #15: you, or the partner it hunts
      // a squared-up agent tracks you (the wind-up faces where you ARE — the read is honest)
      if (e.brain.phase !== 'strike') {
        const want = Math.atan2(me.x - root.position.x, me.z - root.position.z); let d = want - root.rotation.y;
        while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        const step = AGENT_TURN_RATE * dt;
        e.mob.setYaw(root.rotation.y + Math.max(-step, Math.min(step, d)));
      }
      if (e.orbitUntil > 0) {
        // capped out: circle the player at ENEMY_ATTACK.orbitSpeed, then press again
        const tx = me.x - root.position.x, tz = me.z - root.position.z, dist = Math.hypot(tx, tz);
        if (dist > 0.01) { const k = (e.orbitDir / dist) * ENEMY_ATTACK.orbitSpeed * dt; root.position.x += -tz * k; root.position.z += tx * k; if (e.ringM > 0) { const o = ringStep(dist, e.ringM, dt) / dist; root.position.x -= tx * o; root.position.z -= tz * o; } clampDisc(root.position); }
        if (clockSec >= e.orbitUntil || (e.ringM > 0 && mayPress(clockSec - e.orbitAt, mayGoIn(inside(), maxAttackers(wave)), e.ringM))) { e.goIn = e.ringM > 0; e.orbitUntil = 0; e.mob.resume(); }
        continue;
      }
      const ev = e.brain.step(dt);
      if (ev === 'strike') {
        e.anim.beat(e.brain.strike === 'kick' ? SPORT_CLIP.karateKick : SPORT_CLIP.karateJab, { fadeSec: 0.09 });   // 0.09: the chambered fist → the jab's start is a long hop (0.34 m/frame at 0.06, measured)
        e.anim.loop(STANCE, { fadeSec: 0.12 });         // where the swing settles (recorded, never played under the beat)
        SoundKit.play('whoosh', { pitch: 0.85, volume: 0.35 });
        stats.strikesAt++;
      } else if (ev === 'land') {
        if (e.onAlly && partnerUp()) { if (inArc(root.position, root.rotation.y, partner.root.position, ENEMY_ATTACK.hitRange, AGENT_STRIKE_ARC_DEG)) agentHitsPartner(ctx, e); }
        else if (inArc(root.position, root.rotation.y, player.root.position, ENEMY_ATTACK.hitRange, AGENT_STRIKE_ARC_DEG)) agentHitsPlayer(ctx, e);
      } else if (ev === 'resume') { e.goIn = false; e.mob.resume(); }
    }
  }

  /** IMPROVE (2026-10-06, #15): an agent's strike reaches the PARTNER. It cannot block or dodge, so it takes a share of the
   *  blow (HundredPacing.partnerHitDamage), reels, and goes DOWN at zero — and waits for you to stand by it. */
  function agentHitsPartner(ctx: ModeContext, e: Enemy): void {
    if (partnerDown.downed) return;
    const outcome = partnerVitals.takeHit(partnerHitDamage(enemyHitDamage(wave, e.brain.strike)));
    if (outcome === 'iframe') return;
    stats.partnerHits++; pLastHurtAt = clockSec;
    pHitWeight = e.brain.strike === 'kick' ? 'medium' : 'light'; pHitUntil = now() + REACT_SEC * 1000;
    pStrike = null; pHitPending = false; partnerTree.clearBeat('react_light', 'react_medium');
    EffectsKit.burst(ctx.scene, partner.root.position.add(new Vector3(0, 1.2, 0)), 'sparks');
    SoundKit.play('impact', { pitch: 1.05, volume: 0.3 });
    const dx = partner.root.position.x - e.mob.char.root.position.x, dz = partner.root.position.z - e.mob.char.root.position.z, dl = Math.hypot(dx, dz) || 1;
    const from = partner.root.position.clone(), to = new Vector3(from.x + (dx / dl) * VITALS.knockbackM, from.y, from.z + (dz / dl) * VITALS.knockbackM); clampDisc(to);
    tween(0.14, (k) => { if (!partnerDown.downed) { partner.root.position.x = from.x + (to.x - from.x) * k; partner.root.position.z = from.z + (to.z - from.z) * k; } });
    publishPartnerHp(ctx);
    if (outcome === 'down') downPartner(ctx);
  }
  function downPartner(ctx: ModeContext): void {
    partnerVitals.hp = 0; partnerDown.down(clockSec); stats.partnerDowns++;
    pStrike = null; pHitPending = false; pHitUntil = 0; pFace = null;
    publishPartnerHp(ctx, true);
    SoundKit.play('crowdGroan');
    flowBanner(ctx, 'PARTNER DOWN — STAND BY THEM TO REVIVE', 1500);
  }
  function publishPartnerHp(ctx: ModeContext, force = false): void {
    const shown = Math.round(100 * partnerVitals.ratio);
    if (force || shown !== pHpShown) { pHpShown = shown; ctx.setHud({ partnerHp: shown }); }
  }
  /** IMPROVE (2026-10-06, #13): the partner's jab connects on its CONTACT BEAT (PARTNER_STRIKE.hitAtSec on the game clock,
   *  the hero's own light hitAt — the tree plays the jab at the hero's de-lagged rate) on the nearest body inside its reach
   *  and its arc from the PARTNER's facing. It used to land on the press, on whatever stood within 1.8 m in any direction. */
  function resolvePartnerHit(ctx: ModeContext): void {
    if (partnerDown.downed || !pStrike) return;
    const bodies = liveBodies();
    const i = partnerTarget({ x: partner.root.position.x, z: partner.root.position.z }, partner.root.rotation.y, bodies.map(xz));
    if (i >= 0) landHit(ctx, bodies[i], false, 'light', partner.root.position);   // the partner's land drops a body too
  }

  /** An agent's strike reaches the player: dodge i-frames (a late one = the perfect read), then the core's vitals —
   *  the post-hit window, the guard's chip (never a drop), or a clean hit on the pool. DOWN only at zero. */
  function agentHitsPlayer(ctx: ModeContext, e: Enemy, bodyImpact?: number): void {
    if (myDown.downed) return;
    // P7: a strike on a BODY player waits for the body's frames to cover its impact, then meets the body's state THEN
    // (the ledger: its guard, its dodge — a perfect read inside BODY_HORDE_PERFECT_SEC of the dodge's onset)
    if (bodyImpact === undefined && bodyDriven()) { const imp = now(); deferred.push(imp, (at) => { if (enemies.includes(e)) agentHitsPlayer(ctx, e, at); }); return; }
    const bs = bodyImpact !== undefined ? ledger.at(bodyImpact) : null;
    if (bs ? bs.evadeOnset !== null : iframeSec > 0) {
      stats.dodged++; focus.gain(FOCUS.dodgeGain);   // MATRIX: a dodge refills Focus
      const perfect = bs ? bodyImpact! - bs.evadeOnset! <= BODY_HORDE_PERFECT_SEC * 1000 : iframeSec > DODGE_IFRAME_SEC + perks.iframeBonus - PERFECT_WINDOW_SEC;
      if (bs) console.info(`[KE-DEF] body dodge ${perfect ? 'PERFECT' : ''} (${Math.round(bodyImpact! - bs.evadeOnset!)} ms before impact)`);
      if (perfect && matrix(ctx, 'perfectDodge')) {
        stats.perfect++;
        gainChi(ctx, 12);
        // FREEFLOW COUNTER: the perfect read strikes back. The attacker in reach takes a cross it walked into, the flow
        // extends and the meter fills faster than a hit would — reading beats mashing.
        const d = Vector3.Distance(player.root.position, e.mob.char.root.position);
        if (d <= 2.6 && !carry) {
          const tp = e.mob.char.root.position, op = player.root.position;
          faceTarget = Math.atan2(tp.x - op.x, tp.z - op.z); faceRate = 30;
          striking = true; strikeSeq++; strikeMove = MOVES.cross; strikeStartedAt = gameSec; strikeHitDone = true;
          myStrike = { weight: 'medium', clip: MOVES.cross.clip, until: now() + STRIKE_MAX_SEC * 1000 };
          landHit(ctx, e, false, 'medium');
          flowStats.counters++;
          onFlow(ctx, flow.counter(gameSec), 'COUNTER');
        } else flowBanner(ctx, 'FOCUS', 800);
      } else gainChi(ctx, 5);
      return;
    }
    // (a pad's X hold counts too, as it stood AT the impact — the review, 2026-09-26)
    const outcome = vitals.takeHit(enemyHitDamage(wave, e.brain.strike), { blocking: bs ? bs.guardHeld || padBlock.heldAt(bodyImpact!) : blocking, blockChipMult: style.blockChipMult });
    if (bs) console.info(`[KE-DEF] body ${outcome} (${Math.round(now() - bodyImpact!)} ms late)`);
    if (outcome === 'iframe') return;                          // still reeling from the last one — no double-tap
    lastHurtAt = clockSec; book.reset(); queue.clear(); landed = [];   // a route dies when you do
    if (outcome === 'blocked') {
      // the guard ABSORBS — a shove, a sliver of chip, pressure not a beating
      stats.blocked++;
      impactUntil = now() + IMPACT_SEC * 1000; meTree.clearBeat('guard_impact');
      gainChi(ctx, 2); ctx.feel?.impact?.(0.2);
      SoundKit.play('impact', { pitch: 0.8, volume: 0.3 });
      shove(e, VITALS.knockbackM * 0.4);
      publishHp(ctx);
      return;
    }
    // a CLEAN hit: the pool takes it, the body reels, the horde waits out the stagger. NEO ARMOUR: a jab never
    // interrupts a swing in flight (the fighter trades through it — the pool pays, the punch lands); a kick does.
    stats.hitsTaken++;
    onFlowBroken(ctx, flow.hurt());                             // FREEFLOW: a clean hit taken breaks the flow (a block does not)
    if (!striking || e.brain.strike === 'kick') {
      hitWeight = e.brain.strike === 'kick' ? 'medium' : 'light'; hitUntil = now() + REACT_SEC * 1000;
      meTree.clearBeat('react_light', 'react_medium');
      endSwing();                                               // the hit interrupts the swing
      dropCarried(ctx);                                         // and opens the hands
    } else stats.traded++;
    gainChi(ctx, 4);
    ctx.feel?.impact?.(e.brain.strike === 'kick' ? 0.55 : 0.4);
    ctx.momentum.report({ kind: 'blunder', weight: -10 });   // taking one cools the run
    if (fx) fx.hit(player.root.position.add(new Vector3(0, 1.2, 0)), e.mob.char.root.position, e.brain.strike === 'kick' ? 'medium' : 'light', '#ff6a5a'); else EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 1.2, 0)), 'sparks');   // VISUAL PASS: a blow TAKEN reads red
    shove(e, VITALS.knockbackM);
    publishHp(ctx);
    if (outcome === 'down') downPlayer(ctx);
  }
  function shove(e: Enemy, metres: number): void {
    const dir = player.root.position.subtract(e.mob.char.root.position); dir.y = 0;
    if (dir.lengthSquared() < 1e-4) dir.copyFrom(facingVec().scale(-1)); else dir.normalize();
    const from = player.root.position.clone(), to = from.add(dir.scale(metres)); clampDisc(to);
    tween(0.14, (k) => { if (!dodging) player.root.position = Vector3.Lerp(from, to, k); });
  }
  function downPlayer(ctx: ModeContext): void {
    vitals.hp = 0; publishHp(ctx); stats.downs++; book.reset(); queue.clear(); landed = []; hitUntil = 0;   // the knockdown, not a flinch first
    dropCarried(ctx); endSwing(); blocking = false; padBlock.release(now());
    // THE RUN ENDS (MECHANICS PASS, 2026-09-15). The partner revived every knockdown, so a fighter who stopped fighting sat in
    // an endless run that could never end (the release gauntlet: 90 s mashing + 60 s hands-off, no card). Arcade lives: the
    // partner can pick you up MAX_REVIVES times; the knockdown after that is the end of the run, and the HUD says how many are left.
    if (!partnerDown.downed && stats.downs <= MAX_REVIVES) {
      // Phase 8 co-op rule kept: DOWN (not out) while the partner stands — they can revive you
      myDown.down(clockSec);
      SoundKit.play('crowdGroan');   // the tree: knockdown → the floor until the revive, then the get-up
      const left = MAX_REVIVES - stats.downs;
      ctx.setHud({ banner: left > 0 ? `YOU ARE DOWN — PARTNER CAN REVIVE YOU (${left} MORE)` : 'YOU ARE DOWN — LAST REVIVE' });
    } else {
      SoundKit.play('crowdGroan');
      outFlag = true; animate(0, 0);   // KO: the tree's knockdown → floor
      endSlowMo(ctx);
      ctx.end(`WAVE_${wave}`, totalKos * 100 + wave * 50 + Math.round(flow.points), { wave, kos: totalKos, bestFlow: flow.best });
    }
  }

  /** Once per frame: the player's and the partner's trees (ANIM-READABILITY — the one owner of their clips). */
  function animate(mySpeed01: number, partnerSpeed01: number): void {
    if (!meTree || !partnerTree) return;
    const t = now();
    if (myStrike && t > myStrike.until) { striking = false; myStrike = null; }   // a strike the tree never settled (safety, never measured)
    if (pStrike && t > pStrike.until) pStrike = null;
    const mine: CombatAnimInput = {
      speed01: blocking || myDown.downed ? 0 : mySpeed01, dashing: false, hasWeapon: false,
      speedMps: blocking || myDown.downed ? 0 : myMps,   // STRIDE MATCHING: real ground speed
      striking: myStrike?.weight ?? null, strikeClip: myStrike?.clip,
      strikeSpeed: myStrike && strikeMove ? strikeMove.speed : undefined, strikeHitSec: myStrike && strikeMove ? STRIKE_TIMING[strikeMove.weight].hitAt * style.startupMult : undefined, strikeTurned: !!spinMove, strikeDistM: myStrike?.distM, strikeSeq,   // THE-HUNDRED: the de-lagged rate; a cancelled link replays
      blocking, dodging, dodgeClip, evadeWay: dodgeWay, evadeSec: dodgeSec, airborne: meAir.airborne, parryFlash: false, guardImpactFlash: t < impactUntil,
      hitBy: t < hitUntil ? hitWeight : null, down: myDown.downed, out: outFlag, ulting: false,
    };
    // BIOMECH-WAVE2 G5: the same reads, as a BODY. `engaged` is "there is a horde in the ring" — between waves and in
    // the shop the hero stands in the idle instead of guarding an empty arena.
    meBio.speed01 = mine.speed01; meBio.strafe = 0; meBio.approach = 0;
    meBio.striking = myStrike?.weight ?? null; meBio.blocking = blocking; meBio.dodging = dodging;
    meBio.guardImpact = t < impactUntil; meBio.hitBy = t < hitUntil ? hitWeight : null;
    meBio.down = myDown.downed || outFlag; meBio.out = outFlag;
    meBio.rising = myDown.downed && myDown.channelSec > 0; meBio.engaged = enemies.length > 0 && !shopOpen;
    pBio.speed01 = partnerSpeed01; pBio.striking = pStrike?.weight ?? null; pBio.down = partnerDown.downed;
    pBio.engaged = enemies.length > 0 && !shopOpen;
    meTree.update(mine);
    partnerTree.update({
      speed01: partnerSpeed01, dashing: false, hasWeapon: false, striking: pStrike?.weight ?? null, strikeClip: pStrike?.clip,
      strikeSpeed: pStrike ? MOVES.jab.speed : undefined, strikeHitSec: pStrike ? PARTNER_STRIKE.hitAtSec : undefined,   // #13: the hero's de-lagged jab, so its contact is PARTNER_STRIKE.hitAtSec
      blocking: false, parryFlash: false, guardImpactFlash: false, hitBy: t < pHitUntil ? pHitWeight : null, down: partnerDown.downed, out: false, ulting: false,
    });
  }

  function tryDodge(ctx: ModeContext, kind: 'dash' | 'homing' | 'lean' = 'dash'): boolean {   // STORM: the dodge IS the dash (i-frames, the perfect read); the chakra dash homes on the target (P7: 'lean' = the body's slip / duck, the lean in place; true when the dodge was taken — the review, 2026-09-26)
    if (myDown.downed || shopOpen) return false;
    if (dodging && kind !== 'homing') return false;   // the double tap lands mid-dash by definition: the chakra dash takes the running dash over
    if (dodging) { dodging = false; dyn.cancels++; }
    if (carry?.swinging) return false;
    if (striking && !swingCancelable()) return false;
    if (striking) { dyn.cancels++; endSwing(); }        // THE-HUNDRED: dodge-cancel — the beat-em-up's signature move
    dropCarried(ctx); queue.clear();
    dodging = true;
    iframeSec = DODGE_IFRAME_SEC + perks.iframeBonus;
    // A dodge breaks the LIGHT chain (ComboTracker's own rule) but deliberately NOT a route: dodge-cancelling
    // into the next link is the signature move of every beat-em-up worth playing, and a route that a dodge
    // killed would punish the exact thing the mode should reward.
    book.reset();
    const steered = kind !== 'lean' && Math.hypot(stickX, stickY) > 0.2;
    // STORM: the chakra dash homes on the target the stick (or the facing) picks — a rush in, stopping a reach short
    const bodiesD = liveBodies(); const tiD = kind === 'homing' ? pickTarget({ x: player.root.position.x, z: player.root.position.z }, stickWorld(ctx), bodiesD.map((e) => ({ x: e.mob.char.root.position.x, z: e.mob.char.root.position.z, threat: e.brain.attacking }))) : -1;
    const homeTo = tiD >= 0 ? bodiesD[tiD].mob.char.root.position : null;
    const dir = homeTo
      ? new Vector3(homeTo.x - player.root.position.x, 0, homeTo.z - player.root.position.z).normalize()
      : steered
        ? ctx.camDirector.stickWorldLatched(stickX, stickY).normalize()
        : kind === 'homing' ? facingVec() : facingVec().scale(-1);            // no input = dodge backward: the LEAN (a chakra dash with nobody: forward)
    dodgeClip = kind === 'homing' ? 'karate_rush' : steered ? DODGE_SLIP : LEAN_DODGE;
    lastDashSec = gameSec;
    SoundKit.play('whoosh', { pitch: 1.5, volume: 0.4 });
    const from = player.root.position.clone();
    const dashM = kind === 'lean' ? 0 : homeTo ? Math.max(0.5, Math.min(6.5, Math.hypot(homeTo.x - from.x, homeTo.z - from.z) - 1.4)) : kind === 'homing' ? 6.0 : DODGE_DISTANCE * perks.dodgeMult;   // STORM: the chakra dash covers the gap
    let to = from.add(dir.scale(dashM)); clampDisc(to);
    let slideSec = kind === 'homing' ? Math.max(0.22, Math.min(0.5, dashM / 13)) : DODGE_SLIDE_SEC;
    // PARKOUR IN THE HUNDRED (2026-09-15, owner decision): the dodge reads the ring. Steered OUT at the edge it is a WALL
    // JUMP back into the fight (it was the captured backflip until 2026-12-17: no flips, owner); steered AT a staggered or downed body close in front it is a VAULT over it
    // (the captured pk_vault). Both keep the dodge's i-frames held for the whole move.
    const owned = player.animator.clipNames;
    if (steered) {
      const pos = player.root.position, r = Math.hypot(pos.x, pos.z);
      const outward = r > 1e-3 ? (dir.x * pos.x + dir.z * pos.z) / r : 0;
      const over = liveBodies().find((e) => {
        const p = e.mob.char.root.position, dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz);
        return d > 0.4 && d < 2.4 && (e.stunUntil > gameSec || e.airUntil > gameSec) && (dx * dir.x + dz * dir.z) / d > 0.8;
      });
      if (insideBy(pos, arena.shape) < 1.3 && outward > 0.6) {
        dodgeClip = 'karate_jump';
        to = from.subtract(dir.scale(2.2)); clampDisc(to);
        slideSec = Math.max(DODGE_SLIDE_SEC, WALL_JUMP_SEC);
        ctx.setHud({ banner: 'WALL JUMP' }); setTimeout(() => ctx.setHud({ banner: '' }), 600);
      } else if (over && owned.has('pk_vault')) {
        dodgeClip = 'pk_vault';
        const p = over.mob.char.root.position;
        to = new Vector3(p.x + dir.x * 1.6, from.y, p.z + dir.z * 1.6); clampDisc(to);
        slideSec = Math.max(DODGE_SLIDE_SEC, (player.animator.durationOf('pk_vault') ?? 1) * 0.7);
        ctx.setHud({ banner: 'VAULT' }); setTimeout(() => ctx.setHud({ banner: '' }), 600);
      }
    }
    // a picked style's evade (a side flip, the esquiva) is a whole captured move: the dodge lasts as long as it does
    const playedDodge = styleVariant(dodgeClip, styleMotionOf(player.animator)?.vocab ?? null, owned);
    dodgeWay = steered && dodgeClip === DODGE_SLIP && playedDodge === dodgeClip ? evadeWay(dir.x, dir.z, player.root.rotation.y) : undefined; dodgeSec = slideSec;   // lane/fight-moves (combat.modeDodgesV1)
    if (hasRootTrack(playedDodge)) slideSec = Math.max(slideSec, (player.animator.durationOf(dodgeClip) ?? 0.8) * 0.85);
    iframeSec = Math.max(iframeSec, slideSec);
    // on the GAME clock: a perfect read's slow-mo stretches the slide with the lean
    tween(slideSec, (k) => { player.root.position = Vector3.Lerp(from, to, 1 - (1 - k) * (1 - k)); }, () => { dodging = false; dodgeEndSec = gameSec; });   // the tree's dodge settles on its own
    return true;
  }

  /** P7: the ledger follows the body's own guard, per packet and per frame: 'down' lets a body guard go (a pad's X hold keeps
   *  its own); a guard the ledger holds that the fighter has not taken up — held through a wave's start, a dodge, or its up
   *  refused in the shop — is taken up as soon as the fighter can (the review, 2026-09-26). What a waiting hit needs is
   *  kept (deferred.oldest). */
  function bodyLedgerFrame(view: BodyView, t: number): void {
    const g = ledger.frame(view, t, deferred.oldest);
    if (g === 'down' && bodyGuard) { bodyGuard = false; if (!padBlock.held) blocking = false; }
    else if (ledger.guardUp && !bodyGuard && !shopOpen && !myDown.downed && !dodging) { drive.body(t); bodyGuard = true; blocking = true; }
  }

  /** P7: one fight-read event from the body — taken only in the fight (the shop and the floor take nothing: the shop's A / B
   *  are the pad's), never refused out loud. A step is not taken: the next strike re-targets and closes (lungeFor). */
  function onBodyEvent(ctx: ModeContext, ev: BodyEvent, view: BodyView): boolean {
    const t = now();
    ctxRef = ctx;
    bodyLedgerFrame(view, t);
    if (shopOpen || myDown.downed) return false;
    if (ev.kind !== 'blow' && ev.kind !== 'legKick' && ev.kind !== 'guard' && ev.kind !== 'evade') return false;
    const it = bodyDriver.intent(ev, view, t);
    if (!it) return false;
    if (it.kind === 'guard') ledger.guard(it);
    switch (it.kind) {
      case 'guard':
        drive.body(t);
        if (it.up) { if (!dodging) blocking = true; } else if (!padBlock.held) blocking = false;
        bodyGuard = it.up && blocking;
        console.info(`[KE-BODY] guard ${it.up ? 'up' : 'down'}`);
        return true;
      case 'strike':
        if (dodging) return false;
        drive.body(t);
        strike(ctx, it.token, { move: MOVES[it.move], onsetSec: gameSec - (t - it.onsetPage) / 1000 });
        return true;
      case 'evade':
        drive.body(t);
        // (the i-frames only with the dodge itself: refused — mid-dodge, mid-swing, carrying — it whiffs nothing: the review)
        if (!tryDodge(ctx, 'lean')) return false;
        ledger.evade(it, (DODGE_IFRAME_SEC + perks.iframeBonus) * 1000);
        console.info(`[KE-BODY] ${it.form}${it.side ?? ''}`);
        return true;
      default: return false;
    }
  }

  const landLeft = (e: Enemy): number => {
    const b = e.brain;
    if (!b.attacking) return -1;
    const left = b.phase === 'windup' ? windupSecFor(b.wave) - b.t + b.landAt : b.landAt - b.t;
    return left >= 0 ? left : -1;
  };
  const nextLandIn = (): number => {
    let best = -1;
    for (const e of enemies) {
      const left = landLeft(e);
      if (left >= 0 && (best < 0 || left < best)) best = left;
    }
    return best;
  };
  /** IMPROVE (2026-10-06): set ONCE at load — the closure reads the live horde, so a new object every frame bought nothing. */
  function publishFight(ctx: ModeContext): void {
    const md = (ctx.scene.metadata ??= {}) as Record<string, unknown>;
    // lane/fight-b: MERGED, not replaced. The restart above has just put the grade rig's reads (foe, shop) on this seam, and replacing it here
    // dropped them: the rig's bot saw no foe, never walked in and never struck (0 strikes, F 23 against F 14 for nobody playing). Reads only.
    md.fight = { ...(md.fight as object | undefined), landsIn: () => nextLandIn(), chi: () => chi, ready: () => flow.takedownReady, down: () => myDown.downed,
      near: (m: number) => { const p = player.root.position; let n = 0; for (const e of enemies) if (Math.hypot(e.mob.char.root.position.x - p.x, e.mob.char.root.position.z - p.z) <= m) n++; return n; } };
  }
  const cueAt = new Vector3(), cueScreen = new Vector3();
  function tickThreatCues(ctx: ModeContext): void {
    const cam = ctx.scene.activeCamera;
    const engine = ctx.scene.getEngine();
    const w = engine.getRenderWidth();
    const h = engine.getRenderHeight();
    // IMPROVE (2026-10-06): no allocation per enemy per frame — ProjectToRef into a scratch vector against the identity,
    // and the cues and arrows wear two shared materials (each used to build its own)
    const vp = cam && w > 2 && h > 2 ? cam.viewport.toGlobal(w, h) : null;
    const view = ctx.scene.getTransformMatrix();
    for (const e of enemies) {
      const rp = e.mob.char.root.position;
      const left = landLeft(e);
      const showCue = left > 0 && left < 0.6 && !e.carried;
      if (showCue) {
        if (!e.cue) {
          const cue = MeshBuilder.CreatePlane(`threat_cue_${e.mob.char.root.uniqueId}`, { width: 0.28, height: 0.28 }, ctx.scene);
          cue.billboardMode = Mesh.BILLBOARDMODE_ALL;
          cue.isPickable = false; uncastShadow(ctx.scene, cue);
          cue.material = sharedMat(ctx, '#ff3355');
          e.cue = cue;
        }
        e.cue.isVisible = true;
        e.cue.position.copyFromFloats(rp.x, rp.y + BAR_Y + 0.38, rp.z);
        const s = 0.65 + (0.6 - left);
        e.cue.scaling.set(s, s, 1);
      } else if (e.cue) e.cue.isVisible = false;

      let off = false;
      if (vp) {
        cueAt.copyFromFloats(rp.x, rp.y + 1.2, rp.z);
        const p = Vector3.ProjectToRef(cueAt, Matrix.IdentityReadOnly, view, vp, cueScreen);
        off = p.z < 0 || p.z > 1 || p.x < 12 || p.y < 12 || p.x > w - 12 || p.y > h - 12;
      }
      e.offAt = off ? e.offAt || clockSec : 0;   // lane/lock-swarm
      if (off && !e.carried) {
        if (!e.arrow) {
          const arrow = MeshBuilder.CreateCylinder(`threat_arrow_${e.mob.char.root.uniqueId}`, { diameterTop: 0, diameterBottom: 0.22, height: 0.42, tessellation: 6 }, ctx.scene);
          arrow.isPickable = false; uncastShadow(ctx.scene, arrow);
          arrow.material = sharedMat(ctx, '#ffcc33');
          e.arrow = arrow;
        }
        const from = player.root.position;
        const dx = rp.x - from.x, dz = rp.z - from.z, len = Math.hypot(dx, dz) || 1;
        e.arrow.isVisible = true;
        e.arrow.position.copyFromFloats(from.x + (dx / len) * 3.2, from.y + 1.55, from.z + (dz / len) * 3.2);
        if (hordeTurnsOn()) { const hot = e.brain.attacking || len < 2.6; e.arrow.material = sharedMat(ctx, hot ? '#ff3355' : '#ffcc33'); e.arrow.scaling.setAll(hot ? 1.5 : 1); }   // lane/lock-swarm: red and bigger = it is the next to strike
        e.arrow.rotation.z = Math.PI / 2;
        e.arrow.rotation.y = Math.atan2(dx, dz);
      } else if (e.arrow) e.arrow.isVisible = false;
    }
  }
  function publishTelemetry(ctx: ModeContext): void {
    if (process.env.NODE_ENV !== 'development') return;
    const md = (ctx.scene.metadata ??= {}) as Record<string, unknown>;
    md.karateNeo = {
      focus: { value: Math.round(focus.value), active: focus.active, starts: focus.starts, heldSec: +focus.heldSec.toFixed(2), ...matrixStats, wallRun: !!wallRun, wallKick: !!wallKick, roomClock: enemies[0]?.mob.char.animator.currentTimeScale ?? 1, heroClock: player.animator.currentTimeScale, roomMps: +roomMps.toFixed(2), heroMps: +heroMps.toFixed(2) },   // MATRIX FOCUS
      hp: Math.round(vitals.hp), hpMax: vitals.maxHp, wave, coins: shards, chi: Math.round(chi), slowMo: +slowmo.sec.toFixed(3), slowMoKind: slowmo.kind ?? '', slowMos: slowmo.episodes, timeScale: ctx.scene.animationTimeScale,
      attackers: attackers(), enemies: enemies.length, shop: shopOpen, down: myDown.downed, partnerRoot: partner?.root.name ?? '',
      partnerHp: Math.round(partnerVitals.hp), partnerDown: partnerDown.downed, partnerOut, queued: queuedSpawns, rigged: rigged(), parked: parkedRigs.length, hordeSpeed: +hordeSpeed.toFixed(3),   // IMPROVE (2026-10-06)
      nextLandIn: +nextLandIn().toFixed(3),   // seconds until the nearest agent's strike lands (−1 = none in flight) — the probe's perfect-dodge driver
      pp: mePosture?.layer.get() ?? null, ppAlly: partnerPosture?.layer.get() ?? null, bio: { ...meBio },   // BIOMECH-WAVE2 probes
      aim: (() => { const n = nearestTo('me'); return n ? { x: n.mob.char.root.position.x, y: n.mob.char.root.position.y + 1.32, z: n.mob.char.root.position.z } : null; })(),
      ...stats,
      flow: { count: flow.count, best: flow.best, mult: flow.mult(), meter: +flow.meter.toFixed(2), points: Math.round(flow.points), ready: flow.takedownReady, ...flowStats, lastClip: myStrike?.clip ?? '' },
      dyn: { ...dyn, string: book.history.join(''), queued: queue.pending, carrying: !!carry, stunnedNow: enemies.filter((e) => e.stunUntil > gameSec).length, strikeSeq },
      // lane/lock-swarm: where each body is in the queue (the film rig proves the turns in the running mode with it)
      turns: enemies.map((e) => ({ id: e.mob.char.root.uniqueId, x: +e.mob.char.root.position.x.toFixed(2), z: +e.mob.char.root.position.z.toFixed(2), ph: e.stunUntil > 0 ? 'stun' : e.carried ? 'carried' : e.orbitUntil > 0 ? 'wait' : e.brain.phase, in: e.goIn, off: !!e.offAt, ally: e.onAlly })),
      nearestM: (() => { const n = nearestTo('me'); return n ? +Math.hypot(n.mob.char.root.position.x - player.root.position.x, n.mob.char.root.position.z - player.root.position.z).toFixed(2) : -1; })(),
      heroYaw: +((player.root.rotation.y * 180) / Math.PI).toFixed(1),
    };
  }

  return {
    modeId: 'karate', mood: 'dojoWarm', camPreset: 'fightShoulder',
    // MOVEMENT PLAY P7: the body plays The Hundred only behind its flag (read at mount — the dev probe's ?bodyfight=karate)
    get body() { return bodyFightOn('karate') ? { claims: FIGHT_CLAIMS, lines: FIGHT_CARD_LINES } : undefined; },
    get onBody() { return bodyFightOn('karate') ? onBodyEvent : undefined; },

    async load(ctx) {
      sceneRef = ctx.scene;
      // THE POOL IS THE ATHLETE'S. The band arrives from the host through the harness; absent is a guest,
      // and a guest is READY rather than penalised (core/PrqVitals).
      vitals = new PlayerVitals(prqMaxHp(VITALS.maxHp, ctx.prqBand));
      prqSpeed = prqSpeedMult(ctx.prqBand ? prqGrade(BAND_SCORE[ctx.prqBand]) : null);
      // THE SCHOOL, read HERE and not in the factory body — that runs when the mode registry is built, which
      // on Next is during SSR with no window and no URL, so every pick would resolve to the default. See
      // combat/loadout.ts hordeStyle() for why POWER becomes arc rather than damage in this mode.
      style = hordeStyle(blendTraits(readBlend()));
      // logged like [KE-ROUTE] beside it: the one line that lets a probe (or a bug report) confirm the pick
      // actually reached the fight, rather than only that the screen stored it
      console.info(`[KE-STYLE] ${blendName(readBlend())} reach ${style.reachMult.toFixed(2)} startup ${style.startupMult.toFixed(2)} arc ${style.arcBonusDeg >= 0 ? '+' : ''}${style.arcBonusDeg.toFixed(0)} block ${style.blockChipMult.toFixed(2)} chi ${style.chiMult.toFixed(2)} chain ${style.chainMult.toFixed(2)}`);
      // Build the arena FIRST so the M37 spawn guard sees a populated world
      // (>=8 meshes) and the dojoWarm ambient bed has somewhere to live.
      arena = readCombatArena('karate');
      console.info(`[ARENA] karate · ${describeArena(arena)}`);
      karateVenue = mountVenue(ctx, 'karate_endless', { keepGameplayCamera: true, arena });
      arenaHandle?.dispose(); arenaHandle = buildArena(ctx.scene, arena);
      fx?.dispose(); fx = mountCombatFx(ctx.scene); pres?.dispose(); pres = mountPresentation(ctx.scene, ctx.lights?.pipeline);
      cin?.dispose(); cin = mountCinemaRig(ctx.scene, ctx.camera);   // WAVE 3: the finisher's camera layer
      sups?.dispose(); sups = combatUltimatesOn('karate') ? mountSuperDirector({ mode: 'karate', scene: ctx.scene, camera: ctx.camera, pres, juice: ctx.juice, cin }) : null;   // lane/combat-hud
      domBars?.dispose(); domBars = combatBars2On('karate') ? mountOverheadBars(ctx.scene) : null;
      // L4 — the Shadow Gauntlet is a gauntlet, and a gauntlet has an audience.
      // Ringed OUTSIDE the fighting area and inside the mat, so nobody stands
      // anywhere the fight can reach. Instanced silhouettes, never rigs: this
      // mode already carries up to twelve pursuers plus an ally, and L4's own
      // rule is that a crowd must not compete with characters for frame budget.
      // IMPROVE (2026-10-06): the ring was a fixed 10.2 m (the 7.5 disc + 2.7);
      // it is read off the PICKED arena now, which ARENA_SCALE grew — a fixed
      // ring would have stood inside the Foundry's corners and 0.8 m off the
      // gauntlet's stone wall. arenas.test holds it outside the edge, on the mat.
      // IMPROVE (2026-10-06): a phone gets HUNDRED_PHONE_ONLOOKERS of them (every fourth spot of the same ring, so it still
      // reads as a ring) — 7 roster bodies were a third of the 22 skinned bodies perf-guard measured against a 16 ceiling.
      bodies?.dispose(); bodies = hordeBakedBody(ctx.scene) ? mountHordeBodies(ctx.scene, { focus: () => player?.root.position ?? null, fullNear: hordeFullNear }) : null;   // lane/fight-b
      const spots = crowdRing(arena, CROWD_GAP.karate, 14, CROWD_PHASE.karate).map((p) => new Vector3(p.x, 0, p.z));
      crowd = new Onlookers(ctx.scene, ctx.scene.metadata?.felTier === 'mobile' ? spots.filter((_, i) => i % 4 === 0).slice(0, hordePhoneCrowd(ctx.scene) ? 0 : HUNDRED_PHONE_ONLOOKERS) : spots, '#3B2A52',   // lane/fight-perf: none on a phone with perf.hordePhoneCrowd (a look cut)
       
        undefined, { ...(hordePhoneBodies(ctx.scene) ? { phoneLod: true } : {}), ...(hordePhonePlain(ctx.scene) ? { plain: true } : {}), ...(bodies ? { noMerge: true, onBody: (c: SpawnedCharacter) => bodies?.add(c, { cast: false }) } : {}) });   // lane/fight-perf: the onlookers' lighter bodies (perf.hordePhoneBodies), plain (perf.fightPhonePlain)
      if (!karateVenue) VenueKit.buildDojo(ctx.scene);
      EffectsKit.ambient(ctx.scene, 'dojo');
      setBatchDrop?.(); setBatchDrop = mountFightSetBatcher(ctx.scene, { horde: true });   // lane/fight-perf (perf.fightPhoneSet + perf.hordePhoneSet)
      player = await CharacterLibrary.spawn(ctx.scene, CFG.heroUrl, { position: new Vector3(0, 0, 1.5), startClip: IDLE_CLIP });
      neverBindPose(player.animator, IDLE_CLIP);
      installSafePlay(player.animator, 'agent-player');
      ctx.groundLock?.track(player.root, player.skeleton);
      ctx.heroRef.current = player.root;
      youRing?.dispose(); youRing = null;
      ring?.dispose(); ring = mountPlayerRing(ctx.scene, player.root, { color: '#38bdf8', icon: readPlayerIcon() });   // PLAYER RING: the hp gauge at the feet, the glyph beside it
      if (process.env.NODE_ENV === 'development') (ctx.scene.metadata ??= {}).endlessProbe = { hundredth: () => hundredth(ctx, player.root.position.add(new Vector3(1.2, 0, 1.6))), heal: () => { vitals.hp = vitals.maxHp; } };   // WAVE 3: the proof rig calls the 100th-KO finisher without playing 100 KOs (dev builds only)

      partner = await CharacterLibrary.spawn(ctx.scene, CFG.heroUrl, { position: new Vector3(1.6, 0, 0.8), tint: '#22d3ee', startClip: IDLE_CLIP });
      neverBindPose(partner.animator, IDLE_CLIP);
      installSafePlay(partner.animator, 'agent-partner');
      ctx.groundLock?.track(partner.root, partner.skeleton);
      meTree = new CombatAnimTree(player.animator);
      applyInertialBlend(player.animator, 'measured');   // SWITCH-ON: on by default here (anim.inertialModesOn; 0 = linear, as before)   // GAMEPLAY-CLEAN P2 #2: AF-1 inertial transitions behind anim.inertial (default off: linear, unchanged)
      applyInertialBlend(partner.animator, 'measured');   // ANIM-WIRING: and the partner's
      partnerTree = new CombatAnimTree(partner.animator);
      // G5: the hero and the ally carry the chest / shoulders / head; the aim is the nearest agent's chest (the ring's
      // objective), the eyes go with it. No horde body gets a layer — see the header.
      mePosture?.dispose(); partnerPosture?.dispose();
      // IMPROVE (2026-10-06): the per-frame memo (nearestTo), and the aim point written into one vector per body
      const meAim = new Vector3(), allyAim = new Vector3();
      const chestOfNearest = (who: 'me' | 'ally'): Vector3 | null => { const n = nearestTo(who); if (!n) return null; const p = n.mob.char.root.position, out = who === 'me' ? meAim : allyAim; return out.copyFromFloats(p.x, p.y + 1.32, p.z); };
      mePosture = mountPostureLayer(ctx.scene, player.skeleton, player.root, () => {
        const { window, pose, legs } = combatPose(meBio);
        const at = chestOfNearest('me');
        const spent = 1 - Math.max(0, Math.min(1, vitals.hp / VITALS.maxHp));
        const dyn = dynamicPose(pose, meMotion.signals(meBio.speed01, spent, false), window, COMBAT_DYNAMIC);
        return { pose: dyn, legs, aim: at, eyes: at, window };
      }, 'KE-PP');
      partnerPosture = mountPostureLayer(ctx.scene, partner.skeleton, partner.root, () => { const { window, pose, legs } = combatPose(pBio); const at = chestOfNearest('ally'); return { pose, legs, aim: at, eyes: at, window }; }, 'KE-PP-ALLY');
      faceTarget = null;
      meTree.onSettle = (st) => {
        if (!st.startsWith('strike_')) return;
        if (carry?.swinging) return;                     // the body swing owns the turn until its tween ends
        endSwing();
        // THE-HUNDRED: a press made inside the swing waits in the StrikeQueue (0.4 s) and fires at the cancel point in
        // update() — this used to consume the harness's 140 ms buffer here, at the clip's END, which ate 9 of 12 presses
        const q = queue.take(gameSec); if (q) strike(ctx, q.btn);
      };
      partnerTree.onSettle = (st) => { if (st.startsWith('strike_')) pStrike = null; };
      myStrike = null; pStrike = null; impactUntil = 0; outFlag = false; hitUntil = 0;
      // #13 / #15: the partner's pool, its swing and its down state start clean
      partnerVitals = new PlayerVitals(PARTNER_MAX_HP); partnerOut = false; pLastHurtAt = -1e9; pHpShown = -1; pHitUntil = 0;
      pHitPending = false; pFace = null; revivingPartner = false; partnerDown.revive(); myDown.revive(); timeShown = -1;

      localSource = new LocalInputSource();
      playerSlot = new PlayerSlot('player', localSource, true);
      // NETPLAY CO-OP (2026-09-12): the partner is an ALLY, so ?net=<room> seats a second human
      // beside you against the horde rather than opposite you. Same one-line source swap as 1v1;
      // with no flag present the PartnerAISource is constructed exactly as before.
      net = attachNetplay('karate');
      partnerSlot = net
        ? new PlayerSlot('partner', net.sourceFor('partner'), false)
        : new PlayerSlot('partner', new PartnerAISource(
          () => partner.root.position, () => nearestTo('ally')?.mob.char.root.position ?? null, 1.6,
          () => (myDown.downed ? player.root.position : null),
          () => partnerDown.downed,   // #15: down, it waits
        ), false);

      runEpoch++; spawning = 0; queuedSpawns = 0; unlaunched = 0; parkedRigs.length = 0;
      // IMPROVE (2026-10-06): every body moves every frame (no 15 Hz hops); #15: a hunter chases the partner while it stands
      const allyTarget = { pos: Vector3.Zero(), vel: pVelS };
      allyHunters.clear();
      const huntTarget = (m: Mob): { pos: Vector3; vel: Vector3 } | null => {
        if (!allyHunters.has(m) || !partnerUp()) return null;
        allyTarget.pos = partner.root.position;
        return allyTarget;
      };
      pool = new MobPool({ everyFrame: true, targetOf: huntTarget });
      wave = process.env.NODE_ENV === 'development' && typeof window !== 'undefined' ? Math.max(0, Number(new URLSearchParams(window.location.search).get('wave') ?? 1) - 1) || 0 : 0;   // lane/lock-swarm: a film starts at a big wave (dev builds only)
      totalKos = 0; chi = 0; enemies = []; pickups = []; tweens = []; shards = 0; shop.owned.clear(); shop.sel = 0;
      // lane/fight-perf: the Performance Grade's live tally (the end stats' shape plus the perf… counts); dropped in dispose
      resetFightTally(perfT, now()); perfBase.taken = stats.hitsTaken; perfBase.blocked = stats.blocked; perfBase.reads = stats.perfect;
      perfDrop?.(); perfDrop = perfLiveSource('karateEndless', () => ({ wave, kos: totalKos, bestFlow: flow.best, ...fightTallyStats(perfT, now()),
        perfTaken: stats.hitsTaken - perfBase.taken, perfBlocked: stats.blocked - perfBase.blocked, perfReads: stats.perfect - perfBase.reads, perfScore: totalKos * 100 + wave * 50, perfOpp: 0 }));
      (ctx.scene.metadata ??= {}).perfTally = () => perfLiveSnapshot('karateEndless');   // lane/fight-perf: the phone rig reads the played run's tally
      // lane/fight-perf: the duels' read-only fight seam, for the grade rig's fight bot (the dev-only karateNeo carries the same reads)
      (ctx.scene.metadata ??= {}).fight = { landsIn: () => nextLandIn(), foe: () => { const n = nearestTo('me'); return n ? { dx: n.mob.char.root.position.x - player.root.position.x, dz: n.mob.char.root.position.z - player.root.position.z } : null; }, shop: () => shopOpen };
      finDone = false; finT = 0; cin?.cancel();   // WAVE 3
      landed = []; lastLandAt = -Infinity;
      // `?fight=` sets the ratings so the earned routes and the chi burst can be driven and measured; without a
      // PRQ scan plumbed into the modes a fighter is a baseline body. Same seam as Karate VS and Mixed Combat.
      // IMPROVE (2026-10-06): the PRQ band the harness carries earns the vocabulary now (a guest / RECOVERING = the baseline);
      // `?fight=` still overrides it for a probe
      myRatings = ratingsForBand(ctx.prqBand);
      if (typeof window !== 'undefined') {
        const v = Number(new URLSearchParams(window.location.search).get('fight'));
        if (Number.isFinite(v) && v > 0) {
          myRatings = ratingsFrom({ agility: v, speed: v, flexibility: v, power: v, strength: v, mental: v });
          console.info(`[KE-STYLE] ratings quickness ${myRatings.quickness.toFixed(0)} force ${myRatings.force.toFixed(0)} (override)`);
        }
      }
      perks = shop.state(); vitals.setMax(perks.maxHp, true); vitals.iframeSec = 0; hpShown = -1; lastHurtAt = -1e9;
      flow.reset(); hitCount = 0;
      book.reset(); queue.clear(); carry = null; gameSec = 0; dodgeEndSec = -1e9; strikeSeq = 0; strikeMove = null; strikeHitDone = true; landed = []; shopOpen = false;
      deferred.clear(); ledger.reset(); bodyQueued = null; ctxRef = ctx;   // P7
      striking = false; blocking = false; dodging = false; xHoldSec = -1; iframeSec = 0; lastXTapSec = -1e9; lastDashSec = -1e9; endSlowMo(ctx); padBlock.reset();
      hundredCam.reset(); camBaseFov = -1;   // CAM-FIXES: the declared cut — the first frame starts at the fighter, nothing eased from before
      ctx.camDirector.snapTo(player.root.position, player.root.position.add(facingVec()));
      karateVenue?.hidePlaceholders();  // M74
      SoundKit.startAmbient('dojo');
      publishFight(ctx);
      await spawnWave(ctx);
      publishHp(ctx, true); publishPartnerHp(ctx, true);
      ctx.setHud({ chi, coins: shards, hint: 'Strings: A A A · A A B WHIRLWIND · A B Y HAMMER · B B Y TYPHOON · stick AT a body + Y = RUSH · pull back + B = SPIN BACK KICK · L1 on a staggered body = GRAB (A swing · Y throw) · tap BLOCK late on a wind-up = COUNTER · land 8 = TAKEDOWN (L1) · a miss or a hit taken breaks the flow · R1 = POWER BURST' });
    },

    onInput(ctx, e: FelInput) {
      SoundKit.unlock();
      if (e.t === 'button' && sups?.swallow(e.pressed)) return;   // lane/combat-hud: a press skips a playing stinger
      localSource.feed(e);
      // P7: who is driving — a real press or push is the pad's
      if (e.src !== 'body' && ((e.t === 'button' && e.pressed) || (e.t === 'stick' && Math.hypot(e.x, e.y) > 0.35))) drive.pad(now());
      if (e.t === 'stick' && e.side === 'L') { stickX = e.x; stickY = e.y; }
      if (e.t === 'trigger' && e.side === 'R') focusHeld = e.value > 0.35;   // MATRIX FOCUS: the right trigger holds bullet time
      if (e.t === 'stick' && e.side === 'R') { lookX = e.x; lookY = e.y; }   // MODE-STICK-FACE: R stick → the director's look orbit
      if (shopOpen) {
        // the shop: ◀ ▶ (or ▲ ▼) browse, A buys, B fights now
        if (e.t === 'dpad' && e.pressed) {
          shop.move(e.dir === 'right' || e.dir === 'down' ? 1 : -1);
          SoundKit.play('uiTick', { volume: 0.3 }); publishShop(ctx);
        }
        if (e.t === 'button' && e.pressed && e.btn === 'A') buySelected(ctx);
        if (e.t === 'button' && e.pressed && e.btn === 'B') closeShop(ctx);
        if (e.t === 'button' && e.btn === 'X') { xHoldSec = -1; blocking = false; padBlock.release(now()); }
        return;
      }
      if (e.t === 'button' && e.pressed) {
        if (e.btn === 'A' || e.btn === 'B' || e.btn === 'Y') strike(ctx, e.btn);
        if (e.btn === 'X') xHoldSec = 0;
        if (e.btn === 'R1') chiBurst(ctx);
        // L1 JUMPS. R1 is the chi burst in this mode and A/B/Y are the strikes, so the shoulder that is
        // free here is the opposite one to the duels' -- the verb is the same, the button is what was left.
        // THE-HUNDRED: L1 is the GRAB when a staggered body is in reach (and the THROW while carrying one) — the jump
        // otherwise, so the verb only exists where it can do something.
        if (e.btn === 'L1' && !carry && flow.takedownReady && takedown(ctx)) { /* FREEFLOW: the takedown is L1's first meaning when it is ready */ }
        else if (e.btn === 'L1' && wallRun) wallKickOff(ctx);                                      // MATRIX: the kick off the wall
        else if (e.btn === 'L1' && focus.active && !carry && !striking && !wallKick && !myDown.downed && tryWallRun(ctx)) { /* MATRIX: up onto the wall */ }
        else if (e.btn === 'L1' && focus.active && process.env.NODE_ENV === 'development' && (carry || striking || wallKick || myDown.downed)) { console.info(`[MATRIX] L1 in Focus went elsewhere: carry ${!!carry} striking ${striking} kick ${!!wallKick} down ${myDown.downed}`); if (carry) throwCarried(ctx); else if (striking && !strikeHitDone) { grabQueuedAt = gameSec; queue.clear(); } }
        else if (e.btn === 'L1' && carry) throwCarried(ctx);
        else if (e.btn === 'L1' && striking && !strikeHitDone && !myDown.downed) { grabQueuedAt = gameSec; queue.clear(); }
        else if (e.btn === 'L1' && !myDown.downed && !tryGrab(ctx) && !striking && meAir.jump()) SoundKit.play('whoosh', { pitch: 0.9, volume: 0.3 });
      }
      if (e.t === 'button' && !e.pressed && e.btn === 'X') {
        const held = xHoldSec;
        xHoldSec = -1;
        if (held >= 0 && held * 1000 < DODGE_TAP_MS) { const dbl = gameSec - lastXTapSec < 0.32; console.info(`[KE-STORM] x tap held ${(held * 1000).toFixed(0)} ms dbl ${dbl} (since ${(gameSec - lastXTapSec).toFixed(2)} s) dodging ${dodging}`); lastXTapSec = dbl ? -1e9 : gameSec; tryDodge(ctx, dbl ? 'homing' : 'dash'); }   // STORM: a tap is the DASH, a double tap the CHAKRA DASH at the target
        padBlock.release(now());
        if (!bodyGuard) blocking = false;   // (P7: a body guard still up keeps the block)
      }
    },

    update(ctx, dtReal) {
      if (sups?.hold(dtReal)) return;   // lane/combat-hud: an ultimate's clip stinger holds the run (combat.clipStingers; never at 0)
      sups?.step(dtReal);
      if (spinApplied) { player.root.rotation.y -= spinApplied; spinApplied = 0; }   // the spin layer: back to the real facing first
      clockSec += dtReal; frameNo++;
      // IMPROVE (2026-10-06, #17): the time left is published (the bezel's clock) and called at 30 s and 10 s — the run used
      // to cut to TIME! unannounced
      {
        const left = HUNDRED_SESSION_CAP_SEC - clockSec, warn = capWarning(left + dtReal, left), shown = Math.max(0, Math.ceil(left));
        if (shown !== timeShown) { timeShown = shown; ctx.setHud({ timeLeft: shown }); }
        if (warn && !outFlag) { SoundKit.play('uiTick', { pitch: warn <= 10 ? 1.5 : 1.2, volume: 0.6 }); if (!shopOpen) flowBanner(ctx, `${warn} SECONDS LEFT`, 1100); }
      }
      if (!outFlag && !shopOpen && clockSec >= HUNDRED_SESSION_CAP_SEC) {
        endSlowMo(ctx);
        ctx.setHud({ banner: 'TIME!' });
        return ctx.end('WAVE_CAP', totalKos * 100 + wave * 50 + Math.round(flow.points), { wave, kos: totalKos, bestFlow: flow.best, capped: 1 });
      }
      ctxRef = ctx;
      { const bv = ctx.body?.(); if (bv) bodyLedgerFrame(bv, now()); deferred.flush(ledger, now()); }   // P7: the body's deferred hits
      ring?.set(Math.max(0, Math.min(1, vitals.hp / Math.max(1, vitals.maxHp))));   // PLAYER RING: hp as the gauge
      { const br = flow.update(gameSec); if (br) onFlowBroken(ctx, br); else if (flow.count > 0) ctx.setHud({ flowDrop: Math.round(flow.drop01(gameSec) * 100) }); }
      // Phase 8: down/revive tick
      if (myDown.downed) {
        const near = Vector3.Distance(partner.root.position, player.root.position) <= REVIVE_RANGE;
        if (myDown.channel(dtReal, near)) {
          myDown.revive();
          vitals.revive(); publishHp(ctx);                      // VITALS.reviveRatio of the pool, with room to stand up (reviveIframeSec)
          lastHurtAt = clockSec;
          SoundKit.play('powerUp', { pitch: 1.1 });
          ctx.setHud({ banner: 'REVIVED — BACK IN THE FIGHT', revive: '' });   // the tree rises through the get-up (#15: the prompt goes too)
          setTimeout(() => ctx.setHud({ banner: '' }), 900);
        } else ctx.setHud({ revive: near ? `PARTNER REVIVING ${Math.round(myDown.channelSec / 3 * 100)}%` : '' });
        if (myDown.bledOut(clockSec) || partnerDown.downed) {   // (#15: both down — nobody left to revive anyone)
          endSlowMo(ctx);
          return ctx.end(`WAVE_${wave}`, totalKos * 100 + wave * 50 + Math.round(flow.points), { wave, kos: totalKos, bestFlow: flow.best });
        }
      }
      // IMPROVE (2026-10-06, #15): the partner's revive is the hero standing by it (the same rule the partner keeps for you).
      // The prompt is a string now (the bezel draws `revive` only as one); bled out, it is OUT for the run, said once.
      if (partnerDown.downed && !partnerOut) {
        revivingPartner = !myDown.downed && Vector3.Distance(player.root.position, partner.root.position) <= REVIVE_RANGE;
        if (partnerDown.channel(dtReal, revivingPartner)) {
          partnerDown.revive(); partnerVitals.revive(); pLastHurtAt = clockSec; stats.partnerRevives++; revivingPartner = false;
          publishPartnerHp(ctx, true);
          SoundKit.play('powerUp', { pitch: 1.1 });
          ctx.setHud({ banner: 'PARTNER REVIVED!', revive: '' });
          setTimeout(() => ctx.setHud({ banner: '' }), 900);
        } else ctx.setHud({ revive: revivingPartner ? `REVIVING PARTNER ${Math.round(partnerDown.channelSec / 3 * 100)}%` : 'PARTNER DOWN — STAND BY THEM' });
        if (partnerDown.downed && partnerDown.bledOut(clockSec)) {
          partnerOut = true; revivingPartner = false;
          ctx.setHud({ revive: '' });
          flowBanner(ctx, 'PARTNER OUT — NOBODY LEFT TO REVIVE YOU', 1600);
        }
      }
      if (!partnerDown.downed) {
        partnerVitals.tick(dtReal);
        if (partnerVitals.hp < partnerVitals.maxHp && clockSec - pLastHurtAt > HP_REGEN_DELAY_SEC) { partnerVitals.heal(HP_REGEN_PER_SEC * dtReal); publishPartnerHp(ctx); }
      }
      // the one clock: the Matrix beat counts down on the real clock, everything in the ring runs at its scale
      const wasSlow = slowmo.active;
      slowmo.tick(dtReal);
      if (wasSlow && !slowmo.active) ctx.scene.animationTimeScale = 1;
      // MATRIX FOCUS: the trigger holds bullet time — the room at a third on the game clock, the hero on his own
      const wasFocus = focus.active;
      if (focusHeld && !focus.active && !myDown.downed && !shopOpen) { if (focus.start()) onFocusStart(ctx); }
      else if (!focusHeld && focus.active) focus.stop();
      if (focus.tick(dtReal)) onFocusEnd(ctx, true);
      else if (wasFocus && !focus.active) onFocusEnd(ctx, false);
      if (wasFocus !== focus.active) applyFocusClocks();
      { const fv = Math.round(focus.value); if (fv !== focusHud || focus.active !== focusHudOn) { focusHud = fv; focusHudOn = focus.active; ctx.setHud({ focus: fv, focusOn: focus.active }); } }
      const dt = dtReal * slowmo.scale * focus.worldScale;
      const dtHero = dtReal * slowmo.scale * focus.heroScale;   // the hero's clock: his movement, his air, the tweens that are his swing
      gameSec += dt;
      // the shop: the horde is down, the clock runs out into the next wave
      if (shopOpen && now() >= shopUntil) closeShop(ctx);

      if (xHoldSec >= 0) {
        xHoldSec += dtReal;
        if (xHoldSec * 1000 >= DODGE_TAP_MS && !padBlock.held && !dodging) { blocking = true; padBlock.press(now()); }   // the tree shows the block (P7: the pad's hold, apart from a body guard)
      }
      iframeSec = Math.max(0, iframeSec - dtReal);
      vitals.tick(dtReal);
      // out of contact the pool refills — the run is a beating survived, not attrition
      if (!myDown.downed && vitals.hp < vitals.maxHp && clockSec - lastHurtAt > HP_REGEN_DELAY_SEC) { vitals.heal(HP_REGEN_PER_SEC * dt); publishHp(ctx); }

      // game-clock tweens (the dodge slide, the shove, the spawn-in, the burst knockback, the KO sink)
      if (tweens.length) {
        const keep: Tween[] = [];
        for (const tw of tweens) { tw.t += dtHero; const k = Math.min(1, tw.t / tw.dur); tw.step(k); if (k >= 1) tw.done?.(); else keep.push(tw); }
        tweens = keep;
      }

      tickShock(dt);
      // THE-HUNDRED: a queued press fires the frame its swing's cancel point opens (or the moment the swing is over)
      if (queue.pending && swingCancelable() && !dodging && !blocking) { const q = queue.take(gameSec); if (q) strike(ctx, q.btn); }
      if (bodyQueued && swingCancelable() && !dodging) { const q = bodyQueued; bodyQueued = null; if (gameSec - q.at <= QUEUE_SEC) strike(ctx, q.key, q); }   // P7: the queued body strike
      if (grabQueuedAt > -Infinity && (strikeHitDone || !striking)) { const fresh = gameSec - grabQueuedAt <= QUEUE_SEC; grabQueuedAt = -Infinity; if (fresh) tryGrab(ctx); }

      playerSlot.poll(dt);
      partnerSlot.poll(dt);
      net?.tick(playerSlot.intent);   // no-op without ?net=

      // MODE-STICK-FACE (2026-09-07): the stick is CAMERA-relative. The over-shoulder camera follows the FACING, so a
      // world-axis stick turned the fighter and the camera together until "right" meant "forward" (measured: stick-right
      // ran screen-LEFT once the camera had swung). Up = the camera's flat forward, right = screen right; no axis flipped.
      // The basis LATCHES while the stick is held (the over-shoulder camera swings behind every turn — a live basis
      // spun the fighter on the spot on a held stick-right: 0.26 m/s net, measured); a push runs straight.
      const vel = ctx.camDirector.stickWorldLatched(stickX, stickY, 0.15, Math.hypot(lookX, lookY) > 0.15).scaleInPlace(MOVE_SPEED * perks.speedMult * prqSpeed * (carry ? 0.7 : 1));
      // THE-HUNDRED: a held stick cuts a swing's recovery (past its cancel point + a hair, so the strike still reads) —
      // no more standing in the last third of a jab while the horde walks round you
      if (striking && strikeMove && !carry?.swinging && !queue.pending && vel.lengthSquared() > 0.05 && swingCancelable()
        && gameSec - strikeStartedAt >= cancelSec(strikeMove) + MOVE_CANCEL_EXTRA_SEC) { dyn.cancels++; endSwing(); }
      // the posture tracker: resolved in the fighter's own frame, so circling a body reads as a bank and backing off
      // a swing reads as sitting back
      // the bars ride their bodies: built on first damage, moved every frame after
      for (const e of enemies) if (e.bar) updateBar(ctx, e);
      if (domBars) {   // lane/combat-hud (combat.bars2): the small bars over hurt bodies, the shared look
        domBarList.length = 0;
        for (const e of enemies) { if (e.carried || e.hp <= 0) continue; const p = e.mob.char.root.position; domBarList.push({ id: e.mob.char.root.uniqueId.toString(), x: p.x, y: p.y + BAR_Y, z: p.z, hp: e.hp, hpMax: e.maxHp, sinceHitSec: gameSec - e.hitAt, locked: false }); }
        domBars.sync(domBarList);
      }
      tickThreatCues(ctx);
      meAir.update(dtHero);
      player.root.position.y = meAir.height;
      tickMatrix(ctx, dtHero);   // MATRIX: the wall run and the kick own the root while they last
      arenaHandle?.tick(dtReal);
      if (arena.hazards.length) tickHazards(ctx, dt, dtHero);
      if (process.env.NODE_ENV === 'development' && dtReal > 0) {   // MATRIX telemetry: the room's and the hero's real-time speeds
        let sum = 0, n = 0;
        for (const e of enemies) { const r = e.mob.char.root.position; const l = enemyLastPos.get(e); if (l) { sum += Math.hypot(r.x - l.x, r.z - l.z) / dtReal; n++; enemyLastPos.set(e, l.copyFrom(r)); } else enemyLastPos.set(e, r.clone()); }
        roomMps = n ? sum / n : 0;
        heroMps = Math.hypot(player.root.position.x - heroLastPos.x, player.root.position.z - heroLastPos.z) / dtReal; heroLastPos.copyFrom(player.root.position);
      }   // the arc is EvadeMoves'; nothing here integrates gravity
      meMotion.update(vel.x, vel.z, player.root.rotation.y, dt);
      myMps = Math.hypot(vel.x, vel.z);
      heroVel.copyFrom(vel);
      let mySpeed01 = Math.min(1, vel.length() / (MOVE_SPEED * perks.speedMult * prqSpeed));
      if (wallRun) mySpeed01 = 1;   // MATRIX: three strides on the wall   // the INTENT, striking or not: a strike that runs out under a held stick settles straight into the guard step
      if (striking || blocking || dodging || myDown.downed || wallRun) heroFeetS.setAll(0); else stepFeet(heroFeetS, vel, dtHero);
      if (!striking && !blocking && !dodging && !myDown.downed && (vel.lengthSquared() > 0.05 || heroFeetS.lengthSquared() > 0.05)) {   // the shop never freezes the feet: the ring is empty, the drops are yours to walk over
        const before = player.root.position.clone();
        player.root.position.addInPlaceFromFloats(heroFeetS.x * dtHero, 0, heroFeetS.z * dtHero);
        // Inset from the mat so the camera always has somewhere to stand behind
        // the player — see THE PLAY AREA note at the top.
        clampDisc(player.root.position);
        // G1/G3: the body TURNS onto its travel. This was `rotation.y = atan2(vel)` — a stick reversal moved the whole
        // body (and the over-shoulder camera behind it) in ONE frame; measured 172° between two rendered frames.
        if (vel.lengthSquared() > 0.05) player.root.rotation.y = slewYaw(player.root.rotation.y, Math.atan2(vel.x, vel.z), TRAVEL_TURN_RATE, dt);
        if (vel.lengthSquared() > 0.05) faceTarget = null;                       // the stick owns the facing again the moment the feet are free
        if (dt > 0 && heroFeetS.lengthSquared() > 0.09 && Vector3.Distance(before, player.root.position) / dt < 0.3) mySpeed01 = 0;   // pinned on the ring's edge: no stepping on the spot
      }
      // G1: a committed strike TURNS onto its target across the startup (it used to arrive in one frame)
      if (faceTarget !== null) {
        player.root.rotation.y = slewYaw(player.root.rotation.y, faceTarget, faceRate, dtReal);
        if (Math.abs(wrapYaw(faceTarget - player.root.rotation.y)) < 1e-3) {
          faceTarget = null;
          if (turnClock) { dyn.lastRedirect = `${turnClock.deg}deg in ${Math.round(now() - turnClock.at)}ms`; turnClock = null; }
        }
      if (spinMove) {
        const k = Math.min(1, (gameSec - spinMove.at) / (spinMove.sec + (strikeSyncOn() ? spinMove.hit : 0)));
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        spinApplied = strikeSyncOn() ? aimTurn(spinMove.bear * (meTree?.mirrored ? 1 : -1), spinMove.deg, gameSec - spinMove.at, spinMove.hit, spinMove.sec) : spinMove.deg * e;   // lane/fight-moves: through the angle that points the leg at the foe on the hit
        player.root.rotation.y += spinApplied;
        if (k >= 1) { player.root.rotation.y -= spinApplied; spinApplied = 0; spinMove = null; }
      }
      }

      holdCarried(ctx);

      // partner movement/attacks
      const pIntent = partnerSlot.intent;
      const pVel = pVelS.copyFromFloats(pIntent.moveX * 2.6, 0, -pIntent.moveY * 2.6);   // IMPROVE (2026-10-06): a scratch, not a new Vector3 a frame
      if (partnerDown.downed) pVel.setAll(0);   // #15: on the floor (a remote partner's stick included)
      partner.root.position.x += pVel.x * dt; partner.root.position.z += pVel.z * dt;
      // IMPROVE (2026-10-06, #14): the ally is held by the arena's own shape like everyone else (it was a ±8 square — past
      // the old 7.5 disc, and through the Foundry's walls and pillars)
      clampDisc(partner.root.position);
      if (pVel.lengthSquared() > 0.05) { partner.root.rotation.y = slewYaw(partner.root.rotation.y, Math.atan2(pVel.x, pVel.z), TRAVEL_TURN_RATE, dt); pFace = null; }   // the ally turns too
      else if (pFace !== null) partner.root.rotation.y = slewYaw(partner.root.rotation.y, pFace, pFaceRate, dt);   // #13: onto its swing's target
      if (pIntent.action && !shopOpen && !partnerDown.downed && !pStrike) {
        // #13: one jab per swing — aimed on the press, turned onto inside the startup (the hero's G1 rule), connecting on the beat
        const t = nearestTo('ally');
        pStrike = { weight: 'light', clip: SPORT_CLIP.karateJab, until: now() + STRIKE_MAX_SEC * 1000 };   // the tree plays it
        pHitAt = gameSec + PARTNER_STRIKE.hitAtSec; pHitPending = true;
        if (t) {
          const tp = t.mob.char.root.position;
          pFace = Math.atan2(tp.x - partner.root.position.x, tp.z - partner.root.position.z);
          pFaceRate = Math.max(STRIKE_TURN_RATE, Math.abs(wrapYaw(pFace - partner.root.rotation.y)) / (PARTNER_STRIKE.hitAtSec * 0.7));
        }
      }
      if (pHitPending && gameSec >= pHitAt) { pHitPending = false; resolvePartnerHit(ctx); }

      // the horde: the steering closes; a contact is a SQUARE-UP, the hit comes off the wind-up (tickAgents)
      const contacts = pool.update(dt, player.root.position, vel, ENEMY_ATTACK.engageRange);
      for (const mob of contacts) {
        const idx = enemies.findIndex((e) => e.mob === mob);
        if (idx >= 0 && enemies[idx].brain.phase === 'pursue' && enemies[idx].orbitUntil === 0 && !enemies[idx].carried && enemies[idx].stunUntil === 0) agentContact(ctx, enemies[idx], idx);
      }
      tickAgents(ctx, dt);
      tickPickups(ctx, dt);

      // camera: locked behind the player's FACING (not the nearest enemy) —
      // pass a full-magnitude facing-direction vector as "velocity" so the
      // existing velocity-derived back-vector branch does the work (see
      // CameraDirector v2.4 header). Must stay near unit length: the branch
      // gates on lengthSquared() > 0.01, and the same vector also drives the
      // look-ahead target, which is exactly the desired effect here — the
      // camera looks slightly down the direction you're facing.
      crowd?.update(dt);
      if (cin?.active) finT += dtReal;   // WAVE 3: the finisher runs on the real clock (the slow-mo it calls for does not stretch the camera)
      fx?.tick(dt); fx?.aura('me', player.root, auraLevel(chi, 100, 0.6), '#ffd36b');   // VISUAL PASS: the hit FX; the chi aura swells toward the burst (a column when it is ready)
      // CAM-FIXES: ONE continuous shot, no preset flip. Every live foe (not the one in your hands) shapes how far the camera stands;
      // the facing and the aim it follows are smoothed (HundredCamera), so a KO or a turn on a dime can no longer move the frame in one step.
      camFoes.length = 0;
      for (const e of enemies) if (e.hp > 0 && !e.carried) camFoes.push(e.mob.char.root.position);
      const eng = ctx.scene.getEngine();
      if (camBaseFov < 0) camBaseFov = ctx.scene.activeCamera ? ctx.scene.activeCamera.fov : 0.8;   // the lens the harness authored, read once
      const shot = hundredCam.update(dtReal, player.root.position, { x: Math.sin(player.root.rotation.y), z: Math.cos(player.root.rotation.y) }, camFoes, eng.getRenderWidth() / Math.max(1, eng.getRenderHeight()), camBaseFov);
      if (Math.abs(shot.fov - (ctx.scene.activeCamera?.fov ?? shot.fov)) > 0.002) ctx.camDirector.setBaseFov(shot.fov);   // a rotate / resize: one cut of the lens
      ctx.camDirector.tuneFollow({ distance: shot.distance, height: shot.height, lag: shot.lag, pitchCapDeg: shot.pitchCapDeg, pitchFloorDeg: shot.pitchFloorDeg });
      camFacing.set(shot.facing.x, 0, shot.facing.z);   // unit, as the director's facing-follow contract needs
      camFocus.set(shot.focus.x, 0, shot.focus.z);
      ctx.camDirector.look(lookX, lookY, dtReal);
      const cam = ctx.scene.activeCamera as TargetCamera | null;
      if (cam) camBefore.copyFrom(cam.position);
      ctx.camDirector.update(player.root.position, camFacing, camFocus);
      // no hard snaps except the declared cuts (load, a respawn, FrameGuard's recenter — all of which move the camera BETWEEN these two reads):
      // whatever the director's occlusion probe did at a wall, the camera moves at most MAX_CAM_STEP a frame
      if (cam && limitCameraStep(camBefore, cam.position, dtReal)) cam.setTarget(cam.getTarget());
      animate(mySpeed01, Math.min(1, pVel.length() / 2.6));
      publishTelemetry(ctx);
    },

    dispose() {
      net?.dispose(); net = null;
      if (sceneRef) { sceneRef.animationTimeScale = 1; sceneRef = null; }
      for (const p of pickups) p.mesh.dispose();
      for (const r of shockRings) r.mesh.dispose();
      pickups = []; tweens = []; shockRings = []; carry = null; queue.clear();
      mePosture?.dispose(); mePosture = null; partnerPosture?.dispose(); partnerPosture = null;
      youRing?.material?.dispose(); youRing?.dispose(); youRing = null; ring?.dispose(); ring = null;
      // IMPROVE (2026-10-06): the bars went with nothing, and clearing `tweens` above dropped the KO sinks, so a body still
      // sinking was never disposed. The shelves and the run's shared materials go here too.
      for (const e of enemies) { e.cue?.dispose(); e.arrow?.dispose(); e.bar?.dispose(); e.cue = e.arrow = e.bar = null; }
      for (const c of sinking) c.dispose(); sinking.clear();
      for (const c of parkedRigs) c.dispose(); parkedRigs.length = 0;
      bodies?.dispose(); bodies = null;   // lane/fight-b
      runEpoch++; spawning = 0; queuedSpawns = 0; unlaunched = 0;   // a GLB still loading for this run disposes itself when it lands
      for (const m of [...pickupShelf.shard, ...pickupShelf.chi, ...pickupShelf.health, ...shockShelf]) m.dispose();
      pickupShelf.shard = []; pickupShelf.chi = []; pickupShelf.health = []; shockShelf.length = 0;
      for (const m of sharedMats.values()) m.dispose(); sharedMats.clear();
      for (const m of kitMats.values()) m.dispose(); kitMats.clear();
      sups?.dispose(); sups = null; domBars?.dispose(); domBars = null;   // lane/combat-hud
      perfDrop?.(); perfDrop = null;   // lane/fight-perf
      setBatchDrop?.(); setBatchDrop = null;   // lane/fight-perf: the set batcher
      cin?.dispose(); cin = null;   // WAVE 3
      crowd?.dispose(); crowd = null; arenaHandle?.dispose(); arenaHandle = null; fx?.dispose(); fx = null; pres?.dispose(); pres = null; karateVenue?.dispose(); karateVenue = null; player?.dispose(); partner?.dispose(); pool?.dispose(); playerSlot?.dispose(); partnerSlot?.dispose(); SoundKit.stopAmbient();
    },
  };
})();

// HUD fields: hp (KARATE-NEO-COOP: the toughness pool, 0–100 of the max — the bezel draws the bar when a mode publishes
// one), chi, wave, enemies, kos, hits, coins (= the run's shards), perks (PerkShop.hudLine: '▶' the cursor, '✓' owned),
// revive (a string: the partner's channel on you, or yours on the partner), banner, hint. IMPROVE (2026-10-06): partnerHp
// (0–100, the ally's pool — it can go down now, #15) and timeLeft (seconds to the 180 s cap, #17).
