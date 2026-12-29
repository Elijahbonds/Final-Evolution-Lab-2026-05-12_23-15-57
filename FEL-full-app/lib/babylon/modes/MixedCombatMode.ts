// MixedCombatMode — NEW mode (`modeId: 'mixedcombat'`, route
// `/play/mixedcombat`) — the weapon-fighter duel (M53, Phase 3). Design
// reference is the spacing game of classic 3D weapon fighters (mechanics
// only — entirely original content): 8-way movement around a locked-on
// opponent, reach-vs-speed matchups, and RING-OUTS.
//
//   THE RING — a raised octagonal platform. Step (or get knocked) past the
//     edge and you FALL: instant round loss, no matter how much HP you had.
//     Every knockback attack is therefore also a positional weapon, and
//     fighting with your back to the edge is a real mistake.
//   LOADOUTS — before each round, d-pad picks your style:
//       FISTS — short reach, fast startup (the karate attack set)
//       STAFF — long reach, slow startup, bigger knockback (a procedural
//               bo-staff mesh in the fighter's hand — no new assets)
//     The rival always takes the OPPOSITE loadout, so every round is a
//     genuine reach-vs-speed matchup, not a mirror match.
//   Everything FightCore gives Karate VS is in force here too: hit-stun
//   combos, guard gauge with breaks, the 160ms parry, full-chi special
//   (whose huge knockback is THE ring-out tool).
// Best of 3. Reliability standard since M42: installSafePlay, watchdogs,
// groundLock (released on a ring-out fall), fight-cam framing.

import { EvadeMoves, ROLL_SEC } from '../core/EvadeMoves';
import { FOCUS, FocusMeter, WALL_RUN, wallRunAvailableOn, startWallRunOn, wallRunOnAt, wallRunOnSide, startWallKick, wallKickAt, kickHits, type WallRunOn, type WallKickState } from '../core/MatrixFocus';   // MATRIX FOCUS (2026-09-18): bullet time held on the right trigger
import { readCombatArena, arenasFor, arenaClamp, knockTo, offEdge, insideBy, hazardAt, describeArena, crowdRing, CROWD_GAP, CROWD_PHASE, ROPES, type CombatArena, type ArenaWall } from '../combat/arenas';   // COMBAT ARENAS (2026-09-18)
import { buildArena, type ArenaHandle } from '../combat/arenaBuild';
import { mountCombatFx, hitKindOf, auraLevel, type CombatFx } from '../combat/combatFx';   // VISUAL PASS (2026-10-13): the hit language, the chi aura, the ring-out plume
import { mountPresentation, type Presentation } from '../combat/presentation';
import { KoReplayCue, playKoReplay } from '../combat/koReplay';   // WAVE 3 (lane/w3-present): KO / ring-out replays — never the match-deciding one
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import { mountWeaponTrail, type WeaponTrail } from '../combat/weaponTrail';   // the streak a staff leaves, in each fighter's colour   // the DRAGON's grade swing, speed lines, the impact frame
import { mountVenue } from '../core/NexusVenue';
import { dodgeReward, dashSecToImpact, tickCounter, counterMult } from '../core/DodgeRead';
import { MeshBuilder, StandardMaterial, Color3, Vector3 } from '@babylonjs/core';
import type { AbstractMesh } from '@babylonjs/core';
import { CharacterLibrary, type SpawnedCharacter } from '../core/CharacterLibrary';
import { neverBindPose } from '../anim/importSanitizer';
import { installSafePlay } from '../anim/clipRegistry';
import { CombatAnimTree, type CombatAnimInput, type CombatAnimState, type StrikeWeight } from '../anim/combatTree';
// BIOMECH-WAVE2 (2026-09-09) — the game-wide bar on the weapon duel (SPEC-FEL-BIOMECH-GAMEWIDE G1–G6). Same four
// findings as Karate VS, plus the one this mode owns: a RING-OUT victim was still being re-aimed at his opponent every
// frame on the way down the pit (`faceEachOther` ran from the falling branch's `animate` path), so the body that had
// just been knocked off the platform spun to keep facing the winner while it fell.
import { mountPostureLayer, type PostureLayer } from '../anim/PostureLayer';
import { combatPose, COMBAT_INPUT_IDLE, COMBAT_TURN_RATE, combatApproach, type CombatPostureInput } from '../core/CombatPosture';
import { BodyMotion, dynamicPose, COMBAT_DYNAMIC } from '../core/DynamicPosture';   // footwork answers its MOTION
import { lockOnYaw, slewYaw, strafeAxis, wrapYaw } from '../core/Biomech';
import {
  FighterState, RivalFightBrain, resolveStrike, applyHit,
  KARATE_ATTACKS, STAFF_ATTACKS, SPECIAL_ATTACK, CHI_MAX, GUARD_MAX, PARRY_STAGGER_SEC,
  STEP_CHI_GAIN, STEP_EVADE_M, PARRY_WINDOW_MS, type AttackDef,
  guardPressMs, rivalDifficulty, rivalPower, applyRivalPower, poweredAttack, RIVAL_POWER_BASE, type RivalPower,
} from '../core/FightCore';
import { KnockSlides, makeChestOf } from '../core/FightKit';   // IMPROVE (2026-10-06): the shared knock slide + scratch chest points
import { runTier } from '../core/Difficulty';   // IMPROVE (2026-10-06): the OPPONENT pick — PRO on a staked / head-to-head run (QA #259)
import { GameTimers, BannerSlot } from '../core/ModeClock';   // IMPROVE (2026-10-06): hit beats, the round-over beat and banners on the game clock
import { rivalTierCap, dragonLicensed, fallStep, neutralRollDir, onlookerSpots, RIVAL_POWER_BY_LOADOUT } from './mixedRules';   // IMPROVE (2026-10-06)
import { mixedScore } from '../core/MixedScore';   // IMPROVE (2026-10-06): the result, with its ring-out bonus
import type { VenueHandle } from '../core/NexusVenue';
import { threatLandsIn } from '../core/RivalCombatBrain';
import { StringBook, attackFromMove, STRIKE_TIMING, DASH_ATTACK_SEC, type StickDir, type StrikeBtn } from '../core/HordeDynamics';   // STORM COMBOS (2026-09-17): the book of strings
import { XButtonReader, DASH, LAUNCH_AIR_SEC, launchHeight, stormDashReady } from '../core/StormCombat';   // STORM: X = dash / double = chakra dash / hold = guard; launchers put him in the air
import { mountPlayerRing, type PlayerRingHandle } from '../visual/PlayerRing';   // PLAYER RING (owner): who you are, and the gauge at your feet
import { readPlayerIcon } from '../visual/playerIcon';
import { SoundKit } from '../audio/SoundKit';
import {
  BASELINE_RATINGS, ratingsFrom, ratingsForBand, routeFor, routeHitStopMs, routeShake, damageScale, cancelWindowSec,
  type FightRatings, type RouteStrike,
} from '../core/FighterStyle';   // the same routes and the same PRQ gate as Karate VS — one vocabulary
import { EffectsKit } from '../visual/EffectsKit';
import { Onlookers } from '../visual/Onlookers';
import { assertSpawned } from '../core/FrameGuard';
import type { ModeContext, ModeDefinition, HudValue } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import { KARATE_CONFIG as CFG } from './modeConfigs';
import { readWeapon } from '../combat/arsenal';
import { readBlend, blendTraits } from '../combat/schools';
import { styleAttacks } from '../combat/loadout';
import { MIN_STARTUP_SEC } from '../core/StrikeSystem';
// MOVEMENT PLAY P7 (2026-09-25): the body's own strikes, guard, slips and steps (lib/babylon/combat/bodyFight)
import { MOVES, type HordeMove } from '../core/HordeDynamics';
import { evadeWay, modeDodgesOn, modeStrikesOn, OUT_OF_ROLL_SEC, outOfRoll, reachDist } from '../combat/modeForms';   // lane/fight-moves
import {
  BodyFightDriver, DefenseLedger, DeferredHits, BodyDriveTracker, PadBlock, bodyDefenseAt, hitDelayMs, contactMsOf, bodyCancelAt, bodyLunge, stepSpace,
  BODY_PARRY_WINDOW_MS, FIGHT_CLAIMS, FIGHT_CARD_LINES, type BodyFightIntent,
} from '../combat/bodyFight';
import { BODY_FIGHT } from '../combat/bodyFightFlags';
import { readBodyKicks } from '@/lib/move/bodyPlayChoice';
import type { BodyEvent } from '@/lib/pose/BodyReader';
import type { BodyView } from '../core/ModeHarness';
import { boneNode } from '../anim/boneLookup';
import { rampFighterVel } from '../core/fighterRamp';
import { stepFeet, weighStep } from '../core/fightFootwork';
import { applyInertialBlend } from '../anim/inertialize';   // GAMEPLAY-CLEAN P2 #2
import { fightTally, resetFightTally, countBlow, fightTallyStats } from '../combat/fightTally';   // lane/fight-perf: the Performance Grade's counts
import { markFightersMovers, mountFightSetBatcher } from '../combat/fightSetBatch';
import { fightPhonePlain } from '../combat/fightPhone';   // lane/fight-perf   // lane/fight-perf: the set's twin pieces on a phone
import { perfLiveSnapshot, perfLiveSource } from '@/lib/performance-grade/live';   // lane/fight-perf: the Performance Grade's live tally (the HUD chip, the end card)
import { combatUltimatesOn, supersOf, superAttack, meterAfter, type SuperDef } from '../combat/supers';   // lane/combat-hud: the three-tier supers (combat.ultimates)
import { mountSuperDirector, type SuperDirector } from '../combat/superDirector';

type Phase = 'loadout' | 'fighting' | 'roundOver' | 'matchOver';
type Loadout = 'fists' | 'staff';
const ROUNDS_TO_WIN = 2;
/** What the rival fights at in a level match. Nerve moves it from here as the rounds go. */
const BASE_RIVAL_DIFFICULTY = 0.68;
const MOVE_SPEED = 3.3;
const SLOWMO_SEC = 0.5;
const SLOWMO_SCALE = 0.3;
// ANIM-READABILITY (combat, 2026-09-07): the CombatAnimTree is the ONE owner of each fighter's clips — the mode latches
// beats with a wall-clock window and feeds the tree once per frame; it never plays a clip itself. Same three-owner
// jumble as Karate VS before (per-frame stance play + the swing's onEnd chain + the hit branches): one-frame stance
// flashes with 0.5 m hand pops after every rival strike, guard steps on the spot, an invisible block. See combatTree.ts.
const IDLE_CLIP = 'karate_idle_stance';
const REACT_SEC = 0.32, LAUNCH_SEC = 1.0, PARRY_SEC = 0.3, IMPACT_SEC = 0.24, CELEBRATE_SEC = 1.2, GET_UP_SEC = 0.45, STRIKE_MAX_SEC = 1.5;
const REACT_STATES: CombatAnimState[] = ['react_light', 'react_medium', 'react_heavy', 'react_launch'];
interface FighterAnim {
  tree: CombatAnimTree;
  strike: { weight: StrikeWeight; clip: string; until: number; speed?: number; hitSec?: number; distM?: number; cancelFrom?: number } | null;
  hitBy: StrikeWeight | null; hitUntil: number;
  parryUntil: number; impactUntil: number; downUntil: number; celebrateUntil: number;
  out: boolean; falling: boolean;
}
const newFighterAnim = (tree: CombatAnimTree): FighterAnim => ({ tree, strike: null, hitBy: null, hitUntil: 0, parryUntil: 0, impactUntil: 0, downUntil: 0, celebrateUntil: 0, out: false, falling: false });
const WEIGHT_OF: Record<'jab' | 'kick' | 'heavy', StrikeWeight> = { jab: 'light', kick: 'medium', heavy: 'heavy' };
const LOADOUT_LABEL: Record<Loadout, string> = { fists: 'FISTS — fast & close', staff: 'STAFF — long & heavy' };

const BUDGET_SEC: Record<Phase, number> = { loadout: 12, fighting: 120, roundOver: 5, matchOver: 999 };
/** IMPROVE (2026-10-06): the pause after a round's verdict, on the game clock (it was a 2400 ms setTimeout that a pause did
 *  not hold and a dispose did not cancel — it called enterLoadout on disposed rigs). */
const ROUND_OVER_SEC = 2.4;
/** The fight-phase controls line: ONE static string. IMPROVE (2026-10-06): it names the DRAGON now (mixedRules). */
const MIXED_HINT = 'Knock them past the glowing edge for a RING OUT · side-step verticals (A/Y), punish steppers with the sweep (B) · tap GUARD at the last instant to parry · full POWER + Y = the DRAGON';
const LOADOUT_HINT = 'D-PAD or STICK up/down — pick FISTS or STAFF (rival takes the other) · any attack button to lock in';
/** IMPROVE (2026-10-06): one shared zero for the velocity defaults (it was a new Vector3 per call). Never written. */
const ZERO: Readonly<Vector3> = Vector3.Zero();
/** MOVEMENT PLAY P7: a body strike handed to swing(): its move, its onset on the page clock, what the body threw. */
interface BodyStrikeArg { move: HordeMove; onsetPage: number; body: string }

export const MixedCombatMode: ModeDefinition = (() => {
  let player: SpawnedCharacter, rival: SpawnedCharacter;
  let meState: FighterState, foeState: FighterState;
  let brain: RivalFightBrain;
  /** COMBAT DIFFICULTY (2026-10-06): the rival's power for this round (rivalPower; set in startRound). */
  let foePower: RivalPower = rivalPower(1, null);
  let phase: Phase = 'loadout';
  let phaseSec = 0;
  let round = 1, myWins = 0, foeWins = 0;
  let ringOutWins = 0;   // IMPROVE (2026-10-06): rounds I won by a ring-out (the result pays them, core/MixedScore)
  // lane/fight-perf: the grade's counts (combat/fightTally.ts) and the live tally's drop; the fight reads none of it
  const perfT = fightTally(0); let perfDrop: (() => void) | null = null;
  let setBatchDrop: (() => void) | null = null;   // lane/fight-perf: the set's twin pieces batched on a phone (perf.fightPhoneSet)
  /** PRQ gates the vocabulary (FighterStyle), shared with Karate VS so a route means the same thing in both. */
  let myRatings: FightRatings = { ...BASELINE_RATINGS };
  const foeRatings: FightRatings = { ...BASELINE_RATINGS };
  let myLanded: RouteStrike[] = [], foeLanded: RouteStrike[] = [];
  // Set from the start-up screen's pick in load(), NEVER here. This factory body runs when the mode registry
  // is BUILT, which on Next happens during SSR where there is no window and no URL — read here, every pick
  // resolved to the default and (measured, live) `?weapon=staff` gave the STAFF TO THE OPPONENT, because the
  // foe's loadout is derived as the opposite of the player's. Same class as the mood getter on the racing
  // modes: anything a player chose has to be read after the page exists.
  let myLoadout: Loadout = 'fists';
  /** The player's strikes with their chosen school applied. The rival fights the unstyled tables. */
  let myStyled: Record<'jab' | 'kick' | 'heavy', AttackDef> | null = null;
  let striking = false, foeStriking = false;
  let slowmoSec = 0, falling = false;
  // MATRIX FOCUS (owner 2026-09-18): held on the right trigger — the rival runs at FOCUS.worldScale (his animator, his brain,
  // his swing's hit beat via foeTimers) while I keep FOCUS.heroScale; a read refills it, my hits inside it land harder.
  const focus = new FocusMeter();
  let focusHeld = false, focusHud = -1, focusHudOn = false;
  const foeTimers = new GameTimers();   // IMPROVE (2026-10-06): the shared helper; cleared at round start and dispose
  // IMPROVE (2026-10-06): NOTHING WAITS ON THE WALL CLOCK. My hit beat was a setTimeout (it ignored pause, hit-stop and the
  // slow-mo while the rival's waited on foeTimers), the round-over beat was a setTimeout that outlived dispose, and every
  // banner started its own setTimeout that cleared whatever banner was up by then. My beats run on my clock, the round
  // beat and the banners on the mode's clock (`clock`, the dt update() is handed, every phase).
  const meTimers = new GameTimers();
  const bannerSlot = new BannerSlot();
  let clock = 0;
  function banner(ctx: ModeContext, text: string, sec: number): void { ctx.setHud({ banner: bannerSlot.show(text, sec, clock) }); }
  /** IMPROVE (2026-10-06): what the per-frame HUD trickle last pushed — guard, the edge call, DRAGON READY — so an
   *  unchanged value is not pushed every frame (#18). */
  let guardHud = -1, foeGuardHud = -1, edgeHud: string | null = null, dragonHud = false;
  /** IMPROVE (2026-10-06): each rig's clock = Matrix Focus's scale × the parry slow-mo's (#10). The slow-mo scaled only
   *  the mode's dt, so the fighters crept while their clips ran at full speed. Called when either changes. */
  let slowmoOn = false;
  function applyTimeScales(): void {
    slowmoOn = slowmoSec > 0;
    const k = slowmoOn ? SLOWMO_SCALE : 1;
    rival?.animator.setTimeScale(focus.worldScale * k); player?.animator.setTimeScale(focus.heroScale * k);
  }
  // THE ARENA (2026-09-18): picked on the splash (combat/arenas.ts), re-read at load. The Pit is the octagon with the drop
  // this mode was built around; the others have walls to run inside Focus, ropes that throw a shoved body back, or fire.
  let arena: CombatArena = arenasFor('mixedcombat')[0];
  let arenaHandle: ArenaHandle | null = null;
  let myTrail: WeaponTrail | null = null, foeTrail: WeaponTrail | null = null;
  let sups: SuperDirector | null = null;   // lane/combat-hud: null with combat.ultimates at 0 (the DRAGON is the only super, as before)
  let fx: CombatFx | null = null, pres: Presentation | null = null;   // VISUAL PASS: pooled hit sparks / rings / auras; the whole-screen beats
  const koCue = new KoReplayCue();   // WAVE 3: a round's KO or ring-out plays back once, a beat after the fall
  let burnedKo = false;   // WAVE 3: the round ended in a fire pit, not a blow (no replay)
  let wallRun: WallRunOn<ArenaWall> | null = null, wallKick: WallKickState | null = null, wallKickY0 = 0, hazardTickAt = 0;
  const matrixStats = { wallRuns: 0, wallKicks: 0, kickHits: 0 };
  function tryWallRun(ctx: ModeContext): boolean {
    const pos = player.root.position, v = lastMyVel ?? ZERO;
    const hd = v.length() >= 0.3 ? { x: v.x, z: v.z } : { x: -Math.sin(player.root.rotation.y), z: -Math.cos(player.root.rotation.y) };   // stopped on the wall with the rival in front: the wall is BEHIND (lock-on faces the rival)
    const hit = wallRunAvailableOn({ x: pos.x, z: pos.z }, hd, arena.walls);
    if (!hit) { if (process.env.NODE_ENV === 'development') console.info(`[MATRIX] wall run refused at (${pos.x.toFixed(2)}, ${pos.z.toFixed(2)}) heading (${hd.x.toFixed(2)}, ${hd.z.toFixed(2)}) vel ${v.length().toFixed(2)}`); return false; }
    wallRun = startWallRunOn(hit, hd); matrixStats.wallRuns++;
    endStrike(true); meState.releaseBlock();
    SoundKit.play('whoosh', { pitch: 1.1, volume: 0.45 });
    banner(ctx, 'WALL RUN', 0.5);
    ctx.momentum.report({ kind: 'near_miss', weight: 10 });
    console.info(`[MATRIX] mixed wall run on the ${wallRun.wall.label} dir ${wallRun.dir}`);
    return true;
  }
  function wallKickOff(ctx: ModeContext): void {
    if (!wallRun) return;
    const pos = player.root.position;
    wallKick = startWallKick({ x: pos.x, z: pos.z }, { x: rival.root.position.x, z: rival.root.position.z });
    wallKickY0 = pos.y; wallRun = null; player.root.rotation.z = 0;
    player.root.rotation.y = Math.atan2(wallKick.dx, wallKick.dz);
    matrixStats.wallKicks++;
    meAnim.strike = { weight: 'heavy', clip: myAttacks().kick.clip, until: now() + 900 }; striking = true;
    SoundKit.play('whoosh', { pitch: 0.8, volume: 0.6 });
    banner(ctx, 'WALL KICK', 0.6);
    console.info('[MATRIX] mixed wall kick');
  }
  /** The wall run and the kick own the body while they last. Returns true when they do. */
  function tickMatrix(ctx: ModeContext, dt: number): boolean {
    if (wallRun) {
      wallRun.t += dt;
      const p = wallRunOnAt(wallRun, wallRun.t);
      player.root.position.set(p.x, p.y, p.z); player.root.rotation.y = p.yaw; player.root.rotation.z = wallRunOnSide(wallRun) * 0.42;
      if (p.done) wallKickOff(ctx);
      return true;
    }
    if (wallKick) {
      const prev = { x: player.root.position.x, z: player.root.position.z };
      wallKick.t += dt;
      const p = wallKickAt(wallKick, wallKick.t, wallKickY0);
      player.root.position.set(p.x, p.y, p.z);
      const rp = rival.root.position;
      if (kickHits(prev, { x: p.x, z: p.z }, [{ x: rp.x, z: rp.z }], WALL_RUN.kickHitM, wallKick.hit).length) {
        wallKick.hit.add(0); matrixStats.kickHits++;
        foeState.hp = Math.max(0, foeState.hp - WALL_RUN.kickDamage); focus.gain(FOCUS.hitGain);
        ctx.juice.hitStop(70); ctx.feel?.impact?.(0.6); ctx.juice.shake(0.08, 120);
        fx?.hit(rp.add(new Vector3(0, 1.1, 0)), player.root.position, 'heavy');
        beatDown(false, WALL_RUN.kickStunSec + GET_UP_SEC);
        ctx.setHud({ foeHp: foeState.hp }); banner(ctx, 'WALL KICK!', 0.7);
        console.info('[MATRIX] mixed wall kick hit');
        knockback(ctx, rival, player.root.position, 2.4, () => { if (offRing(rival.root.position)) { ringOut(ctx, false); return; } if (foeState.hp <= 0) endRound(ctx, true); });
      }
      if (p.done) { wallKick = null; player.root.position.y = 0; arenaClamp(player.root.position, arena); if (offRing(player.root.position)) ringOut(ctx, true); }
      return true;
    }
    return false;
  }
  /** ARENA HAZARDS: whoever stands in a fire pit burns. Ticked at 5 Hz on the room clock. */
  function tickHazards(ctx: ModeContext, dtRoom: number): void {
    hazardTickAt += dtRoom; if (hazardTickAt < 0.2) return;
    const step = hazardTickAt; hazardTickAt = 0;
    for (const mine of [true, false]) {
      const c = mine ? player : rival, st = mine ? meState : foeState;
      if (mine && (wallRun || wallKick)) continue;
      const h = hazardAt(c.root.position, arena); if (!h) continue;
      st.hp = Math.max(0, st.hp - h.dps * step);
      EffectsKit.burst(ctx.scene, c.root.position.add(new Vector3(0, 0.6, 0)), 'sparks');
      ctx.setHud(mine ? { hp: st.hp } : { foeHp: st.hp });
      console.info(`[ARENA] ${mine ? 'you' : 'rival'} in the ${h.label}`);
      if (st.hp <= 0) { ctx.setHud({ banner: mine ? 'BURNED!' : 'RIVAL BURNED!' }); burnedKo = true; endRound(ctx, !mine); }
    }
  }
  function onFocusStart(ctx: ModeContext): void {
    ctx.juice.tint('rgba(16, 70, 34, 0.75)'); ctx.camDirector.pulse(0.45, 0.35);
    SoundKit.play('powerUp', { pitch: 0.55, volume: 0.5 });
    banner(ctx, 'FOCUS', 0.5);
    console.info(`[MATRIX] mixed focus on at ${Math.round(focus.value)}`);
  }
  function onFocusEnd(ctx: ModeContext, dry: boolean): void {
    ctx.juice.tint(null); SoundKit.play('whoosh', { pitch: 0.6, volume: 0.4 });
    if (dry) banner(ctx, 'FOCUS DRAINED', 0.6);
    console.info(`[MATRIX] mixed focus off (${dry ? 'dry' : 'released'}) after ${focus.heldSec.toFixed(2)} s`);
  }
  let meAnim: FighterAnim, foeAnim: FighterAnim;
  // BIOMECH-WAVE2 G5: the Posture Poses layer on both fighters (see the header). The staff loadout makes it matter more
  // here than in Karate VS — a bo is held in front of the CHEST, and the chest was wherever the last clip left it.
  let mePosture: { layer: PostureLayer; dispose(): void } | null = null, foePosture: { layer: PostureLayer; dispose(): void } | null = null;
  const meBio: CombatPostureInput = { ...COMBAT_INPUT_IDLE }, foeBio: CombatPostureInput = { ...COMBAT_INPUT_IDLE };
  const chestOf = makeChestOf();   // IMPROVE (2026-10-06): one scratch point per target, no per-frame Vector3s
  // DYNAMIC POSTURE for the footwork — the same layer and the same allowlist as Karate VS, so a circling body leans
  // the same way in both. The ring-out matters here: a fighter backing toward the edge should LOOK like it.
  const meMotion = new BodyMotion();
  const foeMotion = new BodyMotion();
  const feedFor = (bio: CombatPostureInput, foe: () => SpawnedCharacter, motion: BodyMotion, exertion: number) => {
    const { window, pose, legs } = combatPose(bio);
    const at = chestOf(foe());
    const dyn = dynamicPose(pose, motion.signals(bio.speed01, exertion, false), window, COMBAT_DYNAMIC);
    return { pose: dyn, legs, aim: at, eyes: at, window };
  };
  // ── A+ P0 juice (PM brief COMBAT-A-PLUS-P0, 2026-09-06): ONE thud per connect (feel.impact plays its own — the SoundKit
  // impact that stacked on it is gone), a latched hit-stop + shake on heavy / special, a soft round-win beat and a latched
  // Street Fighter–class MATCH punch. No hang slowMo, no juice.impact({ slow }). The parry's scoped slow-mo is the mode's own.
  let heavyAt = 0, matchLatch = false;
  function heavyPunch(ctx: ModeContext, tag: string): void {
    const t = performance.now(); if (t - heavyAt < 120) return; heavyAt = t;   // once per connect
    ctx.juice.hitStop(45); ctx.juice.shake(0.10, 130);
    console.info(`[MC-JUICE] heavy punch (${tag})`);
  }
  function roundWinBeat(ctx: ModeContext): void { ctx.juice.shake(0.08, 140); ctx.juice.flash('#fff6dd', 90); console.info('[MC-JUICE] round win'); }
  /** VISUAL PASS: the DRAGON's super beat — the grade swings gold (crimson when the rival lands it), anime speed lines fan out and one
   *  negative frame cuts in. Gated by reduced motion; changes no number and not the camera. */
  function dragonBeat(mine: boolean): void {
    if (sups) return;   // lane/combat-hud: with the supers on, the super director plays this beat (sups.land) — not twice
    pres?.grade(mine ? 'gold' : 'crimson', 0.55);
    pres?.speedLines(mine ? '255,214,120' : '255,120,130', 560);
    pres?.impactFrame();
  }
  function matchPunch(ctx: ModeContext): void {
    if (matchLatch) return; matchLatch = true;
    ctx.juice.hitStop(60); ctx.juice.shake(0.14, 160); ctx.juice.flash('#FFD700', 140);
    console.info('[MC-JUICE] match punch');
  }
  let fallVictim: 'me' | 'foe' | null = null;
  let fallBody: SpawnedCharacter | null = null;   // IMPROVE (2026-10-06): the body dropping into the pit (update() steps it)
  let myStaff: AbstractMesh | null = null, foeStaff: AbstractMesh | null = null;
  let stickX = 0, stickY = 0;
  // ROLL, JUMP AND THE DODGE READ (2026-09-14). EvadeMoves rather than CombatMovement: this mode writes
  // its own camera-relative velocity and owns a ring-out check, neither of which survives a migration.
  const meEvade = new EvadeMoves();
  let ctx0!: ModeContext;   // STORM: the context the stick read needs (set every update)
  let lastMyVel: Vector3 | null = null, lastFoeVel: Vector3 | null = null;   // FREE RUN: last frame's travel, for the facing
  // IMPROVE (2026-10-06): the per-frame velocities and the fall camera's target live in scratch vectors (#19)
  const myWalkVelS = new Vector3();   // MC75-2: the walk's ramped velocity (fighterRamp, T7) — never the stick in one frame
  const foeFeetS = new Vector3();   // GAMEPLAY PASS: the rival's walk, ramped the same way (fightFootwork)
  const moveVelS = new Vector3(), myDashVelS = new Vector3(), foeVelS = new Vector3(), fallCamS = new Vector3();
  const FREE_RUN_M = 3.4;
  // STORM (2026-09-17): the string book (every press is its own link), the X reader, the dash and the launched body
  const book = new StringBook(); const xBtn = new XButtonReader();
  let ring: PlayerRingHandle | null = null; const stringLabels: string[] = [];   // PLAYER RING + the combo callout (the string's links, named on the finisher)
  let queuedKey: { key: 'jab' | 'kick' | 'heavy'; at: number; body?: BodyStrikeArg } | null = null;   // STORM: the press waiting for the cancel point (P7: or a body strike)
  // MOVEMENT PLAY P7: the body's fight read (see KarateVSMode: the same seam)
  // the READY screen's spin / jump kick opt-in, read when a kick is told: the toggle is offered after load (READY, or the
  // check over a pause), so a value read in load() would miss the player's tick for this match
  const bodyDriver = new BodyFightDriver({ kicksOptIn: () => readBodyKicks('mixedcombat') });
  const ledger = new DefenseLedger(), deferred = new DeferredHits(), drive = new BodyDriveTracker();
  const padBlock = new PadBlock();   // P7 (the review, 2026-09-26): the pad's X apart from the body's guard — a deferred hit meets both
  let bodyGuard = false;   // P7: the block is the body's (its guard up), to let go when the reader loses the guard
  let bodyShift: { v: Vector3; left: number } | null = null;
  let lastRollSec = -1e9;   // lane/fight-moves (combat.modeStrikesV1): when a roll last held the body
  const TOKEN_KEY: Record<StrikeBtn, 'jab' | 'kick' | 'heavy'> = { A: 'jab', B: 'kick', Y: 'heavy' };
  const bodyDriven = (): boolean => drive.driven(!!ctx0?.body?.()?.read.tracking);
  let lastDashSec = -1e9, meDash: { dir: Vector3; left: number; homing: boolean } | null = null, meDashIframeSec = 0, meDashUntil = 0, foeLaunchedSec = 0;
  const BTN_OF: Record<'jab' | 'kick' | 'heavy', StrikeBtn> = { jab: 'A', kick: 'B', heavy: 'Y' };
  const stickDirToFoe = (): StickDir => { if (Math.hypot(stickX, stickY) < 0.35) return 'n'; const w = ctx0.camDirector.forwardFlat().scale(-stickY).addInPlace(ctx0.camDirector.rightFlat().scale(stickX)).normalize(); const to = rival.root.position.subtract(player.root.position); to.y = 0; to.normalize(); const d = w.x * to.x + w.z * to.z; return d > 0.5 ? 'f' : d < -0.5 ? 'b' : 'n'; };
  let meCounter = 0;
  /** When the rival's in-flight strike would connect (game clock); null when nothing is incoming. */
  let foeImpactAt: number | null = null;
  let lastFoeRange = 1.8;
  let lookX = 0, lookY = 0;   // R stick → camera look (MODE-STICK-FACE family, 2026-09-07)
  let gallery: Onlookers | null = null;
  let modeVenue: VenueHandle | null = null;   // IMPROVE (2026-10-06): the mounted venue, disposed with the mode (#17 — the handle was dropped)

  const foeLoadout = (): Loadout => (myLoadout === 'fists' ? 'staff' : 'fists');
  const myAttacks = (): Record<'jab' | 'kick' | 'heavy', AttackDef> =>
    myStyled ?? (myLoadout === 'staff' ? STAFF_ATTACKS : KARATE_ATTACKS);
  const foeAttacks = (): Record<'jab' | 'kick' | 'heavy', AttackDef> => (foeLoadout() === 'staff' ? STAFF_ATTACKS : KARATE_ATTACKS);

  function setPhase(p: Phase): void { phase = p; phaseSec = 0; }
  function now(): number { return performance.now(); }

  // The octagon, its rim and the pit under it are the shared arena builder's now (combat/arenaBuild.ts): the Pit is one
  // of this mode's arenas, and the others are rooms with walls, ropes or fire rather than a drop.

  // IMPROVE (2026-10-06): ONE staff per fighter for the whole match and ONE material for both. A new mesh and a new
  // StandardMaterial were made every round, and dispose() took the mesh and left the material in the scene (#16).
  let staffMat: StandardMaterial | null = null;
  function makeStaff(ctx: ModeContext, char: SpawnedCharacter, name: string): AbstractMesh | null {
    const hand = boneNode(char.skeleton, 'RightHand');
    if (!hand) return null;
    const staff = MeshBuilder.CreateCylinder(name, { height: 1.9, diameter: 0.05 }, ctx.scene);
    if (!staffMat) {
      staffMat = new StandardMaterial('mc_staff_m', ctx.scene);
      staffMat.diffuseColor = Color3.FromHexString('#5a3d22');
      staffMat.specularColor = Color3.Black();
    }
    staff.material = staffMat;
    staff.parent = hand;
    staff.position.set(0, 0.1, 0);
    staff.rotation.set(Math.PI / 2, 0, 0);
    staff.isPickable = false;
    staff.setEnabled(false);
    return staff;
  }
  /** IMPROVE (2026-10-06): the staff in the hand of whoever has it — shown WHILE the loadout is picked (#12: the props only
   *  appeared at round start), and every time the pick changes. */
  function showLoadoutProps(): void {
    myStaff?.setEnabled(myLoadout === 'staff');
    foeStaff?.setEnabled(foeLoadout() === 'staff');
  }
  /** THE START-UP SCREEN'S PICK. This mode fights with fists or a staff; the blade and the gauntlet are not its weapons, so
   *  anything else falls back to fists rather than mismatching a prop with a moveset. */
  const startPick = (): Loadout => (readWeapon().id === 'staff' ? 'staff' : 'fists');
  /** IMPROVE (2026-10-06): the start-up pick SEEDS the loadout (at load, and once more on the first frame of play — the
   *  picker is still offered on the READY screen after load); after that the loadout phase's own pick stands. */
  let startPickSeeded = false;
  function setLoadout(ctx: ModeContext, l: Loadout): void {
    if (l === myLoadout) return;
    myLoadout = l;
    showLoadoutProps();
    ctx.setHud({ loadout: LOADOUT_LABEL[myLoadout] });
  }

  function applyLoadouts(ctx: ModeContext): void {
    // IMPROVE (2026-10-06): the loadout is NOT re-read here any more (#1). It re-read the start-up screen at every round
    // start, so the d-pad / stick pick made in the loadout phase was thrown away the moment it was locked in.
    // weapon first, then style — see combat/loadout.ts for why that order is the rule
    myStyled = styleAttacks(myLoadout === 'staff' ? STAFF_ATTACKS : KARATE_ATTACKS,
                            blendTraits(readBlend()), MIN_STARTUP_SEC * 1000);
    showLoadoutProps();
    brain = new RivalFightBrain(BASE_RIVAL_DIFFICULTY, foeAttacks());
    // IMPROVE (2026-10-06): the brain is REBUILT here every round (the foe's loadout may change), and startRound set the
    // round ramp on the old one just before — so neither the ramp nor endRound's NERVE ever reached a fight. Everything
    // the rival is told now goes onto the brain it fights with: the round, the standing, the OPPONENT pick (PRO = the
    // tuned 0.68), the DRAGON licence, and the ring's edge (it circles away from the drop).
    brain.setRound(round);
    const shift = brain.setStanding(foeWins, myWins, ROUNDS_TO_WIN);
    if (shift.label) console.info(`[MIX-NERVE] ${shift.label} (rounds ${foeWins}-${myWins})`);
    brain.setDifficulty(rivalDifficulty(BASE_RIVAL_DIFFICULTY, runTier()));
    brain.setSkillCap(rivalTierCap(runTier()));   // MC75-1: the per-tier cap, every round, after the standing and the ramp
    brain.setCanSpecial(dragonLicensed(foeRatings));   // IMPROVE (2026-10-06): the pit licenses the DRAGON at full chi (#5/#6)
    brain.setEdge((x, z) => insideBy({ x, z }, arena.shape));
    knock.clear();
  }

  const downNow = (f: FighterAnim | undefined): boolean => !!f && (f.out || f.falling || now() < f.downUntil);
  /** G1: a striker is COMMITTED to their line (no re-tracking mid-swing — without it the auto-face erases every sidestep
   *  and the step grammar can never fire: measured, 150 s of orbiting, zero steps), and outside a swing the lock-on now
   *  TURNS at a pivot rate instead of writing atan2 onto the root. A floored, KO'd or FALLING body is left alone. */
  function faceEachOther(dt: number): void {
    const p = player.root.position, r = rival.root.position;
    // FREE RUN (owner, 2026-09-17): apart and moving, a fighter turns onto his travel and RUNS; the lock-on squares him up inside FREE_RUN_M
    const apart = Math.hypot(p.x - r.x, p.z - r.z) > FREE_RUN_M;
    const meRuns = apart && !!lastMyVel && lastMyVel.length() > 1.2, foeRuns = apart && !!lastFoeVel && lastFoeVel.length() > 1.2;
    if (!striking && !downNow(meAnim)) player.root.rotation.y = meRuns ? slewYaw(player.root.rotation.y, Math.atan2(lastMyVel!.x, lastMyVel!.z), COMBAT_TURN_RATE * 1.5, dt) : lockOnYaw(p, r, player.root.rotation.y, COMBAT_TURN_RATE, dt);
    if (!foeStriking && !downNow(foeAnim)) rival.root.rotation.y = foeRuns ? slewYaw(rival.root.rotation.y, Math.atan2(lastFoeVel!.x, lastFoeVel!.z), COMBAT_TURN_RATE * 1.5, dt) : lockOnYaw(r, p, rival.root.rotation.y, COMBAT_TURN_RATE, dt);
  }

  // ── the tree's inputs (ANIM-READABILITY) ──
  function animOf(mine: boolean): FighterAnim { return mine ? meAnim : foeAnim; }
  /** A fighter's swing is over — naturally (the tree's settle) or interrupted (hit / parried / broken / ring-out / round end). */
  /** STORM: the DASH — a burst along the stick (or at the rival), i-frames for its first beat, a cancel of a string's recovery;
   *  the CHAKRA DASH (a double tap) homes on the rival and stops a reach short. */
  function tryDash(ctx: ModeContext, homing: boolean): void {
    if (!meState.controllable || !meEvade.canAct || phase !== 'fighting') return;
    if (meDash && !(homing && !meDash.homing)) return;   // a running dash refuses a second tap — unless the tap makes it the CHAKRA dash (the double tap lands mid-burst by definition)
    if (!stormDashReady(lastDashSec, now() / 1000, homing)) return;   // IMPROVE (2026-10-06): the Storm dash's cooldown (DASH.cooldownSec)
    if (striking) { const st = animOf(true).strike; if (st && st.cancelFrom !== undefined && now() < st.cancelFrom) return; endStrike(true); }
    const toFoe = rival.root.position.subtract(player.root.position); toFoe.y = 0;
    const stick = Math.hypot(stickX, stickY) > 0.25 ? ctx.camDirector.forwardFlat().scale(-stickY).addInPlace(ctx.camDirector.rightFlat().scale(stickX)) : null;
    const dir = homing || !stick ? (toFoe.lengthSquared() > 1e-4 ? toFoe.normalize() : ctx.camDirector.forwardFlat()) : stick.normalize();
    meDash = { dir, left: homing ? DASH.homingMaxSec : DASH.sec, homing };
    meDashIframeSec = DASH.iframes; meDashUntil = now() + (homing ? DASH.homingMaxSec : DASH.sec) * 1000; lastDashSec = now() / 1000;
    SoundKit.play('whoosh', { pitch: homing ? 1.35 : 1.2, volume: 0.45 }); if (homing) ctx.camDirector.pulse(0.25, 0.3);
    console.info(`[MC-STORM] ${homing ? 'power dash' : 'dash'}`);
  }
  function endStrike(mine: boolean): void { if (mine) { striking = false; myImpactAt = null; } else { foeStriking = false; foeImpactAt = null; } animOf(mine).strike = null; }
  /** IMPROVE (2026-10-06): when MY swing connects (page ms) — the rival's parry is timed to it, and past it my swing is a
   *  recovery the rival can punish. null = not swinging. */
  let myImpactAt: number | null = null;
  function beatHit(mine: boolean, weight: StrikeWeight): void {
    const f = animOf(mine); f.hitBy = weight; f.hitUntil = now() + (weight === 'finisher' ? LAUNCH_SEC : REACT_SEC) * 1000;
    f.tree.clearBeat(...REACT_STATES);   // a second hit inside the first react re-fires it
    endStrike(mine);
  }
  function beatDown(mine: boolean, staggerSec: number): void { const f = animOf(mine); f.downUntil = now() + (staggerSec - GET_UP_SEC) * 1000; f.tree.clearBeat('knockdown'); endStrike(mine); }
  function beatParry(mine: boolean): void { const f = animOf(mine); f.parryUntil = now() + PARRY_SEC * 1000; f.tree.clearBeat('parry_flash'); }
  function beatGuardImpact(mine: boolean): void { const f = animOf(mine); f.impactUntil = now() + IMPACT_SEC * 1000; f.tree.clearBeat('guard_impact'); }
  function treeInput(f: FighterAnim, s: FighterState, speed01: number, weapon: boolean, mine: boolean, vel: Readonly<Vector3>): CombatAnimInput {
    const t = now();
    if (f.strike && t > f.strike.until) endStrike(f === meAnim);   // a strike the tree never settled (safety, never measured)
    const me = mine ? player : rival, foe = mine ? rival : player;
    // G2 — a ring fighter travels SIDEWAYS (the whole 8-way spacing game is lateral): the feet now match the travel
    const strafe = strafeAxis(vel, me.root.rotation.y);
    // IMPROVE (2026-10-06): plain numbers (#19) — `toFoe` was a new Vector3 per fighter per frame
    const tx = foe.root.position.x - me.root.position.x, tz = foe.root.position.z - me.root.position.z, tl = Math.hypot(tx, tz);
    const closing = tl > 1e-3 ? (vel.x * tx + vel.z * tz) / tl : 0;
    const moving = s.controllable && !s.blockHeld ? speed01 : 0;
    const bio = mine ? meBio : foeBio;
    bio.speed01 = moving; bio.strafe = strafe; bio.approach = combatApproach(closing);
    bio.striking = f.strike?.weight ?? null; bio.windingUp = false;
    bio.blocking = s.blockHeld; bio.parrying = t < f.parryUntil; bio.guardImpact = t < f.impactUntil;
    bio.hitBy = t < f.hitUntil ? f.hitBy : null; bio.down = t < f.downUntil; bio.out = f.out || f.falling;
    bio.rising = false; bio.dodging = mine ? meEvade.rolling : false; bio.celebrating = t < f.celebrateUntil; bio.engaged = phase === 'fighting';
    return {
      speed01: moving, strafe, backing: strafe === 0 && bio.approach < 0, dashing: mine && t < meDashUntil, hasWeapon: weapon,
      rolling: mine ? meEvade.rolling || (modeDodgesOn() && !meEvade.canAct) : false,
      evadeWay: !mine ? undefined : !meEvade.canAct ? evadeWay(meEvade.rollDir.x, meEvade.rollDir.z, me.root.rotation.y) : meDash ? evadeWay(meDash.dir.x, meDash.dir.z, me.root.rotation.y) : undefined,   // lane/fight-moves (combat.modeDodgesV1)
      evadeSec: mine && !meEvade.canAct ? ROLL_SEC : mine && meDash?.homing ? DASH.homingMaxSec : DASH.sec,
      airborne: mine ? meEvade.airborne : false,
      striking: f.strike?.weight ?? null, strikeClip: f.strike?.clip, strikeSpeed: f.strike?.speed, strikeHitSec: f.strike?.hitSec, strikeDistM: f.strike?.distM,
      blocking: s.blockHeld, parryFlash: t < f.parryUntil, guardImpactFlash: t < f.impactUntil,
      hitBy: t < f.hitUntil ? f.hitBy : null, down: t < f.downUntil, out: f.out, falling: f.falling, ulting: false, celebrating: t < f.celebrateUntil,
      speedMps: Math.hypot(vel.x, vel.z),   // STRIDE MATCHING: real ground speed, not the normalised one
    };
  }
  /** Once per frame, both fighters, every phase (a ring-out victim falls, the loser holds the floor, the winner celebrates). */
  function animate(dt: number, mySpeed01: number, foeSpeed01: number, myVel: Readonly<Vector3> = ZERO, foeVel: Readonly<Vector3> = ZERO): void {
    if (!meAnim || !foeAnim) return;
    // IMPROVE (2026-10-06): the posture trackers on the frame's real dt (#14) — a fixed 1/60 made the lean and the
    // acceleration wrong at 30 or 120 fps (BodyMotion skips a frozen, hit-stop frame itself)
    if (player) meMotion.update(myVel.x, myVel.z, player.root.rotation.y, dt);
    if (rival) foeMotion.update(foeVel.x, foeVel.z, rival.root.rotation.y, dt);
    meAnim.tree.update(treeInput(meAnim, meState, mySpeed01, myLoadout === 'staff', true, myVel));
    foeAnim.tree.update(treeInput(foeAnim, foeState, foeSpeed01, foeLoadout() === 'staff', false, foeVel));
  }
  function resetAnim(f: FighterAnim): void { f.strike = null; f.hitBy = null; f.hitUntil = 0; f.parryUntil = 0; f.impactUntil = 0; f.downUntil = 0; f.celebrateUntil = 0; f.out = false; f.falling = false; f.tree.reset(); }

  function offRing(pos: Vector3): boolean {
    return offEdge(pos, arena);   // COMBAT ARENAS: only a DROP edge rings out; walls and ropes hold the body
  }

  /** G3: constant SPEED, so the distance sets the duration — a jab's 0.4 m shove and the special's ring-out shove used
   *  to take the same 180 ms, which is why the DRAGON read as a teleport rather than as the thing that ends rounds. */
  // IMPROVE (2026-10-06): the slide itself is the shared KnockSlides (core/FightKit) — ticked on the ROOM clock in update(),
  // one per body (a second blow replaces a running slide; the newer blow's onDone owns the ring-out check), cleared at a
  // round reset. onDone still runs when the body settles, so the ring-out reads the slide's end exactly as before.
  const knock = new KnockSlides();
  function knockback(ctx: ModeContext, char: SpawnedCharacter, fromPos: Vector3, meters: number, onDone: () => void): void {
    const dir = char.root.position.subtract(fromPos); dir.y = 0;
    if (dir.lengthSquared() < 1e-4) { onDone(); return; }
    dir.normalize();
    const from = char.root.position;
    const kt = knockTo(from, { x: from.x + dir.x * meters, z: from.z + dir.z * meters }, arena);   // a DROP edge is live; a wall stops it; the ROPES throw it back
    if (kt.rebound) { const mine = char === player; beatDown(mine, ROPES.stunSec + GET_UP_SEC); SoundKit.play('impact', { pitch: 1.4, volume: 0.4 }); banner(ctx, mine ? 'YOU HIT THE ROPES!' : 'OFF THE ROPES!', 0.5); console.info('[ARENA] mixed off the ropes'); }
    knock.start(char.root.position, kt.x, kt.z, onDone);
  }

  function ringOut(ctx: ModeContext, victimIsMe: boolean): void {
    if (phase !== 'fighting' || falling) return;
    falling = true;
    fallVictim = victimIsMe ? 'me' : 'foe';
    const victim = victimIsMe ? player : rival;
    // The falling body leaves the world — it is no longer the camera's (or
    // FrameGuard's) subject. The survivor on the ring is.
    const survivor = victimIsMe ? rival : player;
    ctx.heroRef.current = survivor.root;
    ctx.groundLock?.release(victim.root);
    SoundKit.play('miss', { pitch: 0.6 });
    SoundKit.play('crowdGroan', { volume: 0.6 });
    endStrike(victimIsMe); animOf(victimIsMe).falling = true;   // the tree plays the fall, then holds the floor
    gallery?.cheer(1);
    // VISUAL PASS: a ring-out is a SPECTACLE — a dust plume off the edge where the body left, and the fall in slow motion (the fall itself
    // is stepped on the game clock below, so this slows the animation only, never the result or its timing)
    fx?.puff(victim.root.position.clone().addInPlaceFromFloats(0, 0.2, 0), 2.1);
    fx?.hit(victim.root.position.clone().addInPlaceFromFloats(0, 0.8, 0), survivor.root.position, 'heavy');
    ctx.juice.slowMo(0.5, 700);
    // IMPROVE (2026-10-06): the drop is stepped in update() on the game clock (mixedRules.fallStep, 8.4 m/s) — it was
    // 0.14 m per RENDER on a render observer, so a 120 Hz screen fell twice as fast and the observer outlived a dispose
    fallBody = victim;
    endRound(ctx, !victimIsMe, true);   // its banner says RING OUT
  }

  /** One swing, either direction. */
  function swing(ctx: ModeContext, mine: boolean, key: 'jab' | 'kick' | 'heavy', body?: BodyStrikeArg): void {
    const atkState = mine ? meState : foeState;
    const defState = mine ? foeState : meState;
    const atkChar = mine ? player : rival;
    const defChar = mine ? rival : player;
    if (!atkState.controllable || (!mine && foeStriking) || falling) return;
    // STORM STRINGS: a press during MY swing is a LINK — past the cancel point it cancels into the next move now, before
    // it is queued for the cancel point (the Hundred's StrikeQueue rule; a dropped press was the reason a string never chained)
    if (mine && !body && modeStrikesOn() && meEvade.rolling) { queuedKey = { key, at: now(), body }; return; }   // lane/fight-moves: a press in a roll waits for its end (it landed unseen, inside the roll's protection)
    if (mine && striking) {
      const st = animOf(true).strike;
      if (st && st.cancelFrom !== undefined && now() >= st.cancelFrom) endStrike(true);
      else { queuedKey = { key, at: now(), body }; return; }
    }

    const set = mine ? myAttacks() : foeAttacks();
    // the finisher is EARNED as well as charged — full chi is the cost, force is the licence
    // IMPROVE (2026-10-06): in the pit, full chi IS the licence (mixedRules.dragonLicensed) — force 78 kept it from nearly everyone
    const licensed = dragonLicensed(mine ? myRatings : foeRatings);
    // lane/combat-hud (combat.ultimates): MY heavy may be a SPECIAL (stick back on a string opener, 40% chi), a FINISHER (the rival
    // at 25% or under and reeling) or the ULTIMATE (the DRAGON, now once a round each). Off: the DRAGON on any full-chi heavy.
    const sup: SuperDef | null = !sups || body || key !== 'heavy' ? null : mine
      ? sups.pick({ stickAway: book.opensAt(now() / 1000) && stickDirToFoe() === 'b', meter01: atkState.chi / CHI_MAX, foeHp01: defState.hp / Math.max(1, defState.maxHp),
          foeStaggered: defState.stunSec > 0 || defState.staggerSec > 0, inReach: Vector3.Distance(player.root.position, rival.root.position) <= supersOf('mixedcombat').finisher.reachM, ultimateLicensed: licensed })
      : atkState.chi >= CHI_MAX && licensed && !sups.ledger.spent('foe') ? supersOf('mixedcombat').ultimate : null;
    // the shipped DRAGON rule, verbatim; with the supers on (lane/combat-hud) the tier pick above decides instead
    const dragonRule = (): boolean => {
      const special = !body && key === 'heavy' && atkState.chi >= CHI_MAX && dragonLicensed(mine ? myRatings : foeRatings);
      return special;
    };
    const special = sups ? sup?.tier === 'ultimate' : dragonRule();
    const lesser = sup && sup.tier !== 'ultimate' ? sup : null;
    const baseAtk = set[key];
    // STORM COMBOS: MY presses read the book — the sequence, the stick and the situation (a launched body: air links; a dash just thrown: the rush) pick the link
    const rolledOut = modeStrikesOn() && now() / 1000 - lastRollSec < OUT_OF_ROLL_SEC && book.opensAt(now() / 1000) && !(foeLaunchedSec > 0) && !meEvade.airborne ? outOfRoll(BTN_OF[key]) : null;   // lane/fight-moves: out of a roll
    const move = mine && body ? book.pressMove(body.move, BTN_OF[key], body.onsetPage / 1000)   // P7: the body's own move, timed onset to onset
      : mine && !special && !lesser && rolledOut ? book.pressMove(MOVES[rolledOut], BTN_OF[key], now() / 1000)   // lane/fight-moves
      : mine && !special && !lesser ? book.press(BTN_OF[key], stickDirToFoe(), now() / 1000, { air: foeLaunchedSec > 0, afterDash: now() / 1000 - lastDashSec < DASH_ATTACK_SEC, airborne: meEvade.airborne, close: Vector3.Distance(player.root.position, rival.root.position) < 1.35 }) : null;
    const atk0: AttackDef = special ? SPECIAL_ATTACK : lesser ? superAttack(lesser, SPECIAL_ATTACK) : move ? attackFromMove(move, baseAtk) : baseAtk;
    const atk = mine ? atk0 : poweredAttack(atk0, foePower);   // COMBAT DIFFICULTY (2026-10-06): the rival's blow carries its power
    if (mine) striking = true; else foeStriking = true;
    // Commit to the line at swing start — the impact check measures the
    // defender's offset from THIS facing, not from wherever the mesh has
    // been rotated to by impact time.
    const committedYaw = atkChar.root.rotation.y;
    if (special) {
      atkState.chi = 0;
      ctx.setHud(mine ? { chi: 0 } : { foeChi: 0 });
      banner(ctx, mine ? 'DRAGON!' : 'RIVAL DRAGON!', 0.7);
      SoundKit.play('powerUp', { pitch: 0.7 });
    }
    if (sup && sups) {   // lane/combat-hud: the call, the ledger, the stinger slot, the camera swing (this mode had no DRAGON cut)
      if (lesser) { atkState.chi = meterAfter(lesser, atkState.chi, CHI_MAX); ctx.setHud({ chi: Math.round(atkState.chi) }); banner(ctx, `${sups.call(lesser)}!`, 0.7); }
      sups.start(sup, { mine, atk: () => ({ x: atkChar.root.position.x, z: atkChar.root.position.z }), def: () => ({ x: defChar.root.position.x, z: defChar.root.position.z }), windupSec: atk0.startupMs / 1000 }, undefined, mine ? 'me' : 'foe');
    }
    SoundKit.play('whoosh', { pitch: special ? 0.8 : 1.05 });
    if (move) console.info(`[MC-STORM] link ${move.id} (${move.clip}) weight ${move.weight}${move.air ? ' AIR' : ''}${move.launch ? ' LAUNCH' : ''}${move.slam ? ' SLAM' : ''} string ${book.history.length}${body ? ` body ${body.body} age ${Math.round(now() - body.onsetPage)}` : ''}`);
    if (move && body && book.history.length === 1) stringLabels.length = 0;   // P7: a body strike that starts a string starts its call (a lapsed string's links are not this one's)
    if (move) { stringLabels.push(move.label); if (move.ender || book.history.length === 0) { const call = stringLabels.join(' → '); stringLabels.length = 0; if (call.includes('→')) banner(ctx, `COMBO: ${call}`, 0.9); } }   // STORM: the string is CALLED when it ends — button presses in sequence are a combo you can read
    // P7: a body strike's hit beat is its contact frame, never under the wind-up floor; its cancel point runs from its onset
    const hitDelay = body && move ? hitDelayMs(atk.startupMs, contactMsOf(move), now() - body.onsetPage) : atk.startupMs;
    if (mine) myImpactAt = now() + hitDelay;   // IMPROVE (2026-10-06)
    const swungAt = now();   // IMPROVE (2026-10-06): the dash read is measured against the swing's start
    if (body && move) { const d = Vector3.Distance(player.root.position, rival.root.position), lunge = bodyLunge(d, atk.range); if (lunge > 0) { const v = rival.root.position.subtract(player.root.position); v.y = 0; bodyShift = { v: v.normalize().scale(lunge / 0.15), left: 0.15 }; } }
    animOf(mine).strike = { weight: special ? 'finisher' : move ? move.weight : WEIGHT_OF[key], clip: atk.clip, speed: move?.speed, hitSec: hitDelay / 1000, distM: (mine ? myLoadout : foeLoadout()) === 'staff' ? undefined : reachDist(atkChar.root.position, defChar.root.position, atk.range, animOf(!mine).tree.drawnInM), cancelFrom: move ? (body ? bodyCancelAt(now() + hitDelay, body.onsetPage, move) : now() + (STRIKE_TIMING[move.weight].cancelAt / move.speed) * 1000) : undefined, until: now() + STRIKE_MAX_SEC * 1000 };   // the tree plays it; its settle ends the swing

    // the dodge window is read against when THIS strike would connect -- see DodgeRead
    // MATRIX FOCUS: the rival's swing lands on the ROOM clock (inside Focus it takes 1/worldScale longer in real time, and the
    // dodge read is told so); mine stays on the wall clock
    if (!mine) { lastFoeRange = atk.range; foeImpactAt = now() + atk.startupMs / focus.worldScale; }
    const onHitBeat = (impactAt?: number) => {
      if (phase !== 'fighting' || falling) { if (sup) sups?.abort(); endStrike(mine); return; }
      // P7: the rival's fist on a BODY player waits for the body's frames to cover the impact (DefenseLedger)
      if (!mine && impactAt === undefined && bodyDriven()) { const imp = now(); deferred.push(imp, (at) => onHitBeat(at)); return; }
      const dist = Vector3.Distance(atkChar.root.position, defChar.root.position);
      // The Soul Calibur read: WHERE the defender stands relative to the
      // COMMITTED attack line, not just how far. Facing is atan2(dx, dz), so
      // the right axis is (-cos, 0, sin); the defender's offset along it is
      // what a sidestep changes.
      const toDef = defChar.root.position.subtract(atkChar.root.position);
      const lateral = Math.abs(toDef.x * -Math.cos(committedYaw) + toDef.z * Math.sin(committedYaw));
      let outcome = impactAt !== undefined ? bodyOutcome(atk, dist, impactAt, lateral) : resolveStrike(atk, dist, defState, now(), lateral);
      if (!mine && (meDashIframeSec > 0 || meEvade.rollIFrames)) outcome = 'whiff';
      if (!mine && outcome === 'whiff' && meDashIframeSec > 0) {
        // phase 6 — THE DASH READ: his swing went through where I was. That is the same read the roll's perfect dodge is
        // (DodgeRead), so it pays the same: the counter window, Focus, the beat. Measured before: the whiff was silent.
        // IMPROVE (2026-10-06): measured from the dash's START against this swing (was dodgeReward(0): always perfect)
        const r = dodgeReward(dashSecToImpact(lastDashSec * 1000, swungAt, impactAt ?? now()));
        if (r.perfect) { meCounter = r.counterSec; focus.gain(FOCUS.dodgeGain); ctx.juice.slowMo(0.45, Math.round(r.slowMoSec * 1000)); ctx.feel?.impact?.(0.3); banner(ctx, 'PERFECT DODGE', 0.6); console.info('[MC-DEF] perfect dodge (dash)'); }
      }   // STORM: the dash's / the roll's i-frames
      countBlow(perfT, mine, outcome, special || !!lesser);   // lane/fight-perf: the grade's counts
      switch (outcome) {
        case 'whiff': break;
        case 'stepped': {
          // A vertical whiffed past a moving defender — the grammar's core
          // defensive play. The stepper is PAID (chi) and both players are
          // told why the swing missed, so the lesson lands in one read.
          defState.chi = Math.min(CHI_MAX, defState.chi + STEP_CHI_GAIN);
          SoundKit.play('whoosh', { pitch: 1.5, volume: 0.35 });
          ctx.setHud(mine ? { foeChi: Math.round(defState.chi) } : { chi: Math.round(defState.chi) });
          banner(ctx, mine ? 'STEPPED! — verticals lose to movement' : 'STEPPED IT! — press the advantage', 0.9);
          break;
        }
        case 'parried': {
          atkState.staggerSec = PARRY_STAGGER_SEC;
          defState.chi = Math.min(CHI_MAX, defState.chi + 15);
          slowmoSec = SLOWMO_SEC;
          SoundKit.play('impact', { pitch: 1.6, volume: 0.5 });   // the parry ping is the one sound; the feel thud that doubled it is gone
          ctx.juice.shake(0.05, 80);
          fx?.hit(defChar.root.position.add(new Vector3(0, 1.3, 0)), atkChar.root.position, 'parry');   // a ring: the answer to a swing
          beatHit(mine, 'light'); beatParry(!mine);   // the attacker flinches (staggered), the defender's guard flicks
          ctx.setHud(mine ? { foeChi: Math.round(defState.chi) } : { chi: Math.round(defState.chi) });
          banner(ctx, mine ? 'PARRIED!' : 'PERFECT PARRY!', 0.7);
          break;
        }
        case 'blocked': {
          SoundKit.play('impact', { pitch: 0.7, volume: 0.3 });
          if (fx) fx.hit(defChar.root.position.add(new Vector3(0, 1.1, 0)), atkChar.root.position, 'guard'); else EffectsKit.burst(ctx.scene, defChar.root.position.add(new Vector3(0, 1.1, 0)), 'dust');
          beatGuardImpact(!mine);
          ctx.setHud(mine ? { foeGuard: Math.round(defState.guard) } : { guard: Math.round(defState.guard) });
          if (mine) foeGuardHud = Math.round(defState.guard); else guardHud = Math.round(defState.guard);   // IMPROVE (2026-10-06): the trickle's memo
          break;
        }
        case 'guardBreak': {
          ctx.feel?.impact?.(0.5);   // ONE thud (the 0.5-pitch impact SFX that stacked on it is gone)
          // THE METER HEARS THE FIGHT. `mine` already says who swung, so the same event is a highlight for
          // one fighter and a blunder for the other -- reported from the one branch that knows.
          ctx.momentum.report({ kind: mine ? 'clean_hit' : 'blunder', weight: mine ? 14 : -10 });
          ctx.juice.shake(0.08, 120);
          console.info('[MC-JUICE] guard break');
          if (fx) fx.hit(defChar.root.position.add(new Vector3(0, 1.2, 0)), atkChar.root.position, 'break'); else EffectsKit.burst(ctx.scene, defChar.root.position.add(new Vector3(0, 1.2, 0)), 'glitch');
          beatDown(!mine, defState.staggerSec);   // knock down → floor → get up inside the stagger
          gallery?.cheer(0.6);
          ctx.setHud(mine ? { foeGuard: 0 } : { guard: 0 });
          if (mine) foeGuardHud = 0; else guardHud = 0;   // IMPROVE (2026-10-06): the trickle's memo
          banner(ctx, mine ? 'GUARD BREAK!' : 'YOUR GUARD SHATTERED!', 0.9);
          break;
        }
        case 'hit': {
          // IMPROVE (2026-10-06): A PERFECT DODGE IS AN OPENING, and this is where it is spent (Karate VS's rule): the counter
          // window multiplies the punish and then closes. Bounded at 1.5x by DodgeRead. meCounter was set and never read.
          const counter = mine ? counterMult(meCounter) : 1;
          const base = applyHit(atkState, defState, atk);
          let counterBanner = false;
          if (counter > 1) { meCounter = 0; defState.hp = Math.max(0, defState.hp - (Math.round(base * counter) - base)); counterBanner = true; console.info(`[MC-DEF] counter x${counter.toFixed(2)}`); }
          if (mine && focus.active) defState.hp = Math.max(0, defState.hp - Math.round(atk.dmg * (FOCUS.damageMult - 1)));   // MATRIX: a Focus strike lands harder
          if (mine) focus.gain(FOCUS.hitGain);
          ctx.feel?.impact?.(special ? 0.6 : 0.3);   // ONE thud per connect (the impact SFX that doubled it is gone)
          ctx.momentum.report(mine ? { kind: 'clean_hit', weight: special ? 16 : 9 } : { kind: 'blunder', weight: -8 });
          if (special || key === 'heavy') { heavyPunch(ctx, special ? 'special' : 'heavy'); console.info(mine ? '[MC-JUICE] heavy landed' : '[MC-JUICE] heavy taken'); } else { ctx.juice.hitStop(key === 'kick' ? 45 : 28); console.info(mine ? '[MC-JUICE] hit' : '[MC-JUICE] taken'); }   // phase 5: every connect holds for its weight (the horde's rule)
          if (fx) fx.hit(defChar.root.position.add(new Vector3(0, 1.2, 0)), atkChar.root.position, hitKindOf(key, special), special ? (mine ? '#ffd36b' : '#ff4d5e') : (mine ? myLoadout : foeLoadout()) === 'staff' ? '#e8c07a' : undefined);   // a staff's blow cracks pale wood-gold, a fist's is the plain spark else EffectsKit.burst(ctx.scene, defChar.root.position.add(new Vector3(0, 1.2, 0)), special ? 'glitch' : 'sparks');
          if (special) dragonBeat(mine);   // the DRAGON lands: a grade swing, speed lines, one negative frame
          if (sup) sups?.land(sup, mine);   // lane/combat-hud: the tier's beat (the DRAGON's included: grade, lines, impact frame, the cut's blow)
          beatHit(!mine, mine && move?.slam ? 'finisher' : mine && move?.launch ? 'heavy' : special ? 'finisher' : WEIGHT_OF[key]);
          if (mine && move?.launch) { foeLaunchedSec = LAUNCH_AIR_SEC; console.info('[MC-STORM] LAUNCHED — air string open'); } else if (mine && move?.air && !move.slam) foeLaunchedSec = Math.max(foeLaunchedSec, 0.5); else if (mine && move?.slam) foeLaunchedSec = 0;   // STORM   // the DRAGON launches (knockdown → floor → get up)
          // THE SAME ROUTES AS KARATE VS. A combo was a counter here too, so jab-jab-jab and jab-kick-heavy
          // were worth the same. Matched on the TAIL of the landed strikes; a quick body holds the window
          // open longer (cancelWindowSec), which is what the quickness rating buys.
          const landed = mine ? myLanded : foeLanded;
          const ratings = mine ? myRatings : foeRatings;
          atkState.comboTimer = cancelWindowSec(ratings);
          landed.push(key as RouteStrike);
          if (landed.length > 6) landed.shift();
          const route = routeFor(landed, ratings);
          const hud: Record<string, HudValue> = mine
            ? { foeHp: defState.hp, chi: Math.round(atkState.chi) }
            : { hp: defState.hp, foeChi: Math.round(atkState.chi) };
          let said = '';   // IMPROVE (2026-10-06): the banner goes through the one slot
          if (route) {
            const bonus = Math.max(1, Math.round(atk.dmg * (route.payoff - 1) * damageScale(ratings)));
            defState.hp = Math.max(0, defState.hp - bonus);
            const shake = routeShake(route.fx);
            ctx.juice.hitStop(routeHitStopMs(route.fx));
            ctx.juice.shake(shake.amp, shake.ms);
            ctx.feel?.impact?.(route.fx === 3 ? 0.7 : 0.45);
            // a completed ROUTE is the mode's signature play -- it is what earns ON FIRE here
            if (mine) ctx.momentum.report({ kind: 'chain', weight: route.fx === 3 ? 26 : 14 });
            if (fx) fx.hit(defChar.root.position.add(new Vector3(0, 1.3, 0)), atkChar.root.position, route.fx === 3 ? 'special' : 'heavy'); else EffectsKit.burst(ctx.scene, defChar.root.position.add(new Vector3(0, 1.3, 0)), route.fx === 3 ? 'glitch' : 'sparks');
            SoundKit.play('impact', { pitch: route.fx === 3 ? 0.72 : 0.9, volume: 0.65 });
            if (route.ender !== 'stun') beatHit(!mine, 'finisher');
            landed.length = 0;
            if (mine) hud.foeHp = defState.hp; else hud.hp = defState.hp;
            said = mine ? `${route.label}!` : `RIVAL ${route.label}!`;
            console.info(`[MC-ROUTE] ${route.label} fx${route.fx} bonus ${bonus} mine ${mine}`);
          } else if (atkState.combo >= 2) {
            said = mine ? `COMBO x${atkState.combo}` : `RIVAL COMBO x${atkState.combo}`;
          } else if (counterBanner) said = 'COUNTER!';
          ctx.setHud(hud);
          if (said) banner(ctx, said, route ? 0.9 : 0.7);
          // knockback resolves BEFORE the KO check — the edge is always live
          knockback(ctx, defChar, atkChar.root.position, atk.knockback, () => {
            if (offRing(defChar.root.position)) { ringOut(ctx, defChar === player); return; }
            if (defState.hp <= 0) endRound(ctx, mine);
          });
          break;
        }
      }
    };
    // IMPROVE (2026-10-06): my beat on MY clock (Focus's hero scale, the slow-mo, hit-stop, a pause), as the rival's is on his
    if (mine) meTimers.after(hitDelay / 1000, () => onHitBeat()); else foeTimers.after(atk.startupMs / 1000, () => onHitBeat());
  }

  /** P7: the rival's hit on a BODY player, resolved at its impact against the body's state then (see KarateVSMode). A slip's
   *  lateral travel also makes a vertical read 'stepped' (the line grammar). */
  function bodyOutcome(atk: AttackDef, dist: number, impactAt: number, lateral: number): ReturnType<typeof resolveStrike> {
    const bd = bodyDefenseAt(ledger, impactAt);
    if (bd.d === 'evaded' && dist <= atk.range && meState.controllable) {
      const r = dodgeReward(Math.max(0, (impactAt - bd.evadeOnset!) / 1000));
      if (r.perfect) { meCounter = r.counterSec; focus.gain(FOCUS.dodgeGain); ctx0.juice.slowMo(0.45, Math.round(r.slowMoSec * 1000)); banner(ctx0, 'PERFECT DODGE', 0.6); }
      console.info('[MC-DEF] body slip — whiff');
      return atk.line === 'vertical' && lateral > STEP_EVADE_M ? 'stepped' : 'whiff';
    }
    // (the pad's block counts too, as it stood AT the impact — see KarateVSMode)
    const held = meState.blockHeld, press = meState.lastBlockPressMs, padPress = padBlock.pressWithin(impactAt, PARRY_WINDOW_MS);
    meState.blockHeld = bd.d === 'blocked' || padBlock.heldAt(impactAt);
    meState.lastBlockPressMs = bd.d === 'parried' || bd.d === 'guardImpact' ? impactAt : padPress ?? -1e9;
    const out = resolveStrike(atk, dist, meState, impactAt, lateral, BODY_PARRY_WINDOW_MS);
    meState.blockHeld = out === 'guardBreak' ? false : held;
    meState.lastBlockPressMs = press;
    console.info(`[MC-DEF] body ${bd.d} → ${out} (${Math.round(now() - impactAt)} ms late)`);
    return out;
  }

  /** P7: the ledger follows the body's own guard, per packet and per frame (see KarateVSMode). */
  function bodyLedgerFrame(view: BodyView, t: number): void {
    const g = ledger.frame(view, t, deferred.oldest);
    if (g === 'down' && bodyGuard) { bodyGuard = false; if (!padBlock.held) meState.releaseBlock(); }
    else if (ledger.guardUp && !bodyGuard && phase === 'fighting' && !falling && meState.controllable) { drive.body(t); bodyGuard = true; meState.blockHeld = true; }
  }

  /** P7: one fight-read event from the body — taken only in the fight (the loadout never starts a round from the body: its
   *  A / B / Y are the pad's), silently refused otherwise. */

  function onBodyEvent(ctx: ModeContext, ev: BodyEvent, view: BodyView): boolean {
    const t = now();
    bodyLedgerFrame(view, t);
    if (phase !== 'fighting' || falling) return false;
    if (ev.kind !== 'blow' && ev.kind !== 'legKick' && ev.kind !== 'guard' && ev.kind !== 'evade' && ev.kind !== 'fightStep') return false;
    const it: BodyFightIntent | null = bodyDriver.intent(ev, view, t);
    if (!it) return false;
    if (it.kind === 'guard') ledger.guard(it);
    if (!meState.controllable) return false;
    drive.body(t);
    switch (it.kind) {
      case 'guard':
        if (it.up) { meState.blockHeld = true; if (it.raise) meState.lastBlockPressMs = it.onsetPage; } else if (!padBlock.held) meState.releaseBlock();
        bodyGuard = it.up;
        console.info(`[MC-BODY] guard ${it.up ? (it.raise ? 'raise' : 'up') : 'down'}`);
        return true;
      case 'strike':
        swing(ctx, true, TOKEN_KEY[it.token], { move: MOVES[it.move], onsetPage: it.onsetPage, body: it.body });
        return true;
      case 'evade': {
        const r = ctx.camDirector.rightFlat();
        const d = it.side === null ? Vector3.Zero() : r.scale(it.side === 'L' ? -1 : 1);
        if (!meEvade.slip(d.x, d.z)) return false;   // (the i-frames only with the slip itself: see KarateVSMode)
        ledger.evade(it);
        console.info(`[MC-BODY] ${it.form}${it.side ?? ''}`);
        return true;
      }
      case 'step': {
        const sp = stepSpace(it.dir);
        const to = rival.root.position.subtract(player.root.position); to.y = 0;
        const along = to.lengthSquared() > 1e-4 ? to.normalize() : ctx.camDirector.forwardFlat();
        const v = along.scale(sp.along).addInPlace(ctx.camDirector.rightFlat().scale(-sp.across));
        bodyShift = { v: v.scale(1 / 0.25), left: 0.25 };
        console.info(`[MC-BODY] step ${it.dir}`);
        return true;
      }
    }
  }

  function endRound(ctx: ModeContext, playerWon: boolean, wasRingOut = false): void {
    if (phase !== 'fighting') return;
    setPhase('roundOver');
    if (playerWon) myWins++; else foeWins++;
    // THE RIVAL FEELS THE SCOREBOARD NOW. Its difficulty was fixed at construction, so it fought a decider
    // exactly the way it fought round one -- the constant-opponent problem RivalNerve solved for the dunk
    // contest and nowhere else in the game. Nerve keeps the invariant: pressing when behind is paid for in
    // errors, so losing a round is never strictly better than winning one.
    // (IMPROVE 2026-10-06: NERVE is applied at ROUND START now, on the brain the round is fought with — applyLoadouts)
    SoundKit.play(playerWon ? 'crowdCheer' : 'crowdGroan');
    if (playerWon) roundWinBeat(ctx);
    endStrike(true); endStrike(false);
    if (!wasRingOut) animOf(!playerWon).out = true;                  // KO: knockdown, then the floor until the loadout (a ring-out victim is already falling)
    animOf(playerWon).celebrateUntil = now() + CELEBRATE_SEC * 1000;
    if (playerWon && wasRingOut) ringOutWins++;   // IMPROVE (2026-10-06): the result pays it (#13)
    // WAVE 3: what ended the round — a ring-out, a blow (the loser at 0 HP), a fire pit or the bell — and whether it was the match's last (it goes to the end card)
    koCue.arm({ kind: wasRingOut ? 'ringout' : burnedKo ? 'hazard' : (playerWon ? foeState.hp : meState.hp) <= 0 ? 'ko' : 'time', decidesMatch: myWins >= ROUNDS_TO_WIN || foeWins >= ROUNDS_TO_WIN, victim: playerWon ? 1 : 0 }, motionPolicy().reduced);
    burnedKo = false;
    // the parry slow-mo ends with the round (IMPROVE 2026-10-06: it now slows the rigs too, so it must not outlive the fight)
    slowmoSec = 0; applyTimeScales();
    ctx.setHud({ wins: myWins, foeWins });
    // IMPROVE (2026-10-06): a ring-out's own call was overwritten by this banner on the same frame — it is part of it now
    banner(ctx, wasRingOut
      ? (playerWon ? `RING OUT! — ROUND ${round} — YOU` : `RING OUT — YOU FELL! — ROUND ${round} — RIVAL`)
      : (playerWon ? `ROUND ${round} — YOU` : `ROUND ${round} — RIVAL`), Infinity);
    // the next beat is afterRound(), ROUND_OVER_SEC later on the game clock (update())
  }

  /** IMPROVE (2026-10-06): the round-over beat's end — the match result, or the next round's loadout. Was a setTimeout. */
  function afterRound(ctx: ModeContext): void {
    bannerSlot.clear(); ctx.setHud({ banner: '' });
    if (myWins >= ROUNDS_TO_WIN || foeWins >= ROUNDS_TO_WIN) {
      setPhase('matchOver');
      const won = myWins > foeWins;
      SoundKit.play('whistle');
      if (won) { matchPunch(ctx); EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 2, 0)), 'confetti'); }
      // IMPROVE (2026-10-06): the result is myWins * 100 - foeWins * 40 as before, plus a ring-out bonus per round won by one
      // (core/MixedScore; lib/arena-score-integrity imports its maximum)
      ctx.end(won ? 'MATCH_WON' : 'MATCH_LOST', mixedScore({ myWins, foeWins, ringOutWins }), { rounds: round, foeWins, ringOutWins });
      return;
    }
    round++;
    enterLoadout(ctx);
  }

  function enterLoadout(ctx: ModeContext): void {
    koCue.cancel();
    // recover any fallen fighter before the next round (untrack first so
    // re-tracking never duplicates a groundLock entry)
    falling = false;
    fallVictim = null; fallBody = null;
    ctx.heroRef.current = player.root;
    player.root.position.set(0, 0, 2.2);
    rival.root.position.set(0, 0, -2.2);
    ctx.groundLock?.untrack(player.root);
    ctx.groundLock?.untrack(rival.root);
    ctx.groundLock?.track(player.root, player.skeleton);
    ctx.groundLock?.track(rival.root, rival.skeleton);
    resetAnim(meAnim); resetAnim(foeAnim);
    setPhase('loadout');
    showLoadoutProps();   // IMPROVE (2026-10-06): the pick is SEEN on both fighters while it is made (#12)
    bannerSlot.clear();
    ctx.setHud({ banner: '', loadout: LOADOUT_LABEL[myLoadout], hint: LOADOUT_HINT });
  }

  function startRound(ctx: ModeContext): void {
    sups?.newRound();   // lane/combat-hud: one ultimate each, per round
    // COMBAT DIFFICULTY (2026-10-06): the rival's POWER for the pick (hp, damage, guard — FightCore.rivalPower), on before
    // resetRound fills the HP. Mixed keeps the brain's sidestep: this is the one mode whose line grammar it answers.
    foePower = rivalPower(RIVAL_POWER_BASE.mixedcombat * RIVAL_POWER_BY_LOADOUT[myLoadout], runTier());   // the pick's matchup (mixedRules)
    applyRivalPower(foeState, foePower);
    meState.resetRound(); foeState.resetRound(); book.reset(); xBtn.reset(); padBlock.reset(); queuedKey = null; meDash = null; meDashIframeSec = 0; meDashUntil = 0; foeLaunchedSec = 0; rival.root.position.y = 0;   // STORM
    deferred.clear(); ledger.reset(); bodyShift = null; lastRollSec = -1e9;   // P7
    meTimers.clear(); foeTimers.clear(); meCounter = 0;   // IMPROVE (2026-10-06): no beat or counter window from the last round
    applyLoadouts(ctx);
    player.root.rotation.y = Math.atan2(rival.root.position.x - player.root.position.x, rival.root.position.z - player.root.position.z);
    rival.root.rotation.y = wrapYaw(player.root.rotation.y + Math.PI);   // a ROUND START is a cut, not a turn
    striking = false; foeStriking = false; slowmoSec = 0; falling = false; applyTimeScales();
    setPhase('fighting');
    guardHud = 100; foeGuardHud = 100; edgeHud = null; dragonHud = meState.chi >= CHI_MAX;   // IMPROVE (2026-10-06): the trickle's memos
    ctx.setHud({
      hp: meState.hp, foeHp: foeState.hp, foeHpMax: foeState.maxHp, guard: 100, foeGuard: 100,   // lane/combat-hud: foeHpMax, the rival's powered body (the shared bars scale to it)
      chi: Math.round(meState.chi), foeChi: Math.round(foeState.chi),
      round: `${round}`, wins: myWins, foeWins, loadout: LOADOUT_LABEL[myLoadout], edge: null, dragonReady: dragonHud,
      hint: MIXED_HINT,
    });
  }

  return {
    modeId: 'mixedcombat', mood: 'goldenHour', camPreset: 'fight',
    replay: true,   // WAVE 3: KO and ring-out replays, from [player, rival]
    replayCast: () => ({ bodies: [player.root, rival.root] }),
    // MOVEMENT PLAY P7: the body's own strikes, guard, slips and steps — this settles P3 decision 5 (bodyFightFlags)
    ...(BODY_FIGHT.mixedcombat ? { body: { claims: FIGHT_CLAIMS, lines: FIGHT_CARD_LINES }, onBody: onBodyEvent } : {}),

    async load(ctx: ModeContext) {
      arena = readCombatArena('mixedcombat');
      console.info(`[ARENA] mixedcombat · ${describeArena(arena)}`);
      modeVenue?.dispose(); modeVenue = mountVenue(ctx, 'karate_h2h', { keepGameplayCamera: true, arena });
      arenaHandle?.dispose(); arenaHandle = buildArena(ctx.scene, arena);
      fx?.dispose(); fx = mountCombatFx(ctx.scene); pres?.dispose(); pres = mountPresentation(ctx.scene, ctx.lights?.pipeline);
      sups?.dispose(); sups = combatUltimatesOn('mixedcombat') ? mountSuperDirector({ mode: 'mixedcombat', scene: ctx.scene, camera: ctx.camera, pres, juice: ctx.juice }) : null;   // lane/combat-hud
      player = await CharacterLibrary.spawn(ctx.scene, CFG.heroUrl, {
        position: new Vector3(0, 0, 2.2), yawRad: Math.PI, startClip: IDLE_CLIP,   // BIOMECH-WAVE2 G1/G3: spawned facing each other (the round start used to snap both bodies 180°)
      });
      ring?.dispose(); ring = mountPlayerRing(ctx.scene, player.root, { color: '#38bdf8', icon: readPlayerIcon() });   // PLAYER RING: the guard gauge at the feet, the creator glyph beside it
      neverBindPose(player.animator, IDLE_CLIP);
      installSafePlay(player.animator, 'mixedcombat-player');
      ctx.groundLock?.track(player.root, player.skeleton);

      rival = await CharacterLibrary.spawn(ctx.scene, CFG.heroUrl, {
        position: new Vector3(0, 0, -2.2), yawRad: 0, tint: '#1e3a8b', startClip: IDLE_CLIP,
      });
      neverBindPose(rival.animator, IDLE_CLIP);
      installSafePlay(rival.animator, 'mixedcombat-rival');
      ctx.groundLock?.track(rival.root, rival.skeleton);
      meAnim = newFighterAnim(new CombatAnimTree(player.animator));
      applyInertialBlend(player.animator, 'measured');   // SWITCH-ON: on by default here (anim.inertialModesOn; 0 = linear, as before)   // GAMEPLAY-CLEAN P2 #2: AF-1 inertial transitions behind anim.inertial (default off: linear, unchanged)
      applyInertialBlend(rival.animator, 'measured');   // ANIM-WIRING (2026-12-28): the opponent's clip changes blend as the hero's do (same switch); on the linear blend a guard to a guard step turned a forearm about 100 degrees in one frame
      foeAnim = newFighterAnim(new CombatAnimTree(rival.animator));
      meAnim.tree.onSettle = (st) => { if (st.startsWith('strike_')) endStrike(true); };
      // phase 6 seam: when does the rival's swing land? (−1 = nothing in flight) — the probe's perfect-dodge / parry driver reads it
      (ctx.scene.metadata ??= {}).fight = { landsIn: () => threatLandsIn(Vector3.Distance(player.root.position, rival.root.position), lastFoeRange, foeImpactAt === null ? null : (foeImpactAt - now()) / 1000), foe: () => ({ dx: rival.root.position.x - player.root.position.x, dz: rival.root.position.z - player.root.position.z }) };   // lane/fight-perf: + foe (read-only, the grade rig's fight bot steers by it)
      foeAnim.tree.onSettle = (st) => { if (st.startsWith('strike_')) endStrike(false); };
      mePosture?.dispose(); foePosture?.dispose();
      mePosture = mountPostureLayer(ctx.scene, player.skeleton, player.root, () => feedFor(meBio, () => rival, meMotion, 1 - meState.guard / GUARD_MAX), 'MC-PP');
      foePosture = mountPostureLayer(ctx.scene, rival.skeleton, rival.root, () => feedFor(foeBio, () => player, foeMotion, 1 - foeState.guard / GUARD_MAX), 'MC-PP-FOE');
      if (process.env.NODE_ENV === 'development') {
        const dev = (window as unknown as { __FEL_DEV__?: { combatPosture?: unknown } }).__FEL_DEV__;
        if (dev) dev.combatPosture = { me: () => mePosture?.layer.get() ?? null, foe: () => foePosture?.layer.get() ?? null, bio: () => ({ me: { ...meBio }, foe: { ...foeBio } }), aim: () => { const a = chestOf(rival); return { x: a.x, y: a.y, z: a.z }; } };   // BIOMECH-WAVE2 probes
      }

      meState = new FighterState(100);
      foeState = new FighterState(100);
      koCue.reset(); burnedKo = false; round = 1; myWins = 0; foeWins = 0; ringOutWins = 0; matchLatch = false; heavyAt = 0;
      // IMPROVE (2026-10-06): the start-up pick seeds the loadout here (and once more on the first frame of play)
      myLoadout = startPick(); startPickSeeded = false;
      clock = 0; meTimers.clear(); foeTimers.clear(); bannerSlot.clear(); fallBody = null; knock.clear();
      // IMPROVE (2026-10-06): both staffs made ONCE, hidden until a loadout puts one in a hand (#12, #16)
      myStaff?.dispose(); foeStaff?.dispose();
      myStaff = makeStaff(ctx, player, 'mc_staff_me'); foeStaff = makeStaff(ctx, rival, 'mc_staff_foe');
      // VISUAL PASS: a staff streaks while it swings (the player's blue, the rival's red); drawn only for the fighter carrying it
      myTrail?.dispose(); foeTrail?.dispose();
      myTrail = myStaff ? mountWeaponTrail(ctx.scene, myStaff as never, 'staff', '#5ad1ff', 0.95) : null;
      foeTrail = foeStaff ? mountWeaponTrail(ctx.scene, foeStaff as never, 'staff', '#ff6b7a', 0.95) : null;
      // lane/fight-perf (perf.fightPhoneSet): the staffs and their trails are shadow movers from the start (hidden at the bake, their first
      // showing re-baked the phone map in one frame)
      markFightersMovers(ctx.scene, [myStaff, foeStaff, ctx.scene.getMeshByName('mc_staff_me_trail'), ctx.scene.getMeshByName('mc_staff_foe_trail')]);
      myLanded = []; foeLanded = [];
      // lane/fight-perf: the Performance Grade's live tally (the end stats' shape plus the perf… counts); dropped in dispose
      resetFightTally(perfT, now());
      perfDrop?.(); perfDrop = perfLiveSource('mixedcombat', () => ({ rounds: round, foeWins, ringOutWins, ...fightTallyStats(perfT, now()), perfScore: myWins, perfOpp: foeWins }));
      (ctx.scene.metadata ??= {}).perfTally = () => perfLiveSnapshot('mixedcombat');   // lane/fight-perf: the phone rig reads the played run's tally
      myRatings = ratingsForBand(ctx.prqBand);   // IMPROVE (2026-10-06): the PRQ band earns the vocabulary (a guest = the baseline); `?fight=` overrides
      if (typeof window !== 'undefined') {
        const v = Number(new URLSearchParams(window.location.search).get('fight'));
        if (Number.isFinite(v) && v > 0) {
          myRatings = ratingsFrom({ agility: v, speed: v, flexibility: v, power: v, strength: v, mental: v });
          console.info(`[MC-STYLE] ratings quickness ${myRatings.quickness.toFixed(0)} force ${myRatings.force.toFixed(0)} (override)`);
        }
      }
      applyLoadouts(ctx);

      SoundKit.startAmbient('dojo');
      EffectsKit.ambient(ctx.scene, 'park');
      setBatchDrop?.(); setBatchDrop = mountFightSetBatcher(ctx.scene);   // lane/fight-perf (perf.fightPhoneSet)
      markFightersMovers(ctx.scene, [player?.root, rival?.root]);   // lane/fight-perf (perf.fightPhoneSet): their bits never re-bake the phone shadow map
      // L4 — a pit fight is WATCHED. A ring of onlookers on the apron,
      // outside the braziers, answering the big moments.
      // IMPROVE (2026-10-06): the ring is combat/arenas crowdRing — the same radius + 4.2 (max half-extent on a box), never
      // nearer a box's corner than CROWD_CORNER_CLEAR, and the same fourteen spots (phase π/2 is the old cos/sin ring)
      // IMPROVE (2026-10-06): a phone gets PHONE_ONLOOKERS of them (every fourth spot) — each is a full animated rig (~6 draws
      // and a skeleton); a desktop keeps the seven Onlookers spreads over the fourteen spots
      gallery = new Onlookers(ctx.scene, onlookerSpots(crowdRing(arena, CROWD_GAP.mixedcombat, 14, CROWD_PHASE.mixedcombat), ctx.scene.metadata?.felTier === 'mobile').map((p) => new Vector3(p.x, 0, p.z)),
        undefined, undefined, fightPhonePlain(ctx.scene) ? { plain: true } : {});   // lane/fight-perf (perf.fightPhonePlain): the phone's onlookers plain, a look cut
      ctx.heroRef.current = player.root;
      ctx.objectiveRef.current = rival.root.position;
      ctx.camDirector.snapTo(player.root.position, rival.root.position);
      assertSpawned(ctx.scene, { hero: player.root, minWorldMeshes: 5, modeId: 'mixedcombat' });

      enterLoadout(ctx);
    },

    onInput(ctx: ModeContext, e: FelInput) {
      ctx0 = ctx;   // bug sweep 2026-10-14: stickDirToFoe reads ctx0.camDirector, and update() is what used to set it — a stick push and an attack in the first playing frame, before any update(), threw
      SoundKit.unlock();
      if (e.t === 'button' && sups?.swallow(e.pressed)) return;   // lane/combat-hud: a press skips a playing stinger
      if (e.t === 'stick' && e.side === 'L') { stickX = e.x; stickY = e.y; }
      // P7: who is driving — a real press or push is the pad's
      if (e.src !== 'body' && ((e.t === 'button' && e.pressed) || (e.t === 'stick' && Math.hypot(e.x, e.y) > 0.35))) drive.pad(now());
      if (e.t === 'trigger' && e.side === 'R') focusHeld = e.value > 0.35;   // MATRIX FOCUS
      if (e.t === 'stick' && e.side === 'R') { lookX = e.x; lookY = e.y; }   // MODE-STICK-FACE: R stick → the director's look orbit

      if (phase === 'loadout') {
        if (e.t === 'dpad' && e.pressed) {
          startPickSeeded = true;   // IMPROVE (2026-10-06): a pick made here is never overwritten by the start-up screen's
          setLoadout(ctx, e.dir === 'down' ? 'staff' : 'fists');
          SoundKit.play('uiTick');
        }
        // Controller Link phones send d-pad as left-stick ('move' idiom), so
        // the loadout pick has to live on the stick too or phone players are
        // locked into fists forever. Stick DOWN ≡ d-pad DOWN (staff): the
        // bus maps S to +1 and W to −1.
        if (e.t === 'stick' && e.side === 'L' && Math.abs(e.y) > 0.6) {
          const pick: Loadout = e.y > 0 ? 'staff' : 'fists';
          startPickSeeded = true;
          if (pick !== myLoadout) {
            setLoadout(ctx, pick);
            SoundKit.play('uiTick');
          }
        }
        if (e.t === 'button' && e.pressed && (e.btn === 'A' || e.btn === 'B' || e.btn === 'Y')) {
          SoundKit.play('powerUp', { pitch: 1.3, volume: 0.3 });
          startRound(ctx);
        }
        return;
      }

      if (phase !== 'fighting' || !meState.controllable || falling) return;
      if (e.t === 'button' && e.pressed) {
        if (e.btn === 'A') swing(ctx, true, 'jab');
        if (e.btn === 'B') swing(ctx, true, 'kick');
        if (e.btn === 'Y') swing(ctx, true, 'heavy');
        if (e.btn === 'X') {
          xBtn.press(now() / 1000);   // STORM: the tap clock
          meState.pressBlock(now());   // the tree shows the block (blockHeld → block_hold)
          padBlock.press(now());   // P7
          // SCORECARD CONTROLS (2026-09-15): the guard going up moved a pose and nothing else — 4 of 10 X presses had no
          // answer a player could see or hear. It is heard, the way the duel's guard is.
          SoundKit.play('uiTick', { pitch: 1.35, volume: 0.22 });
        }
        // L1 ROLLS, R1 JUMPS -- the four faces are spoken for. A neutral stick rolls BACKWARDS: the panic
        // input should be the defensive one.
        //
        // AND A ROLL CAN RING YOU OUT. This mode's whole shape is a raised octagon, so the roll is checked
        // against the SAME `offRing` the walk is, not exempted from it. That is the point rather than a
        // hazard: 3.2 m of committed travel inside a 6.2 m ring means a panicked roll near the edge kills
        // you, which is exactly the tension a ring-out mode is for.
        if (e.btn === 'L1' && wallRun) wallKickOff(ctx);   // MATRIX: the kick off the wall
        else if (e.btn === 'L1' && meState.controllable && focus.active && !wallKick && phase === 'fighting' && tryWallRun(ctx)) { /* MATRIX: up onto the wall */ }
        else if (e.btn === 'L1' && meState.controllable && !wallKick) {
          // IMPROVE (2026-10-06): the neutral roll goes AWAY from the rival, as the note above says (#8). It rolled along the
          // camera's forward, and the fight camera looks at the rival from behind the player: that was INTO him.
          const dir = Math.hypot(stickX, stickY) > 0.2
            ? ctx.camDirector.forwardFlat().scale(-stickY).addInPlace(ctx.camDirector.rightFlat().scale(stickX))
            : neutralRollDir(player.root.position, rival.root.position, ctx.camDirector.forwardFlat());
          if (meEvade.roll(dir.x, dir.z)) {
            const secRaw = foeImpactAt === null ? null : (foeImpactAt - now()) / 1000;
            const secGate = threatLandsIn(Vector3.Distance(player.root.position, rival.root.position), lastFoeRange, secRaw);
            const secTo = secGate < 0 ? null : secGate;
            const r = dodgeReward(secTo);
            if (r.perfect) {
              focus.gain(FOCUS.dodgeGain);   // MATRIX: a read refills Focus
              meCounter = r.counterSec;
              ctx.juice.slowMo(0.45, Math.round(r.slowMoSec * 1000));
              ctx.feel?.impact?.(0.3);
              ctx.momentum.report({ kind: 'near_miss', weight: 14 });
              SoundKit.play('powerUp', { volume: 0.5, pitch: 1.3 });
              banner(ctx, r.label ?? '', 0.8);
            } else {
              SoundKit.play('whoosh', { pitch: 1.2, volume: 0.35 });
            }
          }
        }
        if (e.btn === 'R1' && meState.controllable) {
          if (meEvade.jump()) SoundKit.play('whoosh', { pitch: 0.9, volume: 0.3 });
        }
      }
      if (e.t === 'button' && !e.pressed && e.btn === 'X') { padBlock.release(now()); if (!bodyGuard) meState.releaseBlock(); const g = xBtn.release(now() / 1000); if (g === 'tap' || g === 'double') tryDash(ctx, g === 'double'); }   // STORM (P7: a body guard still up keeps the block)
    },

    update(ctx: ModeContext, dt: number) {
      ctx0 = ctx;
      if (sups?.hold(dt)) return;   // lane/combat-hud: an ultimate's clip stinger holds the fight (combat.clipStingers; never at 0)
      sups?.step(dt);
      clock += dt;   // IMPROVE (2026-10-06): the mode's clock (banners, the round-over beat)
      { const b = bannerSlot.tick(clock); if (b !== null) ctx.setHud({ banner: b }); }
      { const bv = ctx.body?.(); if (bv) bodyLedgerFrame(bv, now()); deferred.flush(ledger, now()); }   // P7: the body's deferred hits
      phaseSec += dt;
      gallery?.update(dt);
      fx?.tick(dt); arenaHandle?.tick(dt);   // VISUAL PASS: the hit FX and the arena's flames / flicker run in every phase (the arena ticked only in the fight)
      myTrail?.driveSwinging(dt, striking && myLoadout === 'staff'); foeTrail?.driveSwinging(dt, foeStriking && foeLoadout() === 'staff');   // VISUAL PASS: the staff's streak
      // IMPROVE (2026-10-06): the start-up screen's pick, once more on the first frame of play (it is offered on the READY
      // screen after load) — unless a pick was already made in the loadout phase
      if (!startPickSeeded) { startPickSeeded = true; if (phase === 'loadout' && round === 1) setLoadout(ctx, startPick()); }
      // IMPROVE (2026-10-06): a ring-out victim drops on the game clock (#9) — 8.4 m/s whatever the screen's refresh rate
      if (fallBody) { const f = fallStep(fallBody.root.position.y, dt); fallBody.root.position.y = f.y; if (!f.falling) fallBody = null; }
      // IMPROVE (2026-10-06): the round-over beat on the game clock (it was a 2400 ms setTimeout)
      if (phase === 'roundOver' && phaseSec >= ROUND_OVER_SEC) { afterRound(ctx); return; }
      if (phase === 'roundOver') { const plan = koCue.step(dt); if (plan) playKoReplay(ctx, plan); }   // WAVE 3: the replay, a beat after the fall (the ring-out's drop is on the recording by then)
      if (phaseSec > BUDGET_SEC[phase]) {
        console.warn(`[FEL-WATCHDOG] mixedcombat stuck in "${phase}" — auto-advancing`);
        if (phase === 'fighting') endRound(ctx, meState.hp >= foeState.hp);
        else if (phase === 'loadout') startRound(ctx);
        else if (phase === 'roundOver') afterRound(ctx);
        return;
      }
      if (phase !== 'fighting' || falling) {
        // During a ring-out fall the camera must NOT chase the body into the
        // pit: below the platform the ring's own wall boxes in every probe
        // azimuth, and the falling hero slides off the bottom of the frame
        // (both measured as FEL-FRAME findings). Hold on the SURVIVOR at ring
        // level, looking at the edge the victim went over.
        const onTheRing = (fallVictim === 'me' ? rival : player).root.position;
        const wentOver = fallCamS.copyFrom((fallVictim === 'me' ? player : rival).root.position);   // IMPROVE (2026-10-06): scratch, not a clone a frame
        wentOver.y = Math.max(0, wentOver.y);
        ctx.camDirector.update(onTheRing, ZERO as Vector3, wentOver);
        knock.tick(dt);   // IMPROVE (2026-10-06): a KO's slide still finishes between rounds
        animate(dt, 0, 0);   // the trees still run: the victim falls / the loser holds the floor / the winner celebrates
        return;
      }

      // scoped slow-mo (parry payoff) — scales this mode's clock, and (IMPROVE 2026-10-06) both rigs' clocks
      slowmoSec = Math.max(0, slowmoSec - dt);
      const sdt = slowmoSec > 0 ? dt * SLOWMO_SCALE : dt;
      // MATRIX FOCUS: the trigger holds bullet time — the rival on the room's clock, me on mine (a clock per rig)
      const wasFocus = focus.active;
      if (focusHeld && !focus.active) { if (focus.start()) onFocusStart(ctx); } else if (!focusHeld && focus.active) focus.stop();
      if (focus.tick(dt)) onFocusEnd(ctx, true); else if (wasFocus && !focus.active) onFocusEnd(ctx, false);
      if (wasFocus !== focus.active || slowmoOn !== slowmoSec > 0) applyTimeScales();
      { const fv = Math.round(focus.value); if (fv !== focusHud || focus.active !== focusHudOn) { focusHud = fv; focusHudOn = focus.active; ctx.setHud({ focus: fv, focusOn: focus.active }); } }
      const sdtRoom = sdt * focus.worldScale, sdtHero = sdt * focus.heroScale;
      knock.tick(sdtRoom);   // IMPROVE (2026-10-06): knockback on the room clock
      meTimers.tick(sdtHero); foeTimers.tick(sdtRoom);   // IMPROVE (2026-10-06): both fighters' hit beats on the game clock
      if (phase !== 'fighting' || falling) { fx?.clearAuras(); animate(dt, 0, 0); return; }   // a beat just ended the round
      meState.tick(sdtHero); foeState.tick(sdtRoom);
      if (fx) { fx.aura('me', player.root, auraLevel(meState.chi, CHI_MAX), '#ffd36b'); fx.aura('foe', rival.root, auraLevel(foeState.chi, CHI_MAX), '#ff4d5e'); }   // VISUAL PASS: the full-chi aura (DRAGON ready)
      // a route must not complete across two unrelated exchanges
      if (meState.combo === 0 && myLanded.length) myLanded = [];
      if (foeState.combo === 0 && foeLanded.length) foeLanded = [];

      // player 8-way movement — NO clamp: walking off the edge is a real
      // (terrible) option, which is what makes edge pressure meaningful.
      // MODE-STICK-FACE (2026-09-07): CAMERA-relative — up = the camera's flat forward (the rival, whom the fight camera
      // looks at from behind the player), right = screen right. The world-axis read walked up-stick AWAY from the rival
      // (Δscreen −3.4 m toward the camera) and mirrored X whenever the camera had swung. No axis is flipped.
      // IMPROVE (2026-10-06): into scratch vectors (#19) — the stick velocity and the dash's were new Vector3s every frame
      // (forwardFlat / rightFlat still allocate inside CameraDirector, which is not this mode's file)
      const cf = ctx.camDirector.forwardFlat(), cr = ctx.camDirector.rightFlat();
      const moveVel = moveVelS.set((cf.x * -stickY + cr.x * stickX) * MOVE_SPEED, 0, (cf.z * -stickY + cr.z * stickX) * MOVE_SPEED);
      weighStep(moveVel, player.root.position, rival.root.position);   // backing off is slower than closing
      lastMyVel = meDash ? myDashVelS.copyFrom(meDash.dir).scaleInPlace(DASH.speed) : moveVel;   // FREE RUN
      const rollVel = meEvade.update(sdtHero); if (meEvade.rolling) lastRollSec = now() / 1000;
      meCounter = tickCounter(meCounter, sdtHero);
      let mySpeed01 = rollVel ? 0 : moveVel.length() / MOVE_SPEED;   // the INTENT, striking or not: a strike that runs out under a held stick settles straight into the guard step
      const pp = player.root.position;
      if (wallRun || wallKick || meDash || rollVel || !meState.controllable || striking || meState.blockHeld) myWalkVelS.setAll(0);   // MC75-2: a walk resumes from rest
      if (wallRun || wallKick) { /* MATRIX: the wall owns the body */ }
      else if (meDash) {   // STORM: the dash owns the body (and takes the ring check — a dash off the edge is a ring-out)
        if (meDash.homing) { const tx = rival.root.position.x - pp.x, tz = rival.root.position.z - pp.z, d = Math.hypot(tx, tz); if (d <= DASH.homingStopM) meDash.left = 0; else meDash.dir.set(tx / d, 0, tz / d); }
        const sp = (meDash.homing ? DASH.homingSpeed : DASH.speed) * sdtHero;
        pp.addInPlaceFromFloats(meDash.dir.x * sp, 0, meDash.dir.z * sp); arenaClamp(pp, arena);
        if (offRing(pp)) { ringOut(ctx, true); animate(dt, 0, 0); return; }
        meDash.left -= sdtHero; if (meDash.left <= 0) meDash = null;
        mySpeed01 = 1;
      } else if (rollVel) {
        // the roll owns the body AND takes the same ring check the walk does -- see the input branch
        pp.addInPlaceFromFloats(rollVel.x * sdtHero, rollVel.y * sdtHero, rollVel.z * sdtHero); arenaClamp(pp, arena);
        if (offRing(pp)) { ringOut(ctx, true); animate(dt, 0, 0); return; }
      } else if (meState.controllable && !striking && !meState.blockHeld) {
        rampFighterVel(myWalkVelS, moveVel, sdtHero);   // MC75-2: T7 start ramp / stop bleed in place of the one-frame write
        pp.addInPlaceFromFloats(myWalkVelS.x * sdtHero, 0, myWalkVelS.z * sdtHero); arenaClamp(pp, arena);
        if (offRing(pp)) { ringOut(ctx, true); animate(dt, 0, 0); return; }
      }
      // P7 AUTO-SPACING: a body player has no stick — a strike out of range closes a little, a step in / out / across moves
      // the fighter; a stick past its dead zone always wins (and the ring edge still rings him out)
      if (bodyShift) {
        if (Math.hypot(stickX, stickY) > 0.35 || !meState.controllable) bodyShift = null;
        else {
          const step = Math.min(sdtHero, bodyShift.left); pp.addInPlaceFromFloats(bodyShift.v.x * step, bodyShift.v.y * step, bodyShift.v.z * step); arenaClamp(pp, arena);
          bodyShift.left -= step; if (bodyShift.left <= 0) bodyShift = null;
          if (offRing(pp)) { bodyShift = null; ringOut(ctx, true); animate(dt, 0, 0); return; }
        }
      }
      if (!tickMatrix(ctx, sdtHero)) player.root.position.y = meEvade.height;   // the arc is EvadeMoves'; nothing here integrates gravity — unless the wall run / kick owns the body (MATRIX)
      if (arena.hazards.length) tickHazards(ctx, sdtRoom);
      if (phase !== 'fighting' || falling) { animate(dt, 0, 0); return; }   // IMPROVE (2026-10-06): a wall kick or the fire just ended the round

      ring?.set(meState.guard / GUARD_MAX);   // PLAYER RING: the guard gauge
      meDashIframeSec = Math.max(0, meDashIframeSec - sdtHero);   // STORM ticks
      if (queuedKey) {   // STORM: the queued link fires at the cancel point (or the settle), and goes stale after 0.4 s
        const st = animOf(true).strike;
        if (meEvade.rolling) queuedKey.at = now();   // lane/fight-moves
        else if (now() - queuedKey.at > 400) queuedKey = null;
        else if (!striking || (st && st.cancelFrom !== undefined && now() >= st.cancelFrom)) { const k = queuedKey.key, b = queuedKey.body; queuedKey = null; swing(ctx, true, k, b); }
      }
      if (foeLaunchedSec > 0) { foeLaunchedSec = Math.max(0, foeLaunchedSec - sdtRoom); rival.root.position.y = launchHeight(1 - foeLaunchedSec / LAUNCH_AIR_SEC); if (foeLaunchedSec === 0) rival.root.position.y = 0; }
      // rival AI (its brain uses its own loadout's ranges); it never
      // voluntarily steps off — clamp ITS walk to the ring, so only
      // knockback can send it over
      // IMPROVE (2026-10-06): the rival reads my openings — a dash, a roll, my swing past its impact (its recovery)
      const meOpen = !!meDash || meEvade.rolling || (striking && myImpactAt !== null && now() > myImpactAt);
      const action = brain.decide(sdtRoom, rival.root.position, player.root.position, foeState, striking, meOpen);
      // IMPROVE (2026-10-06): the brain says block or parry; the press is stamped for it (a held block no longer parries a jab by accident)
      if (action.block && !foeState.blockHeld) foeState.pressBlock(guardPressMs(now(), action.guard, myImpactAt !== null ? myImpactAt - now() : null));
      if (!action.block && foeState.blockHeld) foeState.releaseBlock();
      // (the action is read in full before swing(): decide() rewrites one shared object)
      const amx = action.moveX, amy = action.moveY;
      if (action.attack) swing(ctx, false, action.attack);
      let foeSpeed01 = Math.min(1, Math.hypot(amx, amy));   // the brain's INTENT, striking or not — the strike's settle lands on the step, not a one-frame stance
      const foeVel = foeVelS.set(amx * MOVE_SPEED * 0.9, 0, -amy * MOVE_SPEED * 0.9);   // IMPROVE (2026-10-06): scratch
      weighStep(foeVel, rival.root.position, player.root.position);
      if (!foeState.controllable || foeStriking || foeState.blockHeld) foeFeetS.setAll(0);
      lastFoeVel = foeVel;   // FREE RUN
      if (foeState.controllable && !foeStriking && !foeState.blockHeld) {
        const rp = rival.root.position;
        const bx = rp.x, bz = rp.z;   // IMPROVE (2026-10-06): two numbers, not a clone a frame
        stepFeet(foeFeetS, foeVel, sdtRoom);
        rp.addInPlaceFromFloats(foeFeetS.x * sdtRoom, 0, foeFeetS.z * sdtRoom);
        arenaClamp(rp, arena);
        if (arena.edge === 'drop' && insideBy(rp, arena.shape) < 0.3) { if (arena.shape.kind === 'disc') { const r = Math.hypot(rp.x, rp.z) || 1; rp.x *= (arena.shape.radius - 0.3) / r; rp.z *= (arena.shape.radius - 0.3) / r; } else { rp.x = Math.max(-(arena.shape.halfX - 0.3), Math.min(arena.shape.halfX - 0.3, rp.x)); rp.z = Math.max(-(arena.shape.halfZ - 0.3), Math.min(arena.shape.halfZ - 0.3, rp.z)); } }   // it never voluntarily steps off — only knockback can send it over
        foeSpeed01 = sdtRoom > 0 && Math.hypot(foeFeetS.x, foeFeetS.z) >= 0.3 && Math.hypot(rp.x - bx, rp.z - bz) / sdtRoom < 0.3 ? 0 : foeVel.length() / MOVE_SPEED;   // the step only while the body moves
      }

      faceEachOther(dt);
      // Edge legibility — the ring-out is the signature, so the danger has
      // to be READABLE: warn when YOUR back is near the rim, and name the
      // opening when the RIVAL's is. Soul Calibur teaches this with stage
      // design and camera; the bezel is where we can afford it.
      const myIn = insideBy(player.root.position, arena.shape), foeIn = insideBy(rival.root.position, arena.shape);
      const edge = arena.edge !== 'drop' ? null : myIn < 1.6 ? 'EDGE BEHIND YOU' : foeIn < 1.6 ? 'RIVAL ON THE EDGE' : null;
      // IMPROVE (2026-10-06): the trickle pushes only what CHANGED (#18) — it was three fields every frame
      {
        const g = Math.round(meState.guard), fg = Math.round(foeState.guard);
        if (g !== guardHud || fg !== foeGuardHud || edge !== edgeHud) { guardHud = g; foeGuardHud = fg; edgeHud = edge; ctx.setHud({ guard: g, foeGuard: fg, edge }); }
        // DRAGON READY (#6): the full bar is called once, the moment it fills; the host lights the CHI line while it lasts
        const ready = meState.chi >= CHI_MAX;
        if (ready !== dragonHud) { dragonHud = ready; ctx.setHud({ dragonReady: ready }); if (ready) { banner(ctx, 'DRAGON READY — Y', 0.9); SoundKit.play('powerUp', { pitch: 1.1, volume: 0.35 }); } }
      }
      ctx.camDirector.look(lookX, lookY, dt);
      ctx.camDirector.update(player.root.position, moveVel, rival.root.position);
      animate(dt, mySpeed01, foeSpeed01, moveVel, foeVel);
    },

    dispose() {
      // IMPROVE (2026-10-06): nothing outlives the mode (#20) — the hit beats, the round beat (game clock now), the banner,
      // the knock slides and the fall are dropped; the staffs' one material and the venue go with them (#16, #17)
      meTimers.clear(); foeTimers.clear(); bannerSlot.clear(); knock.clear(); fallBody = null; queuedKey = null; meDash = null;
      mePosture?.dispose(); mePosture = null; foePosture?.dispose(); foePosture = null;
      myStaff?.dispose(); foeStaff?.dispose(); myStaff = null; foeStaff = null; staffMat?.dispose(); staffMat = null;
      gallery?.dispose(); gallery = null; arenaHandle?.dispose(); arenaHandle = null; wallRun = null; wallKick = null;
      sups?.dispose(); sups = null;   // lane/combat-hud
      perfDrop?.(); perfDrop = null;   // lane/fight-perf
      setBatchDrop?.(); setBatchDrop = null;   // lane/fight-perf: the set batcher
      fx?.dispose(); fx = null; pres?.dispose(); pres = null; koCue.reset(); myTrail?.dispose(); myTrail = null; foeTrail?.dispose(); foeTrail = null;
      modeVenue?.dispose(); modeVenue = null;
      ring?.dispose(); ring = null;
      player?.dispose(); rival?.dispose(); SoundKit.stopAmbient();
    },
  };
})();

// HUD CONTRACT (bare values — bezel decorates): hp/foeHp, guard/foeGuard,
// chi/foeChi, round, wins/foeWins, loadout (string), banner, hint,
// edge ('EDGE BEHIND YOU' | 'RIVAL ON THE EDGE' | null).
// IMPROVE (2026-10-06): dragonReady (boolean: my bar is full — Y throws the DRAGON).
