import { phase6AudioAllowed } from '../audio/phase6/phase6Guard';
import { combatLayersOn, playCombatImpact } from '../audio/phase6/combatImpactSfx';
// KarateVSMode — REPLACES whatever currently drives `/play/karate-vs`.
// SCOPE NOTE (same honest pattern as M48's basketball rebuilds): M46
// established this repo has never seen the existing Karate VS source — only
// its live behavior (best-of-3 vs "Rival Sensei", HP bars, a chi meter
// whose full state turns HEAVY into a "Dragon" attack, and the same E16
// T-pose signature). So this is a complete rebuild on infrastructure this
// project owns and trusts, matched to that observed contract, not a patch
// to unseen code.
//
// The duel (arena-anime-fighter feel, all-original implementation):
//   HIT-STUN CHAINS — clean hits stun; follow-ups inside the window chain
//     into combos with visible COMBO xN and per-link damage scaling, so
//     chains are strong but never a one-touch kill.
//   GUARD-BREAK RHYTHM — holding BLOCK drains a guard gauge on every
//     absorbed hit; emptied, it SHATTERS: 1.4s stagger, free punish. Guard
//     regenerates only while not blocking. Turtling is a choice with a
//     price, exactly the rhythm the genre runs on.
//   PARRY — tap BLOCK within 160ms of an incoming hit: attacker staggers,
//     you gain chi, and a brief local slow-mo beat sells it (same scoped
//     slow-mo pattern as M50's perfect dodge — never a global engine
//     hijack).
//   DRAGON — land hits to build chi; at full chi HEAVY becomes the DRAGON:
//     big damage, huge knockback, guard-shattering.
// Reliability: clipRegistry/installSafePlay, per-phase watchdogs, groundLock,
// fight-preset framing, SoundKit/EffectsKit — all standard since M42.

import { duelRivalSpawn } from '../visual/duelRivalClean';   // lane/fel-quality-phase1 #5 (art.duelRivalClean, ships 0)
import { timeOutVerdict, roundsExhausted } from './roundVerdict';
import { EvadeMoves, ROLL_SEC } from '../core/EvadeMoves';
import { stepFeet, weighStep } from '../core/fightFootwork';
import { FOCUS, FocusMeter, WALL_RUN, wallRunAvailableOn, startWallRunOn, wallRunOnAt, wallRunOnSide, startWallKick, wallKickAt, kickHits, type WallRunOn, type WallKickState } from '../core/MatrixFocus';   // MATRIX FOCUS (2026-09-18): bullet time held on the right trigger
import { readCombatArena, arenasFor, arenaClamp, knockTo, hazardAt, describeArena, crowdRing, CROWD_GAP, CROWD_PHASE, ROPES, type CombatArena, type ArenaWall } from '../combat/arenas';   // COMBAT ARENAS (2026-09-18)
import { buildArena, type ArenaHandle } from '../combat/arenaBuild';
import { mountCombatFx, hitKindOf, auraLevel, type CombatFx } from '../combat/combatFx';   // VISUAL PASS (2026-10-13): the hit language, the chi aura
import { mountPresentation, type Presentation } from '../combat/presentation';   // the dragon's grade swing, speed lines, the impact frame
import { mountCinemaRig, type CinemaRig } from '../combat/cinemaRig';
import { combatUltimatesOn, supersOf, superAttack, meterAfter, type SuperDef } from '../combat/supers';   // lane/combat-hud: the three-tier supers (combat.ultimates)
import { mountSuperDirector, type SuperDirector } from '../combat/superDirector';   // WAVE 3 (lane/w3-present): a cinematic camera laid over the play camera's frame (the play camera is untouched)
import { fightIntroAt, FIGHT_INTRO, FIGHT_INTRO_SEC, WALK_SPEED01, type Ground } from '../combat/fightShots';   // the fight intro's walk-in and shots
import { DragonCutter } from '../combat/dragonCutter';   // the DRAGON's own camera
import { KoReplayCue, playKoReplay } from '../combat/koReplay';   // KO replays (never the match-deciding one)
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import { blendName } from '../combat/schools';
import { TIER_PROFILES } from '../core/Difficulty';
import { dodgeReward, dashSecToImpact, tickCounter, counterMult } from '../core/DodgeRead';
import { Vector3 } from '@babylonjs/core';
import { CharacterLibrary, type SpawnedCharacter } from '../core/CharacterLibrary';
import { neverBindPose } from '../anim/importSanitizer';
import { installSafePlay } from '../anim/clipRegistry';
import { CombatAnimTree, type CombatAnimInput, type CombatAnimState, type StrikeWeight } from '../anim/combatTree';
// BIOMECH-WAVE2 (2026-09-09): the game-wide body-control bar on the combat family (SPEC-FEL-BIOMECH-GAMEWIDE G1–G6).
//   G1  the lock-on TURNS onto the opponent instead of snapping (`faceEachOther` wrote atan2 straight onto both roots
//       every frame, so a 1.5 m knockback in 160 ms swung the yaw in one step) and a floored / KO'd body is left alone.
//   G2  the feet finally match the travel: an 8-way lock-on duel is mostly SIDEWAYS, and the only loco was the forward
//       guard step (`strafeAxis` → the authored shuffle; giving ground plays the step backwards).
//   G3  the knockback is a constant-SPEED slide (the distance sets the duration), so a big hit reads bigger.
//   G5  the Posture Poses layer holds the chest / shoulders / head per window — the guard on him, a react breaking away,
//       the floor handed back to the clip.
import { mountPostureLayer, type PostureLayer } from '../anim/PostureLayer';
import { combatPose, COMBAT_INPUT_IDLE, COMBAT_TURN_RATE, combatApproach, type CombatPostureInput } from '../core/CombatPosture';
import { BodyMotion, dynamicPose, COMBAT_DYNAMIC } from '../core/DynamicPosture';   // footwork answers its MOTION
import { lockOnYaw, slewYaw, strafeAxis, wrapYaw } from '../core/Biomech';
import { VenueKit } from '../visual/VenueKit';
import { mountVenue, type VenueHandle } from '../core/NexusVenue';
import { Onlookers } from '../visual/Onlookers';
import {
  FighterState, resolveStrike, applyHit,
  KARATE_ATTACKS, SPECIAL_ATTACK, CHI_MAX, GUARD_MAX, PARRY_STAGGER_SEC, PARRY_WINDOW_MS, type AttackDef,
  guardPressMs, rivalDifficulty, rivalPower, applyRivalPower, poweredAttack, RIVAL_POWER_BASE, type RivalPower,
} from '../core/FightCore';
import { KnockSlides, makeChestOf } from '../core/FightKit';   // IMPROVE (2026-10-06): the shared knock slide + scratch chest points
import { ComboBreaker, COMBO_BREAK } from '../core/ComboBreaker';   // COMBAT DIFFICULTY (2026-10-06 Showdown / Duel; Karate VS 2026-10-13): the rival escapes a long mashed string
import { DefenseController, SUBSTITUTION_CHI_COST } from '../core/DefenseSystem';   // the substitution the break pays: its chi, its read-and-punish window
import { CHI } from '../core/ResourceMeter';
import { DUEL } from './duelRules';   // subWhiffMs: the beat a swing in flight finds nobody (Showdown's and Duel's 400 ms)
import { runTier } from '../core/Difficulty';   // IMPROVE (2026-10-06): the OPPONENT pick — PRO on a staked / head-to-head run (QA #259)
import { threatLandsIn, RivalCombatBrain, type RivalResource } from '../core/RivalCombatBrain';   // IMPROVE (2026-10-06): the shared rival (it dashes now)
import { GameTimers, BannerSlot } from '../core/ModeClock';   // IMPROVE (2026-10-06): hit beats and banners on the game clock
import { versusScore, versusScoreParts, type VersusTally } from '../core/VersusScore';   // IMPROVE (2026-10-06): a result a replay can beat
import { StringBook, attackFromMove, STRIKE_TIMING, DASH_ATTACK_SEC, type StickDir, type StrikeBtn } from '../core/HordeDynamics';   // STORM COMBOS (2026-09-17): the book of strings
import { XButtonReader, DASH, LAUNCH_AIR_SEC, launchHeight, stormDashReady } from '../core/StormCombat';   // STORM: X = dash / double = chakra dash / hold = guard; launchers put him in the air
import { mountPlayerRing, type PlayerRingHandle } from '../visual/PlayerRing';   // PLAYER RING (owner): who you are, and the gauge at your feet
import { readPlayerIcon } from '../visual/playerIcon';
import { SoundKit } from '../audio/SoundKit';
import {
  BASELINE_RATINGS, ratingsFrom, ratingsForBand, routeFor, routeHitStopMs, routeShake, damageScale, hasFightMove, cancelWindowSec,
  type FightRatings, type RouteStrike,
} from '../core/FighterStyle';   // PRQ gates the vocabulary; a combo is a ROUTE, not a counter
import { EffectsKit } from '../visual/EffectsKit';
import { assertSpawned } from '../core/FrameGuard';
import type { ModeContext, ModeDefinition, HudValue } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import { KARATE_CONFIG as CFG } from './modeConfigs';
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
import { applyInertialBlend } from '../anim/inertialize';   // GAMEPLAY-CLEAN P2 #2
import { fightTally, resetFightTally, countBlow, fightTallyStats } from '../combat/fightTally';   // lane/fight-perf: the Performance Grade's counts
import { perfLiveSnapshot, perfLiveSource } from '@/lib/performance-grade/live';   // lane/fight-perf: the Performance Grade's live tally (the HUD chip, the end card)

let modeVenue: VenueHandle | null = null;   // ship pass 4: the mounted venue spec, disposed with the mode
let crowd: Onlookers | null = null;         // Pass 7 phase 6: a ring of onlookers on the gravel, as the endless gauntlet has

// IMPROVE (2026-10-06): 'ready' — the round-start beat (ROUND n … FIGHT!) before control returns
type Phase = 'intro' | 'walkIn' | 'ready' | 'fighting' | 'roundOver' | 'matchOver';
const ROUNDS_TO_WIN = 2;
/** What the rival fights at in a level match. Nerve moves it from here as the rounds go. */
const BASE_RIVAL_DIFFICULTY = 0.72;
const MOVE_SPEED = 3.4;
// THE FIGHT AREA MUST BE INSET FROM THE ROOM. The dojo floor is 18x18, so its
// half-extent is 9 — and this was 7.5, leaving 1.5m between a fighter at the
// edge and the wall. The fight camera pulls back about 5m, so a fighter backed
// into the boundary left it nowhere to go: it ended up 0.3m behind the hero,
// pinned against the wall, and the hero fell out of frame. Every [FEL-FRAME]
// line this mode produced was at exactly z = -7.5.
//
// 4.5 gives a 9m square to fight in — about the size of a Soul Calibur ring —
// and keeps a clear 4.5m of room behind either fighter for the camera.
const SLOWMO_SEC = 0.5;
const SLOWMO_SCALE = 0.3;
// ANIM-READABILITY (combat, 2026-09-07): the CombatAnimTree is the ONE owner of each fighter's clips. The mode never
// plays a clip itself — it latches beats (hit / parry / guard impact / down / out / celebrate) with a wall-clock window
// and feeds the tree once per frame. Before, the per-frame stance play, the swing's onEnd chain and the hit branches
// all played at once: a parried jab froze the hero for 3 s (its chained stance fired from inside the animator's fade
// handler and stranded the fade at weight 0), every rival strike ended in a one-frame stance flash (0.5 m hand pop),
// and the block was the stance clip. Measured on the fake pad; see the tree's header.
const IDLE_CLIP = 'karate_idle_stance';
const REACT_SEC = 0.32, LAUNCH_SEC = 1.0, PARRY_SEC = 0.3, IMPACT_SEC = 0.24, CELEBRATE_SEC = 1.2, GET_UP_SEC = 0.45, STRIKE_MAX_SEC = 1.5;
const REACT_STATES: CombatAnimState[] = ['react_light', 'react_medium', 'react_heavy', 'react_launch'];
interface FighterAnim {
  tree: CombatAnimTree;
  strike: { weight: StrikeWeight; clip: string; until: number; speed?: number; hitSec?: number; distM?: number; cancelFrom?: number } | null;
  hitBy: StrikeWeight | null; hitUntil: number;
  parryUntil: number; impactUntil: number; downUntil: number; celebrateUntil: number;
  out: boolean;
}
const newFighterAnim = (tree: CombatAnimTree): FighterAnim => ({ tree, strike: null, hitBy: null, hitUntil: 0, parryUntil: 0, impactUntil: 0, downUntil: 0, celebrateUntil: 0, out: false });
const WEIGHT_OF: Record<'jab' | 'kick' | 'heavy', StrikeWeight> = { jab: 'light', kick: 'medium', heavy: 'heavy' };

/** IMPROVE (2026-10-06): the round clock. It was only the watchdog's budget, so a round that ran out was decided on HP
 *  with nothing on screen; it is the visible clock now (HUD `timeLeft`), and the bell says TIME. Same 120 s. */
const ROUND_SEC = 120;
/** IMPROVE (2026-10-06), TUNED: the round-start beat — "ROUND n" for READY_SEC, then FIGHT! and control. It used to hand
 *  control back the frame the KO pause ended. */
const READY_SEC = 0.9;
/** WAVE 3: how long the slam text stays in the HUD keys (the host's own timer takes it off the screen a beat sooner). */
const SLAM_SEC = 1.2;
/** The KO / round-result pause before the next round (was a 2200 ms setTimeout; the game clock now). */
const ROUND_OVER_SEC = 2.2;
/** IMPROVE (2026-10-06), TUNED (new): what a rival dash costs from its chi bar (Duel's rival pays the same 12). */
const RIVAL_DASH_CHI = 12;
/** IMPROVE (2026-10-06), TUNED: onlookers on a phone (every fourth spot of the same ring) — the Hundred's phone cut. */
const KVS_PHONE_ONLOOKERS = 4;
/** IMPROVE (2026-10-06): the controls, all of them (dash, roll, jump, Focus and the wall run were missing), in one
 *  static line. The DRAGON needs a body that can throw it (FighterStyle force ≥ 78 — an ELITE scan or ?fight=). */
export const KVS_HINT = 'A jab · B kick · Y heavy · hold X guard, press it at the last instant to parry · tap X dash, double-tap power dash · L1 roll · R1 jump · hold R2 Focus (L1 into a wall: wall run) · full power + an ELITE body: HEAVY becomes the DRAGON';
const BUDGET_SEC: Record<Phase, number> = { intro: 4, walkIn: FIGHT_INTRO_SEC + 3, ready: 3, fighting: ROUND_SEC, roundOver: 4, matchOver: 999 };
/** IMPROVE (2026-10-06): one read-only zero for the default velocities (was a fresh Vector3.Zero() per call). */
const ZERO: Readonly<Vector3> = Vector3.Zero();
/** MOVEMENT PLAY P7: a body strike handed to swing(): its move, its onset on the page clock, what the body threw. */
interface BodyStrikeArg { move: HordeMove; onsetPage: number; body: string }

export const KarateVSMode: ModeDefinition = (() => {
  let player: SpawnedCharacter, rival: SpawnedCharacter;
  let meState: FighterState, foeState: FighterState;
  let brain: RivalCombatBrain;
  /** COMBAT DIFFICULTY (2026-10-06): the rival's power for this round (rivalPower; set in startRound). */
  let foePower: RivalPower = rivalPower(1, null);
  /** IMPROVE (2026-10-06): the rival's dash (its RivalCombatBrain spends chi on one when it is far out), on the room clock. */
  let foeDash: { dx: number; dz: number; left: number } | null = null;
  /** IMPROVE (2026-10-06): what the brain is told it can spend. The ultimate is a heavy at a full bar; a rival that cannot
   *  throw the DRAGON is given a bar it can never fill (max = Infinity), so a full chi never locks it onto heavies. */
  const foeResource: RivalResource = { value: 0, max: CHI_MAX, dashCost: RIVAL_DASH_CHI, subCost: Infinity, subReady: false };
  /** IMPROVE (2026-10-06): the game clock (Σ the dt the harness hands update), MY swing's hit beats on my clock, the
   *  banner slot, and the match tally the result is scored from. */
  let clock = 0;
  const meTimers = new GameTimers();
  const bannerSlot = new BannerSlot();
  const tally: { hpLeftOnWins: number[]; perfectDodges: number; routes: number } = { hpLeftOnWins: [], perfectDodges: 0, routes: 0 };
  // lane/fight-perf: the grade's counts (combat/fightTally.ts) and the live tally's drop; the fight reads none of it
  const perfT = fightTally(0); let perfDrop: (() => void) | null = null;
  let timeHud = -1, guardHud = -1, foeGuardHud = -1;
  /** Show a banner for `sec` (Infinity: until the next one). The one place a banner is set or cleared. */
  function banner(ctx: ModeContext, text: string, sec: number): void { ctx.setHud({ banner: bannerSlot.show(text, sec, clock) }); }
  /** WAVE 3: the fighting-game SLAM text (ROUND 2 / FIGHT! / K.O.) — the host draws it big and centred for a beat. A counter, so the same call twice re-fires. */
  function slam(ctx: ModeContext, text: string): void { slamLeft = SLAM_SEC; ctx.setHud({ slam: text, slamSeq: ++slamSeq }); }
  const roundCall = (): string => (round === 1 ? 'ROUND 1' : round === ROUNDS_TO_WIN * 2 - 1 ? 'FINAL ROUND' : `ROUND ${round}`);
  /** The player's strikes with their chosen school applied. The rival keeps the unstyled table. */
  let myAttacks: Record<'jab' | 'kick' | 'heavy', AttackDef> = KARATE_ATTACKS;
  let phase: Phase = 'intro';
  let phaseSec = 0;
  let round = 1, myWins = 0, foeWins = 0, drawnRounds = 0;   // DUEL-IDLE-FIX family: a level round on the clock
  /** PRQ gates what this body can do (FighterStyle). No scan is plumbed into the modes yet, so both
   *  fighters start at the baseline; `?fight=` overrides MY ratings so the earned routes can be driven. */
  let myRatings: FightRatings = { ...BASELINE_RATINGS };
  const foeRatings: FightRatings = { ...BASELINE_RATINGS };
  /** The strikes each fighter has LANDED inside the current combo window — a route reads this tail. */
  let myLanded: RouteStrike[] = [], foeLanded: RouteStrike[] = [];
  let striking = false, foeStriking = false;
  /** COMBAT DIFFICULTY (2026-10-13, the #19 follow-up): the rival escapes a long mashed string (core/ComboBreaker — Showdown's and
   *  Duel's, same rules and numbers). `foeSub` is only the substitution's bookkeeping (its cooldown and the 0.6 s read-and-punish
   *  window, DefenseController.spendSubstitution / counterMult); `foeSubstituted` is the beat my swing in flight finds nobody. */
  const breaker = new ComboBreaker();
  let foeSub = new DefenseController();
  let foeSubstituted = 0;
  let slowmoSec = 0;
  // MATRIX FOCUS (owner 2026-09-18): held on the right trigger — the rival runs at FOCUS.worldScale (his animator, his brain,
  // his swing's hit beat via foeTimers) while I keep FOCUS.heroScale; a read refills it, my hits inside it land harder.
  const focus = new FocusMeter();
  let focusHeld = false, focusHud = -1, focusHudOn = false;
  const foeTimers = new GameTimers();   // IMPROVE (2026-10-06): the shared helper; cleared at round start and dispose
  // THE ARENA (2026-09-18): picked on the splash (combat/arenas.ts), re-read at load (the factory runs at SSR). Its walls
  // take the wall run inside Focus; its edge stops, bounces (ropes) or — never here — drops. `ARENA_HALF` is history.
  let arena: CombatArena = arenasFor('karate_vs')[0];
  let arenaHandle: ArenaHandle | null = null;
  let fx: CombatFx | null = null, pres: Presentation | null = null;   // VISUAL PASS: pooled hit sparks / rings / auras; the whole-screen beats
  // WAVE 3 (lane/w3-present): the fight's cinematics. A cinematic camera is laid OVER the play camera's frame (combat/cinemaRig) — the
  // follow runs underneath untouched, so the stick mapping and the hand-back are the play camera's own.
  let cin: CinemaRig | null = null;
  const dragon = new DragonCutter(); let dragonBy: 'me' | 'foe' = 'me', dragonSide = 1;
  let sups: SuperDirector | null = null;   // lane/combat-hud: null with combat.ultimates at 0 (the DRAGON is the only super, as before)
  let introT = 0, introPlayed = false, introBeat = '', slamSeq = 0, slamLeft = 0;
  const MARK_ME: Ground = { x: 0, z: 2.2 }, MARK_FOE: Ground = { x: 0, z: -2.2 };   // the round-start marks (startRound)
  const LIVE0 = { pos: { x: 0, y: 1.6, z: 8 }, target: { x: 0, y: 1.2, z: 0 }, fov: 0.8 };   // positions only are read off the intro here; the shot has the real live frame
  const koCue = new KoReplayCue();
  let wallRun: WallRunOn<ArenaWall> | null = null, wallKick: WallKickState | null = null, wallKickY0 = 0, hazardTickAt = 0;
  const matrixStats = { wallRuns: 0, wallKicks: 0, kickHits: 0 };
  /** L1 inside Focus, running INTO a wall: up onto it and along it. */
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
    console.info(`[MATRIX] vs wall run on the ${wallRun.wall.label} dir ${wallRun.dir}`);
    return true;
  }
  /** Off the wall: a flying kick at the rival. */
  function wallKickOff(ctx: ModeContext): void {
    if (!wallRun) return;
    const pos = player.root.position;
    wallKick = startWallKick({ x: pos.x, z: pos.z }, { x: rival.root.position.x, z: rival.root.position.z });
    wallKickY0 = pos.y; wallRun = null; player.root.rotation.z = 0;
    player.root.rotation.y = Math.atan2(wallKick.dx, wallKick.dz);
    matrixStats.wallKicks++;
    meAnim.strike = { weight: 'heavy', clip: myAttacks.kick.clip, until: now() + 900 };   // the tree plays the kick; its settle ends the swing
    striking = true;
    SoundKit.play('whoosh', { pitch: 0.8, volume: 0.6 });
    banner(ctx, 'WALL KICK', 0.6);
    console.info('[MATRIX] vs wall kick');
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
        knockback(ctx, rival, player.root.position, 1.8);
        ctx.setHud({ foeHp: foeState.hp }); banner(ctx, 'WALL KICK!', 0.7);
        console.info('[MATRIX] vs wall kick hit');
        if (foeState.hp <= 0) endRound(ctx, true);
      }
      if (p.done) { wallKick = null; player.root.position.y = 0; arenaClamp(player.root.position, arena); }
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
      if (st.hp <= 0) endRound(ctx, !mine, mine ? 'BURNED!' : 'RIVAL BURNED!');
    }
  }
  function onFocusStart(ctx: ModeContext): void {
    ctx.juice.tint('rgba(16, 70, 34, 0.75)'); ctx.camDirector.pulse(0.45, 0.35);
    SoundKit.play('powerUp', { pitch: 0.55, volume: 0.5 });
    banner(ctx, 'FOCUS', 0.5);
    console.info(`[MATRIX] vs focus on at ${Math.round(focus.value)}`);
  }
  function onFocusEnd(ctx: ModeContext, dry: boolean): void {
    ctx.juice.tint(null); SoundKit.play('whoosh', { pitch: 0.6, volume: 0.4 });
    if (dry) banner(ctx, 'FOCUS DRAINED', 0.6);
    console.info(`[MATRIX] vs focus off (${dry ? 'dry' : 'released'}) after ${focus.heldSec.toFixed(2)} s`);
  }
  let meAnim: FighterAnim, foeAnim: FighterAnim;
  // BIOMECH-WAVE2 G5: the shared Posture Poses layer on both fighters. Every karate clip in the library keys the hips,
  // ONE spine bone and the arms, so the thoracic chain, the clavicles and the head sat wherever the last clip that
  // keyed them left — a fighter circling carried the previous jab's shoulder turn through the whole orbit and nobody
  // in the mode ever LOOKED at anybody (the head pointed down the root yaw, which is the lock-on, i.e. at the hips).
  let mePosture: { layer: PostureLayer; dispose(): void } | null = null, foePosture: { layer: PostureLayer; dispose(): void } | null = null;
  const meBio: CombatPostureInput = { ...COMBAT_INPUT_IDLE }, foeBio: CombatPostureInput = { ...COMBAT_INPUT_IDLE };
  /** The chest aims at his chest, not his feet: the eyes level instead of looking at the floor between you. */
  const chestOf = makeChestOf();   // IMPROVE (2026-10-06): one scratch point per target, no per-frame Vector3s
  // DYNAMIC POSTURE for the FOOTWORK. An 8-way duel is mostly sideways, and every authored combat stance is
  // [x, 0, 0] — pitch only — so a fighter circling hard stayed bolt upright. The allowlist is COMBAT_DYNAMIC:
  // strikes, blocks, parries, reactions and knockdowns are choreography and a strike's lean is the authored shape of
  // that strike. Exertion comes off the guard gauge, so a fighter whose guard is breaking carries himself like it.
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
    console.info(`[KVS-JUICE] heavy punch (${tag})`);
  }
  function roundWinBeat(ctx: ModeContext): void { ctx.juice.shake(0.08, 140); ctx.juice.flash('#fff6dd', 90); console.info('[KVS-JUICE] round win'); }
  /** VISUAL PASS: the DRAGON's super beat — the colour grade swings to gold (crimson when the rival lands it), anime speed lines
   *  fan out, and one negative frame cuts in. All three are gated by reduced motion; none changes a number or the camera. */
  function dragonBeat(mine: boolean): void {
    pres?.grade(mine ? 'gold' : 'crimson', 0.55);
    pres?.speedLines(mine ? '255,214,120' : '255,120,130', 560);
    pres?.impactFrame();
  }
  function matchPunch(ctx: ModeContext): void {
    if (matchLatch) return; matchLatch = true;
    ctx.juice.hitStop(60); ctx.juice.shake(0.14, 160); ctx.juice.flash('#FFD700', 140);
    console.info('[KVS-JUICE] match punch');
  }
  let stickX = 0, stickY = 0;
  // ROLL, JUMP AND DODGE (2026-09-14). Before today this mode's entire movement verb set was a stick: no
  // roll, no jump, no dodge. EvadeMoves rather than CombatMovement on purpose -- this mode writes its own
  // camera-relative velocity (MODE-STICK-FACE) and migrating that to deliver a verb would risk a feel that
  // was tuned for a reason.
  const meEvade = new EvadeMoves();
  let ctx0!: ModeContext;   // STORM: the context the stick read needs (set every update)
  let lastMyVel: Vector3 | null = null, lastFoeVel: Vector3 | null = null;   // FREE RUN: last frame's travel, for the facing
  // IMPROVE (2026-10-06): the per-frame velocities live in scratch vectors (each was a fresh Vector3 a frame)
  const myFeetS = new Vector3(), foeFeetS = new Vector3();   // GAMEPLAY PASS: the ramped walks (fightFootwork)
  const moveVelS = new Vector3(), myDashVelS = new Vector3(), foeVelS = new Vector3();
  const FREE_RUN_M = 3.4;
  // STORM (2026-09-17): the string book (every press is its own link), the X reader, the dash and the launched body
  const book = new StringBook(); const xBtn = new XButtonReader();
  let ring: PlayerRingHandle | null = null; const stringLabels: string[] = [];   // PLAYER RING + the combo callout (the string's links, named on the finisher)
  let queuedKey: { key: 'jab' | 'kick' | 'heavy'; at: number; body?: BodyStrikeArg } | null = null;   // STORM: the press waiting for the cancel point (P7: or a body strike, its onset kept)
  // MOVEMENT PLAY P7: the body's fight read — the driver, the defensive ledger the rival's hits on a body player resolve
  // against (deferred until the body's frames cover the impact), who is driving, the kicks opt-in, and auto-spacing
  // the READY screen's spin / jump kick opt-in, read when a kick is told: the toggle is offered after load (READY, or the
  // check over a pause), so a value read in load() would miss the player's tick for this match
  const bodyDriver = new BodyFightDriver({ kicksOptIn: () => readBodyKicks('karate_vs') });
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
  /** Seconds of counter window open on the player from a perfect dodge (DodgeRead). */
  let meCounter = 0;
  /** When the rival's in-flight strike would connect, as a game-clock time; null when nothing is coming. */
  let foeImpactAt: number | null = null;
  let lastFoeRange = 1.8;
  let lookX = 0, lookY = 0;   // R stick → camera look (MODE-STICK-FACE family, 2026-09-07)

  function setPhase(p: Phase): void { phase = p; phaseSec = 0; }
  /** IMPROVE (2026-10-06): the panic roll's direction — straight away from the rival (the camera's back as a fallback when
   *  the two stand on one spot). */
  function neutralRollDir(ctx: ModeContext): { x: number; z: number } {
    const x = player.root.position.x - rival.root.position.x, z = player.root.position.z - rival.root.position.z;
    const d = Math.hypot(x, z);
    if (d > 1e-3) return { x: x / d, z: z / d };
    const f = ctx.camDirector.forwardFlat();
    return { x: -f.x, z: -f.z };
  }
  function now(): number { return performance.now(); }

  /** G1: the lock-on TURNS. Both fighters ease onto each other at a real pivot rate, and a body on the floor (KO'd, or
   *  inside a knockdown) is left where the clip put it — the old per-frame `rotation.y = atan2(...)` kept re-aiming a
   *  knocked-down fighter's hips at his opponent while he lay there, and snapped both bodies through the whole yaw of
   *  a 1.5 m knockback in the one frame it landed. */
  function faceEachOther(dt: number): void {
    const p = player.root.position, r = rival.root.position;
    // FREE RUN (owner, 2026-09-17: "they shouldn't be squared up all the time, they should run to the next spot"): apart and
    // moving, a fighter turns onto his travel and RUNS (the tree's run loop); the lock-on squares him up again inside FREE_RUN_M
    const apart = Math.hypot(p.x - r.x, p.z - r.z) > FREE_RUN_M;
    const meRuns = apart && !!lastMyVel && lastMyVel.length() > 1.2, foeRuns = apart && !!lastFoeVel && lastFoeVel.length() > 1.2;
    if (!meAnim?.out && !downNow(meAnim)) player.root.rotation.y = meRuns ? slewYaw(player.root.rotation.y, Math.atan2(lastMyVel!.x, lastMyVel!.z), COMBAT_TURN_RATE * 1.5, dt) : lockOnYaw(p, r, player.root.rotation.y, COMBAT_TURN_RATE, dt);
    if (!foeAnim?.out && !downNow(foeAnim)) rival.root.rotation.y = foeRuns ? slewYaw(rival.root.rotation.y, Math.atan2(lastFoeVel!.x, lastFoeVel!.z), COMBAT_TURN_RATE * 1.5, dt) : lockOnYaw(r, p, rival.root.rotation.y, COMBAT_TURN_RATE, dt);
  }
  const downNow = (f: FighterAnim | undefined): boolean => !!f && now() < f.downUntil;

  /** G3: knockback at a constant SPEED, so a heavier hit takes longer and travels further — it used to be a fixed
   *  160 ms lerp whatever the distance, which made a 0.4 m jab and a 2.2 m DRAGON the same shove played at two speeds. */
  // IMPROVE (2026-10-06): the slide itself is the shared KnockSlides (core/FightKit) — ticked on the ROOM clock in update(),
  // one per body (a second blow replaces a running slide instead of fighting it), cleared at a round reset.
  const knock = new KnockSlides();
  function knockback(ctx: ModeContext, char: SpawnedCharacter, fromPos: Vector3, meters: number): void {
    const dir = char.root.position.subtract(fromPos); dir.y = 0;
    if (dir.lengthSquared() < 1e-4) return;
    dir.normalize();
    const from = char.root.position;
    const kt = knockTo(from, { x: from.x + dir.x * meters, z: from.z + dir.z * meters }, arena);   // COMBAT ARENAS: the edge stops it, or the ropes throw it back
    if (kt.rebound) { const mine = char === player; beatDown(mine, ROPES.stunSec + GET_UP_SEC); SoundKit.play('impact', { pitch: 1.4, volume: 0.4 }); banner(ctx, mine ? 'YOU HIT THE ROPES!' : 'OFF THE ROPES!', 0.5); console.info('[ARENA] vs off the ropes'); }
    knock.start(char.root.position, kt.x, kt.z);
  }

  // ── the tree's inputs (ANIM-READABILITY) ──
  function animOf(mine: boolean): FighterAnim { return mine ? meAnim : foeAnim; }
  /** A fighter's swing is over — naturally (the tree's settle) or interrupted (hit / parried / broken / round end). */
  /** STORM: the DASH — a burst along the stick (or at the rival), i-frames for its first beat, a cancel of a string's recovery;
   *  the CHAKRA DASH (a double tap) homes on the rival and stops a reach short. */
  function tryDash(ctx: ModeContext, homing: boolean): void {
    if (!meState.controllable || !meEvade.canAct || phase !== 'fighting') return;
    if (meDash && !(homing && !meDash.homing)) return;   // a running dash refuses a second tap — unless the tap makes it the CHAKRA dash (the double tap lands mid-burst by definition)
    if (!stormDashReady(lastDashSec, now() / 1000, homing)) return;   // IMPROVE (2026-10-06): the Storm dash's cooldown (DASH.cooldownSec)
    if (striking) { const st = animOf(true).strike; if (st && st.cancelFrom !== undefined && now() < st.cancelFrom) return; endStrike(true); }   // dash-cancel after the cancel point
    const toFoe = rival.root.position.subtract(player.root.position); toFoe.y = 0;
    const stick = Math.hypot(stickX, stickY) > 0.25 ? ctx.camDirector.forwardFlat().scale(-stickY).addInPlace(ctx.camDirector.rightFlat().scale(stickX)) : null;
    const dir = homing || !stick ? (toFoe.lengthSquared() > 1e-4 ? toFoe.normalize() : ctx.camDirector.forwardFlat()) : stick.normalize();
    meDash = { dir, left: homing ? DASH.homingMaxSec : DASH.sec, homing };
    meDashIframeSec = DASH.iframes; meDashUntil = now() + (homing ? DASH.homingMaxSec : DASH.sec) * 1000; lastDashSec = now() / 1000;
    SoundKit.play('whoosh', { pitch: homing ? 1.35 : 1.2, volume: 0.45 }); if (homing) ctx.camDirector.pulse(0.25, 0.3);
    console.info(`[KVS-STORM] ${homing ? 'power dash' : 'dash'}`);
  }
  /** COMBAT DIFFICULTY (2026-10-13): THE BREAK — the rival's substitution out of a combo (ShowdownMode / DuelMode.comboBreak, the same
   *  rules): its chi pays the substitution, the stun is gone, it is behind you, your swing in flight finds nobody for DUEL.subWhiffMs
   *  and it stays open to a COUNTER for the substitution's SUBSTITUTION_VULN_SEC. Called loudly so a masher learns why. */
  function comboBreak(ctx: ModeContext): void {
    foeState.chi = Math.max(0, foeState.chi - SUBSTITUTION_CHI_COST);
    foeSub.spendSubstitution(now());
    foeState.stunSec = 0; foeState.staggerSec = 0;
    const from0 = rival.root.position.clone();
    knock.cancel(rival.root.position);
    foeLaunchedSec = 0; rival.root.position.y = 0;   // (an air string is over: it lands where it reappears)
    const spot = DefenseController.substitutionSpot(player.root.position, player.root.rotation.y);
    rival.root.position.x = spot.x; rival.root.position.z = spot.z;
    arenaClamp(rival.root.position, arena);
    foeSubstituted = now() + DUEL.subWhiffMs;
    SoundKit.play('whoosh', { pitch: 1.8, volume: 0.6 });
    fx?.blink(from0, rival.root.position, '#ff6677');   // the afterimage trail from where it was stunned to where it reappears
    EffectsKit.burst(ctx.scene, rival.root.position.add(new Vector3(0, 1.2, 0)), 'glitch');
    ctx.juice.flash('#ff3344', 110);
    ctx.camDirector.pulse(0.45, 0.35);
    ctx.setHud({ foeChi: Math.round(foeState.chi) });
    banner(ctx, 'BREAK! — THE RIVAL ESCAPED YOUR STRING', 0.9);
    brain.openCounter(COMBO_BREAK.counterSec);   // it escapes AND strikes back
    console.info('[KVS-STORM] rival combo break');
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
  function treeInput(f: FighterAnim, s: FighterState, speed01: number, mine: boolean, vel: Readonly<Vector3>): CombatAnimInput {
    const t = now();
    if (f.strike && t > f.strike.until) endStrike(f === meAnim);   // a strike the tree never settled (safety, never measured)
    const me = mine ? player : rival, foe = mine ? rival : player;
    const yaw = me.root.rotation.y;
    // G2 — WHERE THE FEET ARE GOING against the FACING (the lock-on aims the root at the opponent every frame, so a
    // fighter circling him travels 90° off his own forward and the forward guard step was a moon-walk)
    const strafe = strafeAxis(vel, yaw);
    // (IMPROVE 2026-10-06: plain numbers — the old `toFoe` was a Vector3 a fighter a frame)
    const tx = foe.root.position.x - me.root.position.x, tz = foe.root.position.z - me.root.position.z, td = Math.hypot(tx, tz);
    const closing = td > 1e-3 ? (vel.x * tx + vel.z * tz) / td : 0;   // + = closing on him, − = giving ground
    const moving = s.controllable && !s.blockHeld ? speed01 : 0;
    const bio = mine ? meBio : foeBio;
    bio.speed01 = moving; bio.strafe = strafe; bio.approach = combatApproach(closing);
    bio.striking = f.strike?.weight ?? null; bio.windingUp = false;
    bio.blocking = s.blockHeld; bio.parrying = t < f.parryUntil; bio.guardImpact = t < f.impactUntil;
    bio.hitBy = t < f.hitUntil ? f.hitBy : null; bio.down = t < f.downUntil; bio.out = f.out;
    bio.rising = false; bio.dodging = mine ? meEvade.rolling : false; bio.celebrating = t < f.celebrateUntil; bio.engaged = phase === 'fighting';
    return {
      speed01: moving, strafe, backing: strafe === 0 && bio.approach < 0, dashing: mine ? t < meDashUntil : !!foeDash, hasWeapon: false,
      rolling: mine ? meEvade.rolling || (modeDodgesOn() && !meEvade.canAct) : false,
      evadeWay: !mine ? foeDash ? evadeWay(foeDash.dx, foeDash.dz, me.root.rotation.y) : undefined : !meEvade.canAct ? evadeWay(meEvade.rollDir.x, meEvade.rollDir.z, me.root.rotation.y) : meDash ? evadeWay(meDash.dir.x, meDash.dir.z, me.root.rotation.y) : undefined,   // lane/fight-moves (combat.modeDodgesV1)
      evadeSec: mine && !meEvade.canAct ? ROLL_SEC : mine && meDash?.homing ? DASH.homingMaxSec : DASH.sec,
      airborne: mine ? meEvade.airborne : false,
      striking: f.strike?.weight ?? null, strikeClip: f.strike?.clip, strikeSpeed: f.strike?.speed, strikeHitSec: f.strike?.hitSec, strikeDistM: f.strike?.distM,
      blocking: s.blockHeld, parryFlash: t < f.parryUntil, guardImpactFlash: t < f.impactUntil,
      hitBy: t < f.hitUntil ? f.hitBy : null, down: t < f.downUntil, out: f.out, ulting: false, celebrating: t < f.celebrateUntil,
      speedMps: Math.hypot(vel.x, vel.z),   // STRIDE MATCHING: real ground speed, not the normalised one
    };
  }
  /** Once per frame, both fighters, every phase (the KO holds the floor through the round-over beat). */
  function animate(dt: number, mySpeed01: number, foeSpeed01: number, myVel: Readonly<Vector3> = ZERO, foeVel: Readonly<Vector3> = ZERO): void {
    if (!meAnim || !foeAnim) return;
    // the posture trackers: each fighter's acceleration resolved in HIS own frame, so a backstep and a circle read
    // differently instead of being the same world-space number. IMPROVE (2026-10-06): on the frame's real dt — a fixed
    // 1/60 made the lean and the acceleration wrong at 30 or 120 fps (BodyMotion skips a frozen, hit-stop frame itself)
    if (player) meMotion.update(myVel.x, myVel.z, player.root.rotation.y, dt);
    if (rival) foeMotion.update(foeVel.x, foeVel.z, rival.root.rotation.y, dt);
    meAnim.tree.update(treeInput(meAnim, meState, mySpeed01, true, myVel));
    foeAnim.tree.update(treeInput(foeAnim, foeState, foeSpeed01, false, foeVel));
  }
  function resetAnim(f: FighterAnim): void { f.strike = null; f.hitBy = null; f.hitUntil = 0; f.parryUntil = 0; f.impactUntil = 0; f.downUntil = 0; f.celebrateUntil = 0; f.out = false; f.tree.reset(); }

  /** One swing, either direction. `mine` = the player is the attacker. `body` (P7): the player's BODY strike — its own move and
   *  its onset on the page clock (the book reads the move, not the button; the hit beat comes from the onset). */
  function swing(ctx: ModeContext, mine: boolean, key: 'jab' | 'kick' | 'heavy', body?: BodyStrikeArg): void {
    const atkState = mine ? meState : foeState;
    const defState = mine ? foeState : meState;
    const atkChar = mine ? player : rival;
    const defChar = mine ? rival : player;
    if (!atkState.controllable || (!mine && foeStriking)) return;
    // STORM STRINGS: a press during MY swing is a LINK — past the cancel point it cancels into the next move now, before
    // it is queued for the cancel point (the Hundred's StrikeQueue rule; a dropped press was the reason a string never chained)
    if (mine && !body && modeStrikesOn() && meEvade.rolling) { queuedKey = { key, at: now(), body }; return; }   // lane/fight-moves: a press in a roll waits for its end (it landed unseen, inside the roll's protection)
    if (mine && striking) {
      const st = animOf(true).strike;
      if (st && st.cancelFrom !== undefined && now() >= st.cancelFrom) endStrike(true);
      else { queuedKey = { key, at: now(), body }; return; }
    }

    // The DRAGON is EARNED as well as charged: full chi is the cost, FORCE is the licence. A baseline body
    // can fill the gauge and still not throw it, which is what makes upgrading the scan visible in a fight.
    const canDragon = hasFightMove('dragon', mine ? myRatings : foeRatings);
    // lane/combat-hud (combat.ultimates): MY heavy may be a SPECIAL (stick pulled back on a string opener, 40% of the chi), a
    // FINISHER (the rival at 25% or under and reeling) or the ULTIMATE (the DRAGON: full chi, FORCE, now once a round — the
    // rival's too). Off: the DRAGON on any full-chi heavy, as before.
    const sup: SuperDef | null = !sups || body || key !== 'heavy' ? null : mine
      ? sups.pick({ stickAway: book.opensAt(now() / 1000) && stickDirToFoe() === 'b', meter01: atkState.chi / CHI_MAX, foeHp01: defState.hp / Math.max(1, defState.maxHp),
          foeStaggered: defState.stunSec > 0 || defState.staggerSec > 0, inReach: Vector3.Distance(player.root.position, rival.root.position) <= supersOf('karate_vs').finisher.reachM, ultimateLicensed: canDragon })
      : atkState.chi >= CHI_MAX && canDragon && !sups.ledger.spent('foe') ? supersOf('karate_vs').ultimate : null;
    const special = sups ? sup?.tier === 'ultimate' : !body && key === 'heavy' && atkState.chi >= CHI_MAX && canDragon;
    const lesser = sup && sup.tier !== 'ultimate' ? sup : null;   // a special or a finisher: its own swing, the director's beat
    // THE PLAYER'S SCHOOL applies to the player's strikes and to nobody else's (2026-09-13). The rival
    // fights the unstyled table, so a school is a thing YOU brought rather than a global difficulty dial —
    // picking ANCHORED must not also make the opponent hit harder. The finisher is deliberately unstyled
    // too: the dragon is earned through FORCE (FighterStyle), and letting a school scale it would let the
    // pre-game screen buy part of something the scan is supposed to be the only route to.
    const baseAtk = (mine ? myAttacks : KARATE_ATTACKS)[key];
    // STORM COMBOS: MY presses read the book — the sequence, the stick and the situation (a launched body: air links; a dash just thrown: the rush) pick the link
    const rolledOut = modeStrikesOn() && now() / 1000 - lastRollSec < OUT_OF_ROLL_SEC && book.opensAt(now() / 1000) && !(foeLaunchedSec > 0) && !meEvade.airborne ? outOfRoll(BTN_OF[key]) : null;   // lane/fight-moves: out of a roll
    const move = mine && body ? book.pressMove(body.move, BTN_OF[key], body.onsetPage / 1000)   // P7: the body's own move, timed onset to onset
      : mine && !special && !lesser && rolledOut ? book.pressMove(MOVES[rolledOut], BTN_OF[key], now() / 1000)   // lane/fight-moves
      : mine && !special && !lesser ? book.press(BTN_OF[key], stickDirToFoe(), now() / 1000, { air: foeLaunchedSec > 0, afterDash: now() / 1000 - lastDashSec < DASH_ATTACK_SEC, airborne: meEvade.airborne, close: Vector3.Distance(player.root.position, rival.root.position) < 1.35 }) : null;
    const atk0: AttackDef = special ? SPECIAL_ATTACK : lesser ? superAttack(lesser, SPECIAL_ATTACK) : move ? attackFromMove(move, baseAtk) : baseAtk;
    const atk = mine ? atk0 : poweredAttack(atk0, foePower);   // COMBAT DIFFICULTY (2026-10-06): the rival's blow carries its power
    if (mine) striking = true; else foeStriking = true;
    if (special) {
      atkState.chi = 0;
      ctx.setHud(mine ? { chi: 0 } : { foeChi: 0 });
      banner(ctx, mine ? 'DRAGON!' : 'RIVAL DRAGON!', 0.7);
      SoundKit.play('powerUp', { pitch: 0.7 });
    }
    if (sup && sups) {   // lane/combat-hud: the call, the ledger, the stinger slot; a lesser super pays its chi and gets the director's swing
      if (lesser) { atkState.chi = meterAfter(lesser, atkState.chi, CHI_MAX); ctx.setHud({ chi: Math.round(atkState.chi) }); banner(ctx, `${sups.call(lesser)}!`, 0.7); }
      sups.start(sup, { mine, atk: () => ({ x: atkChar.root.position.x, z: atkChar.root.position.z }), def: () => ({ x: defChar.root.position.x, z: defChar.root.position.z }), windupSec: atk0.startupMs / 1000, noSwing: !lesser }, undefined, mine ? 'me' : 'foe');
    }
    SoundKit.play('whoosh', { pitch: special ? 0.8 : 1.1 });
    if (move) console.info(`[KVS-STORM] link ${move.id} (${move.clip}) weight ${move.weight}${move.air ? ' AIR' : ''}${move.launch ? ' LAUNCH' : ''}${move.slam ? ' SLAM' : ''} string ${book.history.length}${body ? ` body ${body.body} age ${Math.round(now() - body.onsetPage)}` : ''}`);
    if (move && body && book.history.length === 1) stringLabels.length = 0;   // P7: a body strike that starts a string starts its call (a lapsed string's links are not this one's)
    if (move) { stringLabels.push(move.label); if (move.ender || book.history.length === 0) { const call = stringLabels.join(' → '); stringLabels.length = 0; if (call.includes('→')) banner(ctx, `COMBO: ${call}`, 0.9); } }   // STORM: the string is CALLED when it ends — button presses in sequence are a combo you can read
    // P7: a body strike's hit beat is its contact frame (its startup is already spent in the camera's latency), never under
    // the wind-up floor; its cancel point runs from its onset, after that beat
    const hitDelay = body && move ? hitDelayMs(atk.startupMs, contactMsOf(move), now() - body.onsetPage) : atk.startupMs;
    if (mine) myImpactAt = now() + hitDelay;   // IMPROVE (2026-10-06)
    if (special && mine) dragonStart(true, hitDelay / 1000);   // WAVE 3: the DRAGON's wind-up gets its own low camera
    const swungAt = now();   // IMPROVE (2026-10-06): the dash read is measured against the swing's start
    if (body && move) { const d = Vector3.Distance(player.root.position, rival.root.position), lunge = bodyLunge(d, atk.range); if (lunge > 0) { const v = rival.root.position.subtract(player.root.position); v.y = 0; bodyShift = { v: v.normalize().scale(lunge / 0.15), left: 0.15 }; } }
    animOf(mine).strike = { weight: special ? 'finisher' : move ? move.weight : WEIGHT_OF[key], clip: atk.clip, speed: move?.speed, hitSec: hitDelay / 1000, distM: reachDist(atkChar.root.position, defChar.root.position, atk.range, animOf(!mine).tree.drawnInM), cancelFrom: move ? (body ? bodyCancelAt(now() + hitDelay, body.onsetPage, move) : now() + (STRIKE_TIMING[move.weight].cancelAt / move.speed) * 1000) : undefined, until: now() + STRIKE_MAX_SEC * 1000 };   // the tree plays it; its settle ends the swing

    // WHAT MAKES A DODGE "WELL TIMED" MEASURABLE. The window is read against the moment this strike would
    // CONNECT, so the player is rewarded for reacting to THIS attack rather than to a cooldown. Only the
    // rival's swing is announced: dodging your own strike is not a read.
    // MATRIX FOCUS: the rival's swing lands on the ROOM clock (inside Focus it takes 1/worldScale longer in real time, and the
    // dodge read is told so); mine stays on the wall clock
    if (!mine) { lastFoeRange = atk.range; foeImpactAt = now() + atk.startupMs / focus.worldScale; }
    const onHitBeat = (impactAt?: number) => {
      if (special) { if (phase !== 'fighting') dragon.abort(); else if (mine) dragon.blow(); else dragonStart(false, 0); }
      if (lesser && phase !== 'fighting') sups?.abort();   // lane/combat-hud   // WAVE 3: the blow lands — the cut moves to its impact beat (the rival's cuts in here)
      if (phase !== 'fighting') { endStrike(mine); return; }
      // P7: the rival's fist on a BODY player waits for the body's frames to cover the impact (DefenseLedger), then resolves
      // against the body's guard and slips AT the impact — at most bodyFight.DEFER_CAP_MS late. A pad player: never.
      if (!mine && impactAt === undefined && bodyDriven()) { const imp = now(); deferred.push(imp, (at) => onHitBeat(at)); return; }
      const dist = Vector3.Distance(atkChar.root.position, defChar.root.position);
      if (!mine) foeImpactAt = null;   // it landed or it did not; either way nothing is incoming now
      let outcome = impactAt !== undefined ? bodyOutcome(atk, dist, impactAt) : resolveStrike(atk, dist, defState, now());
      if (!mine && (meDashIframeSec > 0 || meEvade.rollIFrames)) outcome = 'whiff';
      // COMBAT DIFFICULTY (2026-10-13): the rival's substitution beat — my swing in flight finds nobody (Showdown's / Duel's rule)
      if (mine && now() < foeSubstituted) { outcome = 'whiff'; banner(ctx, 'THEY SUBSTITUTED!', 0.5); }
      if (!mine && outcome === 'whiff' && meDashIframeSec > 0) {
        // phase 6 — THE DASH READ: his swing went through where I was. That is the same read the roll's perfect dodge is
        // (DodgeRead), so it pays the same: the counter window, Focus, the beat. Measured before: the whiff was silent.
        // IMPROVE (2026-10-06): measured from the dash's START against this swing (was dodgeReward(0): always perfect)
        const r = dodgeReward(dashSecToImpact(lastDashSec * 1000, swungAt, impactAt ?? now()));
        if (r.perfect) { meCounter = r.counterSec; focus.gain(FOCUS.dodgeGain); ctx.juice.slowMo(0.45, Math.round(r.slowMoSec * 1000)); ctx.feel?.impact?.(0.3); tally.perfectDodges++; banner(ctx, 'PERFECT DODGE', 0.6); console.info('[KVS-DEF] perfect dodge (dash)'); }
      }   // STORM: the dash's / the roll's i-frames — he swings through where I was

      if (lesser && outcome !== 'hit') sups?.abort();   // lane/combat-hud: no blow, the cut eases out
      countBlow(perfT, mine, outcome, special || !!lesser);   // lane/fight-perf: the grade's counts
      switch (outcome) {
        case 'whiff': break;
        case 'parried': {
          atkState.staggerSec = PARRY_STAGGER_SEC;
          defState.chi = Math.min(CHI_MAX, defState.chi + 15);
          slowmoSec = SLOWMO_SEC;
          if (combatLayersOn() && phase6AudioAllowed('karate-vs')) {
            const g = SoundKit.phase6Graph();
            if (g) {
              const { duckDb } = playCombatImpact(g.ctx, g.sfx, { kind: 'parry', gainScale: 0.85 });
              if (duckDb > 0) SoundKit.impactDuck(duckDb);
            }
          } else {
            SoundKit.play('impact', { pitch: 1.6, volume: 0.5 });   // the parry ping is the one sound; the feel thud that doubled it is gone
          }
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
          if (combatLayersOn() && phase6AudioAllowed('karate-vs')) {
            const g = SoundKit.phase6Graph();
            if (g) {
              const { duckDb } = playCombatImpact(g.ctx, g.sfx, { kind: 'guard_break', gainScale: 0.9 });
              if (duckDb > 0) SoundKit.impactDuck(duckDb);
            }
          }
          SoundKit.play('crowdGroan', { volume: 0.4 });
          ctx.feel?.impact?.(0.5);   // ONE thud (the 0.5-pitch impact SFX that stacked on it is gone)
          // THE METER HEARS THE FIGHT. `mine` already says who swung, so the same event is a highlight for
          // one fighter and a blunder for the other -- reported from the one branch that knows.
          ctx.momentum.report({ kind: mine ? 'clean_hit' : 'blunder', weight: mine ? 14 : -10 });
          ctx.juice.shake(0.08, 120);
          console.info('[KVS-JUICE] guard break');
          if (fx) fx.hit(defChar.root.position.add(new Vector3(0, 1.2, 0)), atkChar.root.position, 'break'); else EffectsKit.burst(ctx.scene, defChar.root.position.add(new Vector3(0, 1.2, 0)), 'glitch');
          beatDown(!mine, defState.staggerSec);   // knock down → floor → get up inside the stagger
          ctx.setHud(mine ? { foeGuard: 0 } : { guard: 0 });
          if (mine) foeGuardHud = 0; else guardHud = 0;
          banner(ctx, mine ? 'GUARD BREAK!' : 'YOUR GUARD SHATTERED!', 0.9);
          break;
        }
        case 'hit': {
          // A PERFECT DODGE IS AN OPENING, and this is where it is spent: the counter window multiplies the
          // punish and then closes. Bounded at 1.5x by DodgeRead -- an opening, never an execute.
          // (the substitution a combo break spent leaves the rival open for SUBSTITUTION_VULN_SEC: DefenseController.counterMult)
          const counter = mine ? Math.max(counterMult(meCounter), foeSub.counterMult(now())) : 1;
          if (mine && counter > 1) { meCounter = 0; banner(ctx, 'COUNTER!', 0.7); }
          const base = applyHit(atkState, defState, atk);
          // COMBAT DIFFICULTY (2026-10-13), TUNED: a blow TAKEN builds the RIVAL's chi (ResourceMeter CHI.gains.hitTaken, Duel's 5) —
          // the stun-locked rival's way to afford the substitution out of a mashed string (ComboBreaker). The rival's only: MY chi
          // is the DRAGON's charge here, and being hit has never filled it.
          if (mine) defState.chi = Math.min(CHI_MAX, defState.chi + (CHI.gains.hitTaken ?? 0));
          const dealt = Math.round(base * counter * (mine && focus.active ? FOCUS.damageMult : 1));   // MATRIX: a Focus strike lands harder
          if (mine) focus.gain(FOCUS.hitGain);
          if (counter > 1) defState.hp = Math.max(0, defState.hp - (dealt - base));
          // A COMBO IS A ROUTE. `combo++` counted hits, so jab-jab-jab and jab-kick-heavy were worth exactly
          // the same and neither had a name. The landed strikes are recorded and their TAIL is matched against
          // the route list, so a route can complete inside a real exchange rather than only from a clean start.
          const landed = mine ? myLanded : foeLanded;
          const ratings = mine ? myRatings : foeRatings;
          // A QUICK BODY HOLDS THE ROUTE TOGETHER. FightCore's window is a fixed 1.1 s for everyone, so the
          // quickness rating bought nothing where it matters most — stringing strikes. Measured before this:
          // the landed tail was a single strike over and over and only the two-step CRUSHER ever completed.
          atkState.comboTimer = cancelWindowSec(ratings);
          landed.push(key as RouteStrike);
          if (landed.length > 6) landed.shift();
          const route = routeFor(landed, ratings);
          if (process.env.NODE_ENV === 'development' && mine) console.info(`[KVS-ROUTE] landed ${landed.join('>')}`);
          ctx.feel?.impact?.(special ? 0.6 : 0.3);   // ONE thud per connect (the impact SFX that doubled it is gone)
          ctx.momentum.report(mine ? { kind: 'clean_hit', weight: special ? 16 : 9 } : { kind: 'blunder', weight: -8 });
          if (special || key === 'heavy') { heavyPunch(ctx, special ? 'dragon' : 'heavy'); console.info(mine ? '[KVS-JUICE] heavy landed' : '[KVS-JUICE] heavy taken'); } else { ctx.juice.hitStop(key === 'kick' ? 45 : 28); console.info(mine ? '[KVS-JUICE] hit' : '[KVS-JUICE] taken'); }   // phase 5: every connect holds for its weight (the horde's rule)
          if (fx) fx.hit(defChar.root.position.add(new Vector3(0, 1.2, 0)), atkChar.root.position, hitKindOf(key, special), special ? (mine ? '#ffd36b' : '#ff4d5e') : undefined); else EffectsKit.burst(ctx.scene, defChar.root.position.add(new Vector3(0, 1.2, 0)), special ? 'glitch' : 'sparks');
          if (special) dragonBeat(mine);   // the DRAGON lands: a grade swing, speed lines, one negative frame
          if (lesser) sups?.land(lesser, mine);   // lane/combat-hud: the special's / the finisher's beat
          beatHit(!mine, mine && move?.slam ? 'finisher' : mine && move?.launch ? 'heavy' : special ? 'finisher' : WEIGHT_OF[key]);
          if (mine && move?.launch) { foeLaunchedSec = LAUNCH_AIR_SEC; console.info('[KVS-STORM] LAUNCHED — air string open'); } else if (mine && move?.air && !move.slam) foeLaunchedSec = Math.max(foeLaunchedSec, 0.5); else if (mine && move?.slam) foeLaunchedSec = 0;   // STORM: the launcher puts him up, air links keep him there, the spike brings him down   // the DRAGON launches (knockdown → floor → get up)
          knockback(ctx, defChar, atkChar.root.position, atk.knockback);
          const hud: Record<string, HudValue> = mine
            ? { foeHp: defState.hp, chi: Math.round(atkState.chi), foeChi: Math.round(defState.chi) }
            : { hp: defState.hp, foeChi: Math.round(atkState.chi) };
          let bannerText = '';
          if (route) {
            // the route's payoff lands on its LAST hit, on top of what applyHit already did
            const bonus = Math.max(1, Math.round(dealt * (route.payoff - 1) * damageScale(ratings)));
            defState.hp = Math.max(0, defState.hp - bonus);
            const shake = routeShake(route.fx);
            ctx.juice.hitStop(routeHitStopMs(route.fx));
            ctx.juice.shake(shake.amp, shake.ms);
            ctx.feel?.impact?.(route.fx === 3 ? 0.7 : 0.45);
            // a completed ROUTE is the mode's signature play -- it is what earns ON FIRE here
            if (mine) ctx.momentum.report({ kind: 'chain', weight: route.fx === 3 ? 26 : 14 });
            if (fx) fx.hit(defChar.root.position.add(new Vector3(0, 1.3, 0)), atkChar.root.position, route.fx === 3 ? 'special' : 'heavy'); else EffectsKit.burst(ctx.scene, defChar.root.position.add(new Vector3(0, 1.3, 0)), route.fx === 3 ? 'glitch' : 'sparks');
            if (combatLayersOn() && phase6AudioAllowed('karate-vs')) {
              const g = SoundKit.phase6Graph();
              if (g) {
                const hitKind = route.fx === 3 ? 'launch' : route.fx === 2 ? 'heavy' : 'light';
                const { duckDb } = playCombatImpact(g.ctx, g.sfx, { kind: hitKind, gainScale: 0.9 });
                if (duckDb > 0) SoundKit.impactDuck(duckDb);
              }
            } else {
              SoundKit.play('impact', { pitch: route.fx === 3 ? 0.72 : 0.9, volume: 0.65 });
            }
            if (route.fx === 3) SoundKit.play('crowdCheer', { volume: 0.6 });
            // the ender is what the route DOES beyond damage: a launch or a knockdown puts him on the floor
            if (route.ender !== 'stun') beatDown(!mine, route.ender === 'launch' ? 1.7 : 1.2);
            landed.length = 0;                     // a completed route is spent; start the next one
            if (mine) hud.foeHp = defState.hp; else hud.hp = defState.hp;
            if (mine) tally.routes++;
            bannerText = mine ? `${route.label}! — ${dealt + bonus} DMG` : `RIVAL ${route.label}!`;
            console.info(`[KVS-ROUTE] ${route.label} fx${route.fx} payoff ${route.payoff} bonus ${bonus} mine ${mine}`);
          } else if (atkState.combo >= 2) {
            bannerText = mine ? `COMBO x${atkState.combo} — ${dealt} DMG` : `RIVAL COMBO x${atkState.combo}`;
          }
          ctx.setHud(hud);
          if (bannerText) banner(ctx, bannerText, route ? 0.9 : 0.7);
          if (defState.hp <= 0) endRound(ctx, mine);
          // COMBAT DIFFICULTY (2026-10-13): a rival stun-locked by a long mashed chain substitutes out of it (ComboBreaker)
          else if (mine && breaker.hit(now() / 1000, runTier(), defState.chi >= SUBSTITUTION_CHI_COST)) comboBreak(ctx);
          break;
        }
      }
    };
    // IMPROVE (2026-10-06): BOTH hit beats on the game clock — mine on my clock (it was a wall-clock setTimeout, so a hit-stop,
    // a pause or the parry slow-mo never delayed it), his on the room's
    if (mine) meTimers.after(hitDelay / 1000, () => onHitBeat()); else foeTimers.after(atk.startupMs / 1000, () => onHitBeat());
  }

  /** P7: the rival's hit on a BODY player, resolved at its impact against the body's state then (DefenseLedger): a slip's
   *  i-frames whiff it (a read: the perfect dodge's pay), a raise inside the body's parry window parries it, a guard held
   *  blocks it (the guard gauge as ever), else it lands. The live guard is restored after (a break keeps it down). */
  function bodyOutcome(atk: AttackDef, dist: number, impactAt: number): ReturnType<typeof resolveStrike> {
    const bd = bodyDefenseAt(ledger, impactAt);
    if (bd.d === 'evaded' && dist <= atk.range && meState.controllable) {
      const r = dodgeReward(Math.max(0, (impactAt - bd.evadeOnset!) / 1000));
      if (r.perfect) { meCounter = r.counterSec; focus.gain(FOCUS.dodgeGain); ctx0.juice.slowMo(0.45, Math.round(r.slowMoSec * 1000)); tally.perfectDodges++; banner(ctx0, 'PERFECT DODGE', 0.6); }
      console.info('[KVS-DEF] body slip — whiff');
      return 'whiff';
    }
    // (the pad's block counts too, as it stood AT the impact: held then, or pressed inside the pad's parry window before it —
    // a pad in hand while the body drives; the review, 2026-09-26)
    const held = meState.blockHeld, press = meState.lastBlockPressMs, padPress = padBlock.pressWithin(impactAt, PARRY_WINDOW_MS);
    meState.blockHeld = bd.d === 'blocked' || padBlock.heldAt(impactAt);
    meState.lastBlockPressMs = bd.d === 'parried' || bd.d === 'guardImpact' ? impactAt : padPress ?? -1e9;
    const out = resolveStrike(atk, dist, meState, impactAt, undefined, BODY_PARRY_WINDOW_MS);
    meState.blockHeld = out === 'guardBreak' ? false : held;
    meState.lastBlockPressMs = press;
    console.info(`[KVS-DEF] body ${bd.d} → ${out} (${Math.round(now() - impactAt)} ms late)`);
    return out;
  }

  /** P7: the ledger follows the body's own guard, per packet and per frame: 'down' lets a body block go (a pad's X held keeps
   *  its own); a guard the ledger holds that the fighter has not taken up — held through the round's start, through a
   *  stagger, or its up refused in the intro — is taken up as soon as the fighter can (the body is the one playing then:
   *  the review, 2026-09-26). What a waiting hit needs is kept (deferred.oldest). */
  function bodyLedgerFrame(view: BodyView, t: number): void {
    const g = ledger.frame(view, t, deferred.oldest);
    if (g === 'down' && bodyGuard) { bodyGuard = false; if (!padBlock.held) meState.releaseBlock(); }
    else if (ledger.guardUp && !bodyGuard && phase === 'fighting' && meState.controllable) { drive.body(t); bodyGuard = true; meState.blockHeld = true; }
  }

  /** P7: one fight-read event from the body. Taken (true) only in the fight, with the player free to act; everything else
   *  (the intro, a round's end, a stagger) is refused silently — false, so the harness counts no input (a shadow-boxer
   *  between rounds gets no banner storm). */

  function onBodyEvent(ctx: ModeContext, ev: BodyEvent, view: BodyView): boolean {
    const t = now();
    bodyLedgerFrame(view, t);
    if (phase !== 'fighting') return false;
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
        console.info(`[KVS-BODY] guard ${it.up ? (it.raise ? 'raise' : 'up') : 'down'}`);
        return true;
      case 'strike':
        swing(ctx, true, TOKEN_KEY[it.token], { move: MOVES[it.move], onsetPage: it.onsetPage, body: it.body });
        return true;
      case 'evade': {
        const r = ctx.camDirector.rightFlat();
        const d = it.side === null ? Vector3.Zero() : r.scale(it.side === 'L' ? -1 : 1);   // the player's own left is the screen's left (the camera is behind)
        // (the i-frames only with the slip itself: refused on its cooldown, the slip whiffs nothing — the review, 2026-09-26:
        // a bob every 250 ms was invulnerable ~75 % of the time)
        if (!meEvade.slip(d.x, d.z)) return false;
        ledger.evade(it);
        console.info(`[KVS-BODY] ${it.form}${it.side ?? ''}`);
        return true;
      }
      case 'step': {
        const sp = stepSpace(it.dir);
        const to = rival.root.position.subtract(player.root.position); to.y = 0;
        const along = to.lengthSquared() > 1e-4 ? to.normalize() : ctx.camDirector.forwardFlat();
        const v = along.scale(sp.along).addInPlace(ctx.camDirector.rightFlat().scale(-sp.across));
        bodyShift = { v: v.scale(1 / 0.25), left: 0.25 };
        console.info(`[KVS-BODY] step ${it.dir}`);
        return true;
      }
    }
  }

  /** `why` (IMPROVE 2026-10-06): what ended it, said before the result — 'TIME' at the bell, 'BURNED!' in a pit. */
  function endRound(ctx: ModeContext, verdict: boolean | null, why?: string): void {
    if (phase !== 'fighting') return;
    setPhase('roundOver');
    // WIN-SERVER / LB family (an idle Storm Duel timed out 100–100 and the tie went to the player): a level round on the
    // clock (null) is nobody's — replayed; afterRound ends a best-of whose rounds all ran out with nobody at 2 as not won
    if (verdict === null) {
      drawnRounds++;
      slowmoSec = 0; applyTimeScales();
      endStrike(true); endStrike(false);
      ctx.setHud({ wins: myWins, foeWins });
      banner(ctx, `TIME — DRAWN ROUND ${round} — NO POINT`, Infinity);
      slam(ctx, 'TIME!');
      if (!dragon.landed) dragon.abort();
      koCue.arm({ kind: 'time', decidesMatch: false, victim: 0 }, motionPolicy().reduced);
      return;
    }
    const playerWon = verdict;
    if (playerWon) { myWins++; tally.hpLeftOnWins.push(meState.hp / meState.maxHp); } else foeWins++;
    // IMPROVE (2026-10-06): the parry slow-mo ends with the round (it only ticks in the fight, so the KO held the bodies at 0.3)
    slowmoSec = 0; applyTimeScales();
    // THE RIVAL FEELS THE SCOREBOARD NOW. Its difficulty was fixed at construction, so it fought a decider
    // exactly the way it fought round one -- the constant-opponent problem RivalNerve solved for the dunk
    // contest and nowhere else in the game. Nerve keeps the invariant: pressing when behind is paid for in
    // errors, so losing a round is never strictly better than winning one.
    // (IMPROVE 2026-10-06: applied at ROUND START now, the one place every duel mode sets it — see startRound)
    SoundKit.play(playerWon ? 'crowdCheer' : 'crowdGroan');
    if (playerWon) roundWinBeat(ctx);
    if (myWins >= ROUNDS_TO_WIN || foeWins >= ROUNDS_TO_WIN) ctx.juice.slowMo(0.4, 650);   // VISUAL PASS: the match-deciding KO falls in slow motion (animation only: the mode's clock and the result are untouched)
    endStrike(true); endStrike(false);
    animOf(!playerWon).out = true;                                   // KO: knockdown, then the floor until the next round
    animOf(playerWon).celebrateUntil = now() + CELEBRATE_SEC * 1000;
    ctx.setHud({ wins: myWins, foeWins });
    banner(ctx, `${why ? `${why} — ` : ''}${playerWon ? `ROUND ${round} — YOU` : `ROUND ${round} — THE CHAMPION`}`, Infinity);
    // WAVE 3: K.O. (or TIME) slammed on screen; a swing still winding up is cut off; a KO that is not the match's last is offered a replay
    slam(ctx, why === 'TIME' ? 'TIME!' : 'K.O.');
    if (!dragon.landed) dragon.abort();
    koCue.arm({ kind: why === 'TIME' ? 'time' : why ? 'hazard' : 'ko', decidesMatch: myWins >= ROUNDS_TO_WIN || foeWins >= ROUNDS_TO_WIN, victim: playerWon ? 1 : 0 }, motionPolicy().reduced);
    // (the next round, or the match's end, comes off the GAME clock in update() after ROUND_OVER_SEC — IMPROVE 2026-10-06:
    // it was a 2.2 s setTimeout that ran on through a pause and fired startRound on a disposed rig)
  }

  /** The round-over beat is over: the next round, or the result. */
  function afterRound(ctx: ModeContext): void {
    banner(ctx, '', 0);
    if (myWins >= ROUNDS_TO_WIN || foeWins >= ROUNDS_TO_WIN || roundsExhausted(myWins + foeWins + drawnRounds, ROUNDS_TO_WIN)) {
      setPhase('matchOver');
      const won = myWins >= ROUNDS_TO_WIN;
      SoundKit.play('whistle');
      if (won) { matchPunch(ctx); EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 2, 0)), 'confetti'); }
      // IMPROVE (2026-10-06): the rounds (myWins * 100 - foeWins * 40, as ever) plus the HP kept in the rounds won, the
      // perfect dodges and the routes, each capped (core/VersusScore — the server's ceiling reads the same file)
      const t: VersusTally = { myWins, foeWins, ...tally };
      const parts = versusScoreParts(t);
      ctx.end(won ? 'MATCH_WON' : 'MATCH_LOST', versusScore(t), { rounds: round, foeWins, hpBonus: parts.hp, perfectDodges: tally.perfectDodges, routes: tally.routes });
      return;
    }
    round++;
    startRound(ctx);
  }

  /** IMPROVE (2026-10-06): each rig's clock = Matrix Focus's scale × the parry slow-mo's, so the slow-mo slows the BODIES too
   *  (it scaled only the mode's dt: the fighters crept while their clips ran at full speed). Called when either changes. */
  let slowmoOn = false;
  function applyTimeScales(): void {
    slowmoOn = slowmoSec > 0;
    const k = slowmoOn ? SLOWMO_SCALE : 1;
    rival?.animator.setTimeScale(focus.worldScale * k); player?.animator.setTimeScale(focus.heroScale * k);
  }

  function startRound(ctx: ModeContext): void {
    brain.setRound(round);
    sups?.newRound();   // lane/combat-hud: one ultimate each, per round
    {
      // IMPROVE (2026-10-06): NERVE once per round (memoised), the OPPONENT pick (PRO = the tuned base), and a full chi
      // bar is only a special when this rival can throw the DRAGON at all
      const shift = brain.setStanding(foeWins, myWins, ROUNDS_TO_WIN);
      if (shift.label) console.info(`[KAR-NERVE] ${shift.label} (rounds ${foeWins}-${myWins})`);
      brain.setDifficulty(rivalDifficulty(BASE_RIVAL_DIFFICULTY, runTier()));
      brain.setCanSpecial(hasFightMove('dragon', foeRatings));
      // COMBAT DIFFICULTY (2026-10-06): nothing here reads the line, so a read is a guard, never a sidestep; and the rival's
      // POWER for the pick (hp, damage, guard — FightCore.rivalPower), on before resetRound fills the HP
      brain.setStepping(false);
      foePower = rivalPower(RIVAL_POWER_BASE.karateVs, runTier());
      applyRivalPower(foeState, foePower);
      knock.clear();
      // the rival's dash, and the beats still waiting from the last round (IMPROVE 2026-10-06: never cleared before)
      foeDash = null; foeTimers.clear(); meTimers.clear();
      breaker.reset(); foeSub = new DefenseController(); foeSubstituted = 0;   // COMBAT DIFFICULTY (2026-10-13): a new round, a new string
      foeResource.max = hasFightMove('dragon', foeRatings) ? CHI_MAX : Infinity;
    }
    meState.resetRound(); foeState.resetRound(); book.reset(); xBtn.reset(); padBlock.reset(); queuedKey = null; meDash = null; meDashIframeSec = 0; meDashUntil = 0; foeLaunchedSec = 0; rival.root.position.y = 0;   // STORM
    deferred.clear(); ledger.reset(); bodyShift = null; lastRollSec = -1e9;   // P7
    player.root.position.set(0, 0, 2.2);
    rival.root.position.set(0, 0, -2.2);
    player.root.rotation.y = Math.atan2(rival.root.position.x - player.root.position.x, rival.root.position.z - player.root.position.z);
    rival.root.rotation.y = wrapYaw(player.root.rotation.y + Math.PI);   // a ROUND START is a cut, not a turn: they are placed facing each other
    resetAnim(meAnim); resetAnim(foeAnim);
    striking = false; foeStriking = false; slowmoSec = 0; applyTimeScales();
    koCue.cancel(); dragon.cancel(); cin?.cancel();   // WAVE 3: a new round starts on the play camera
    // WAVE 3: the first round of a match opens on the fighting-game intro (a walk-in, the name plates); then the same round-start beat
    if (round === 1 && !introPlayed && cin && motionPolicy().travel) { beginWalkIn(ctx); return; }
    readyBeat(ctx);
  }

  /** IMPROVE (2026-10-06): THE ROUND-START BEAT — "ROUND n" while they square up, then FIGHT! and control (update()). */
  function readyBeat(ctx: ModeContext): void {
    setPhase('ready');
    guardHud = 100; foeGuardHud = 100; timeHud = ROUND_SEC;
    ctx.setHud({
      hp: meState.hp, foeHp: foeState.hp, foeHpMax: foeState.maxHp, guard: 100, foeGuard: 100,   // lane/combat-hud: foeHpMax, the rival's powered body (the shared bars scale to it)
      chi: 0, foeChi: 0, round: `${round}`, wins: myWins, foeWins, timeLeft: ROUND_SEC,
      hint: KVS_HINT,
    });
    banner(ctx, round === 1 ? 'BEST OF 3 — ROUND 1' : round === ROUNDS_TO_WIN * 2 - 1 ? `FINAL ROUND` : `ROUND ${round}`, Infinity);
    slam(ctx, roundCall());
    SoundKit.play('whoosh', { pitch: 0.7, volume: 0.35 });
  }

  // ── WAVE 3: THE FIGHT INTRO (round 1) — a walk-in on a low camera for each fighter, a name plate each, then a wide two-shot that eases
  // into the play camera; combat/fightShots owns where the camera stands. Skippable by any press; none under reduced motion. The round
  // card (ROUND 1, READY_SEC) and FIGHT! follow it exactly as before — only the time before them is new (FIGHT_INTRO_SEC, round 1).
  function beginWalkIn(ctx: ModeContext): void {
    introPlayed = true; introT = 0; introBeat = '';
    setPhase('walkIn');
    banner(ctx, '', 0);
    ctx.setHud({
      intro: 'foe', foeName: 'THE CHAMPION', foeSub: (TIER_PROFILES[runTier()]?.name ?? 'PRO').toUpperCase(),
      meName: 'YOU', meSub: blendName(readBlend()).toUpperCase(),
    });
    SoundKit.play('whoosh', { pitch: 0.55, volume: 0.3 });
    cin?.play((live) => { const f = fightIntroAt(introT, MARK_ME, MARK_FOE, live); return { shot: f.shot, letterbox: f.letterbox }; }, () => ({ x: 0, y: 0, z: 0 }));
    tickWalkIn(ctx, 0);
  }
  function tickWalkIn(ctx: ModeContext, dt: number): void {
    introT += dt;
    const f = fightIntroAt(introT, MARK_ME, MARK_FOE, LIVE0);
    player.root.position.set(f.mePos.x, 0, f.mePos.z); rival.root.position.set(f.foePos.x, 0, f.foePos.z);
    const beat = f.plate ?? (introT >= FIGHT_INTRO.foeSec + FIGHT_INTRO.meSec ? 'wide' : '');
    if (beat !== introBeat) { introBeat = beat; ctx.setHud({ intro: beat }); }
    fx?.clearAuras(); knock.tick(dt); faceEachOther(dt);
    // they walk toward each other: the tree's walk loop, stride matched to the speed
    const dz = MARK_FOE.z - MARK_ME.z, dn = Math.abs(dz) || 1;
    animate(dt, f.meMps > 0 ? WALK_SPEED01 : 0, f.foeMps > 0 ? WALK_SPEED01 : 0, myDashVelS.set(0, 0, (dz / dn) * f.meMps), foeVelS.set(0, 0, (-dz / dn) * f.foeMps));
    if (introT >= FIGHT_INTRO_SEC || phaseSec > BUDGET_SEC.walkIn) endWalkIn(ctx, false);
  }
  function endWalkIn(ctx: ModeContext, skipped: boolean): void {
    player.root.position.set(MARK_ME.x, 0, MARK_ME.z); rival.root.position.set(MARK_FOE.x, 0, MARK_FOE.z);
    if (skipped) cin?.stop(); else cin?.cancel();
    introBeat = ''; ctx.setHud({ intro: '' });
    readyBeat(ctx);
  }

  // ── WAVE 3: THE DRAGON CUT — the super move's own camera (combat/dragonCutter). MY dragon cuts in at the wind-up and holds for the
  // blow; the RIVAL's cuts in at the blow only (the wind-up is the telegraph the player reads on the play camera). Never under reduced motion.
  function dragonStart(mine: boolean, windupSec: number): void {
    if (!cin || !motionPolicy().travel) return;
    dragonBy = mine ? 'me' : 'foe'; dragonSide = -dragonSide;
    dragon.start(windupSec, dragonSide, !mine);
    cin.play((live) => {
      const a = (dragonBy === 'me' ? player : rival).root.position, d = (dragonBy === 'me' ? rival : player).root.position;
      return dragon.frame({ x: a.x, z: a.z }, { x: d.x, z: d.z }, live);
    }, () => ({ x: (player.root.position.x + rival.root.position.x) / 2, y: 0, z: (player.root.position.z + rival.root.position.z) / 2 }));
  }

  /** IMPROVE (2026-10-06): the beat is over — the fight is on. */
  function fight(ctx: ModeContext): void {
    setPhase('fighting');
    banner(ctx, 'FIGHT!', 0.6);
    slam(ctx, 'FIGHT!');
    SoundKit.play('whistle', { volume: 0.5 });
    ctx.feel?.impact?.(0.25);
  }

  return {
    modeId: 'karate-vs', mood: 'dojoWarm', camPreset: 'fight',
    // WAVE 3: a KO that is not the match's last replays once (combat/koReplay); the cast is the two fighters (not the onlookers)
    replay: true,
    replayCast: () => ({ bodies: [player.root, rival.root] }),
    // MOVEMENT PLAY P7: the body's own strikes, guard, slips and steps (the cut line's switch: bodyFightFlags)
    ...(BODY_FIGHT.karate_vs ? { body: { claims: FIGHT_CLAIMS, lines: FIGHT_CARD_LINES }, onBody: onBodyEvent } : {}),

    async load(ctx: ModeContext) {
      // ship pass 4: the venue spec (with its baked map) first; the kit venue only if no spec
      arena = readCombatArena('karate_vs');
      console.info(`[ARENA] karate_vs · ${describeArena(arena)}`);
      modeVenue = mountVenue(ctx, 'karate_h2h', { keepGameplayCamera: true, arena });
      if (!modeVenue) VenueKit.buildDojo(ctx.scene);
      arenaHandle?.dispose(); arenaHandle = buildArena(ctx.scene, arena);
      fx?.dispose(); fx = mountCombatFx(ctx.scene); pres?.dispose(); pres = mountPresentation(ctx.scene, ctx.lights?.pipeline);
      cin?.dispose(); cin = mountCinemaRig(ctx.scene, ctx.camera);   // WAVE 3: the cinematic camera layer
      sups?.dispose(); sups = combatUltimatesOn('karate_vs') ? mountSuperDirector({ mode: 'karate_vs', scene: ctx.scene, camera: ctx.camera, pres, juice: ctx.juice, cin }) : null;   // lane/combat-hud
      dragon.cancel(); koCue.reset(); introPlayed = false; introT = 0; introBeat = '';
      // outside the arena's walls. IMPROVE (2026-10-06): the ring was max(halfX, halfZ) + 2.6 — at ARENA_SCALE the Foundry's
      // corner reached past it; combat/arenas crowdRing keeps it clear of a box's corner too, and arenas.test holds it
      // IMPROVE (2026-10-06): a phone gets KVS_PHONE_ONLOOKERS of them (every fourth spot of the same ring) — each is a full
      // animated rig (~6 draws and a skeleton); a desktop keeps its 7
      const spots = crowdRing(arena, CROWD_GAP.karate_vs, 14, CROWD_PHASE.karate_vs).map((p) => new Vector3(p.x, 0, p.z));
      crowd = new Onlookers(ctx.scene, ctx.scene.metadata?.felTier === 'mobile' ? spots.filter((_, i) => i % 4 === 0).slice(0, KVS_PHONE_ONLOOKERS) : spots, '#3B2A52');
      player = await CharacterLibrary.spawn(ctx.scene, CFG.heroUrl, {
        position: new Vector3(0, 0, 2.2), yawRad: Math.PI, startClip: IDLE_CLIP,   // BIOMECH-WAVE2 G1/G3: they SPAWN facing each other — the round start used to be a 180° yaw snap on both bodies
      });
      ring?.dispose(); ring = mountPlayerRing(ctx.scene, player.root, { color: '#38bdf8', icon: readPlayerIcon() });   // PLAYER RING: the guard gauge at the feet, the creator glyph beside it
      neverBindPose(player.animator, IDLE_CLIP);
      installSafePlay(player.animator, 'karate-vs-player');
      ctx.groundLock?.track(player.root, player.skeleton);

      rival = await CharacterLibrary.spawn(ctx.scene, CFG.heroUrl, {
        position: new Vector3(0, 0, -2.2), yawRad: 0, tint: '#8b1e2d', startClip: IDLE_CLIP,
        ...duelRivalSpawn(),   // quality plan #5 (art.duelRivalClean, 0 = nothing added): no cyan bands hung on the rival's bones
      });
      neverBindPose(rival.animator, IDLE_CLIP);
      installSafePlay(rival.animator, 'karate-vs-rival');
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
      mePosture = mountPostureLayer(ctx.scene, player.skeleton, player.root, () => feedFor(meBio, () => rival, meMotion, 1 - meState.guard / GUARD_MAX), 'KVS-PP');
      foePosture = mountPostureLayer(ctx.scene, rival.skeleton, rival.root, () => feedFor(foeBio, () => player, foeMotion, 1 - foeState.guard / GUARD_MAX), 'KVS-PP-FOE');
      if (process.env.NODE_ENV === 'development') {
        const dev = (window as unknown as { __FEL_DEV__?: { combatPosture?: unknown } }).__FEL_DEV__;
        if (dev) dev.combatPosture = { me: () => mePosture?.layer.get() ?? null, foe: () => foePosture?.layer.get() ?? null, bio: () => ({ me: { ...meBio }, foe: { ...foeBio } }), aim: () => { const a = chestOf(rival); return { x: a.x, y: a.y, z: a.z }; } };   // BIOMECH-WAVE2 probes
      }

      meState = new FighterState(100);
      foeState = new FighterState(100);
      if (process.env.NODE_ENV === 'development') (ctx.scene.metadata ??= {}).kvsProbe = { setChi: (v: number) => { meState.chi = v; }, setFoeHp: (v: number) => { foeState.hp = v; }, phase: () => phase, wins: () => [myWins, foeWins] };   // WAVE 3: the proof rig stages a full DRAGON and a one-hit KO (dev builds only)
      // IMPROVE (2026-10-06): the shared RivalCombatBrain (the RivalFightBrain inside it, plus a chi bar it SPENDS — a dash
      // when it is far out), as Showdown and Duel fight with. Its default moves are KARATE_ATTACKS' three.
      brain = new RivalCombatBrain({ difficulty: BASE_RIVAL_DIFFICULTY, canSpecial: hasFightMove('dragon', foeRatings) });
      // read once at mount — a style cannot change mid-fight, and re-deriving it per strike would be work
      // on the hot path for a value that never moves
      myAttacks = styleAttacks(KARATE_ATTACKS, blendTraits(readBlend()), MIN_STARTUP_SEC * 1000);
      round = 1; myWins = 0; foeWins = 0; drawnRounds = 0; matchLatch = false; heavyAt = 0;
      // IMPROVE (2026-10-06): a fresh match — the clocks, the banner, the tally
      clock = 0; meTimers.clear(); foeTimers.clear(); bannerSlot.clear(); foeDash = null;
      tally.hpLeftOnWins = []; tally.perfectDodges = 0; tally.routes = 0; timeHud = -1; guardHud = -1; foeGuardHud = -1;
      myLanded = []; foeLanded = [];
      // lane/fight-perf: the Performance Grade's live tally (the end stats' shape plus the perf… counts); dropped in dispose
      resetFightTally(perfT, now());
      perfDrop?.(); perfDrop = perfLiveSource('karateVersus', () => ({ rounds: round, foeWins, perfectDodges: tally.perfectDodges, routes: tally.routes, ...fightTallyStats(perfT, now()), perfScore: myWins, perfOpp: foeWins }));
      (ctx.scene.metadata ??= {}).perfTally = () => perfLiveSnapshot('karateVersus');   // lane/fight-perf: the phone rig reads the played run's tally
      // IMPROVE (2026-10-06): MY ratings come off the PRQ band the harness carries (a guest / RECOVERING = the baseline);
      // `?fight=` still overrides them so the earned routes and the DRAGON can be driven and measured.
      myRatings = ratingsForBand(ctx.prqBand);
      if (typeof window !== 'undefined') {
        const q = new URLSearchParams(window.location.search).get('fight');
        const v = Number(q);
        if (Number.isFinite(v) && v > 0) {
          myRatings = ratingsFrom({ agility: v, speed: v, flexibility: v, power: v, strength: v, mental: v });
          console.info(`[KVS-STYLE] ratings quickness ${myRatings.quickness.toFixed(0)} force ${myRatings.force.toFixed(0)} (override)`);
        }
      }

      SoundKit.startAmbient('dojo');
      EffectsKit.ambient(ctx.scene, 'dojo');
      ctx.heroRef.current = player.root;
      ctx.objectiveRef.current = rival.root.position;
      ctx.camDirector.snapTo(player.root.position, rival.root.position);
      assertSpawned(ctx.scene, { hero: player.root, minWorldMeshes: 5, modeId: 'karate-vs' });

      setPhase('intro');
      ctx.setHud({ hp: 100, foeHp: 100, chi: 0, foeChi: 0, round: '1', wins: 0, foeWins: 0, timeLeft: ROUND_SEC, hint: KVS_HINT });
      banner(ctx, 'BEST OF 3 — THE CHAMPION', Infinity);
      // IMPROVE (2026-10-06): round 1 starts on the first frame of play (update()), not on a 1.8 s setTimeout from load —
      // that ran out on the READY card and outlived a dispose
    },

    onInput(ctx: ModeContext, e: FelInput) {
      ctx0 = ctx;   // bug sweep 2026-10-14: stickDirToFoe reads ctx0.camDirector, and update() is what used to set it — a stick push and an attack in the first playing frame, before any update(), threw
      SoundKit.unlock();
      if (e.t === 'button' && sups?.swallow(e.pressed)) return;   // lane/combat-hud: a press skips a playing stinger
      if (e.t === 'stick' && e.side === 'L') { stickX = e.x; stickY = e.y; }
      // P7: who is driving — a real press or push is the pad's (the body's own outputs carry src 'body')
      if (e.src !== 'body' && ((e.t === 'button' && e.pressed) || (e.t === 'stick' && Math.hypot(e.x, e.y) > 0.35))) drive.pad(now());
      if (e.t === 'trigger' && e.side === 'R') focusHeld = e.value > 0.35;   // MATRIX FOCUS
      if (e.t === 'stick' && e.side === 'R') { lookX = e.x; lookY = e.y; }   // MODE-STICK-FACE: R stick → the director's look orbit
      if (phase === 'walkIn') { if (e.t === 'button' && e.pressed && e.btn !== 'START') endWalkIn(ctx, true); return; }   // WAVE 3: any press skips the intro (and is not a strike)
      if (phase !== 'fighting' || !meState.controllable) return;

      if (e.t === 'button' && e.pressed) {
        if (e.btn === 'A') swing(ctx, true, 'jab');
        if (e.btn === 'B') swing(ctx, true, 'kick');
        if (e.btn === 'Y') swing(ctx, true, 'heavy');
        if (e.btn === 'X') { meState.pressBlock(now()); padBlock.press(now()); xBtn.press(now() / 1000); }   // STORM: the press arms the parry AND starts the tap clock   // the tree shows the block (blockHeld → block_hold)
        // L1 ROLLS and R1 JUMPS. The four face buttons are spoken for (A jab, B kick, Y heavy, X guard), so
        // the new verbs go on the shoulders rather than overloading a strike -- the same reasoning the dunk
        // contest's CALL went to L1 for. A neutral stick rolls BACKWARDS: the panic input should be the
        // defensive one.
        if (e.btn === 'L1' && wallRun) wallKickOff(ctx);   // MATRIX: the kick off the wall
        else if (e.btn === 'L1' && meState.controllable && focus.active && !wallKick && phase === 'fighting' && tryWallRun(ctx)) { /* MATRIX: up onto the wall */ }
        else if (e.btn === 'L1' && meState.controllable && !wallKick) {
          // IMPROVE (2026-10-06): the neutral roll goes AWAY from the rival, as the note above says. It rolled along the
          // camera's forward — which, the fight camera sitting behind me, is the line TO him (stick-up: closing in).
          const dir = Math.hypot(stickX, stickY) > 0.2
            ? ctx.camDirector.forwardFlat().scale(-stickY).addInPlace(ctx.camDirector.rightFlat().scale(stickX))
            : neutralRollDir(ctx);
          if (meEvade.roll(dir.x, dir.z)) {
            // THE REWARD IS A READ, NOT A PRESS (DodgeRead). The window is binary: dodging early pays
            // NOTHING, because any payout for a mistimed press makes mashing optimal again.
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
              tally.perfectDodges++;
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
      if (e.t === 'button' && !e.pressed && e.btn === 'X') { padBlock.release(now()); if (!bodyGuard) meState.releaseBlock(); const g = xBtn.release(now() / 1000); if (g === 'tap' || g === 'double') tryDash(ctx, g === 'double'); }   // STORM: a tap is the dash, a double the chakra dash, a hold was the guard (P7: a body guard still up keeps the block)
    },

    update(ctx: ModeContext, dt: number) {
      ctx0 = ctx;
      if (sups?.hold(dt)) return;   // lane/combat-hud: an ultimate's clip stinger holds the fight (combat.clipStingers; never at 0)
      sups?.step(dt);
      phaseSec += dt;
      clock += dt;   // IMPROVE (2026-10-06): the mode's game clock (banners)
      { const b = bannerSlot.tick(clock); if (b !== null) ctx.setHud({ banner: b }); }
      { const bv = ctx.body?.(); if (bv) bodyLedgerFrame(bv, now()); deferred.flush(ledger, now()); }   // P7: the body's deferred hits
      crowd?.update(dt);
      fx?.tick(dt); arenaHandle?.tick(dt);   // VISUAL PASS: the hit FX and the arena's flames / flicker run in every phase (the arena ticked only in the fight)
      if (slamLeft > 0) { slamLeft -= dt; if (slamLeft <= 0) ctx.setHud({ slam: '' }); }   // WAVE 3
      if (dragon.step(dt) === 'aborted') cin?.stop();   // WAVE 3: the DRAGON's camera, on the mode's clock (a cut whose blow never came eases out)
      // IMPROVE (2026-10-06): the phase beats on the game clock — round 1 on the first frame of play, FIGHT! after the
      // round-start beat, the next round after the KO pause (setTimeouts before: a pause did not hold them, a dispose did
      // not cancel them)
      if (phase === 'intro') { startRound(ctx); return; }
      if (phase === 'walkIn') { tickWalkIn(ctx, dt); return; }   // WAVE 3: the fight intro (round 1)
      if (phase === 'roundOver' && !dragon.active && !cin?.active) { const plan = koCue.step(dt); if (plan) { cin?.cancel(); dragon.cancel(); playKoReplay(ctx, plan); } }   // WAVE 3: a KO replay, a beat after the fall
      if (phase === 'ready' && phaseSec >= READY_SEC) fight(ctx);
      else if (phase === 'roundOver' && phaseSec >= ROUND_OVER_SEC) { afterRound(ctx); return; }
      if (phaseSec > BUDGET_SEC[phase]) {
        // the round clock running out is the BELL, not a fault: TIME, and the round goes to whoever has more HP left
        if (phase === 'fighting') { console.info('[KVS] time — round decided on HP'); SoundKit.play('whistle'); endRound(ctx, timeOutVerdict(meState.hp, foeState.hp), 'TIME'); }
        else { console.warn(`[FEL-WATCHDOG] karate-vs stuck in "${phase}" — auto-advancing`); if (phase === 'roundOver') afterRound(ctx); }
        return;
      }
      if (phase !== 'fighting') { fx?.clearAuras(); knock.tick(dt); faceEachOther(dt); animate(dt, 0, 0); return; }   // the trees still run: the loser holds the floor, the winner celebrates (IMPROVE 2026-10-06: a KO's slide finishes)
      // IMPROVE (2026-10-06): the round clock on screen, pushed only when the second changes
      { const left = Math.max(0, Math.ceil(ROUND_SEC - phaseSec)); if (left !== timeHud) { timeHud = left; ctx.setHud({ timeLeft: left }); } }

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
      if (phase !== 'fighting') return;   // a beat just ended the round

      meState.tick(sdtHero); foeState.tick(sdtRoom);
      if (fx) { fx.aura('me', player.root, auraLevel(meState.chi, CHI_MAX), '#ffd36b'); fx.aura('foe', rival.root, auraLevel(foeState.chi, CHI_MAX), '#ff4d5e'); }   // VISUAL PASS: the full-chi aura (DRAGON ready)
      breaker.track(dt, animOf(true).strike);   // COMBAT DIFFICULTY (2026-10-13): the links of my string (ComboBreaker; each swing is its own strike object)
      // A route must not complete across two unrelated exchanges: when FightCore closes the combo window it
      // zeroes `combo`, so the landed sequence is dropped on the same beat.
      if (meState.combo === 0 && myLanded.length) myLanded = [];
      if (foeState.combo === 0 && foeLanded.length) foeLanded = [];

      // player movement — lock-on: always face the rival, stick strafes/closes.
      // MODE-STICK-FACE (2026-09-07): the stick is CAMERA-relative. The fight camera fits both fighters from behind the
      // player, so its flat forward IS the line to the rival — up closes, down retreats, right is SCREEN right. The old
      // world-axis read (x, 0, y) was right only while the camera looked exactly down −z; once it had swung round the
      // rival (it does, every exchange) stick-right ran screen-LEFT (measured Δscreen −2.5 m). No axis is flipped.
      // IMPROVE (2026-10-06): into scratch vectors (moveVel, the dash's velocity) — they were new Vector3s every frame
      const camF = ctx.camDirector.forwardFlat(), camR = ctx.camDirector.rightFlat();
      const moveVel = moveVelS.set(camF.x * -stickY * MOVE_SPEED + camR.x * stickX * MOVE_SPEED, 0, camF.z * -stickY * MOVE_SPEED + camR.z * stickX * MOVE_SPEED);
      weighStep(moveVel, player.root.position, rival.root.position);   // backing off is slower than closing
      lastMyVel = meDash ? myDashVelS.set(meDash.dir.x * DASH.speed, 0, meDash.dir.z * DASH.speed) : moveVel;   // FREE RUN
      // the roll outranks the stick: while it owns the body the stick is ignored entirely, which is the
      // commitment that makes it a read rather than a better walk
      const rollVel = meEvade.update(sdtHero); if (meEvade.rolling) lastRollSec = now() / 1000;
      meCounter = tickCounter(meCounter, sdtHero);
      let mySpeed01 = moveVel.length() / MOVE_SPEED;   // the INTENT, striking or not: a strike that runs out under a held stick settles straight into the guard step
      if (meDash || rollVel || !meState.controllable || striking || meState.blockHeld) myFeetS.setAll(0);   // a walk resumes from rest
      if (meDash) {   // STORM: the dash owns the body — a burst, or the chakra dash that homes on the rival and stops a reach short
        if (meDash.homing) { const tx = rival.root.position.x - player.root.position.x, tz = rival.root.position.z - player.root.position.z, d = Math.hypot(tx, tz); if (d <= DASH.homingStopM) meDash.left = 0; else meDash.dir.set(tx / d, 0, tz / d); }
        const k = (meDash.homing ? DASH.homingSpeed : DASH.speed) * sdtHero;
        player.root.position.addInPlaceFromFloats(meDash.dir.x * k, 0, meDash.dir.z * k);
        arenaClamp(player.root.position, arena);
        meDash.left -= sdtHero; if (meDash.left <= 0) meDash = null;
        mySpeed01 = 1;
      } else if (rollVel) {
        player.root.position.addInPlaceFromFloats(rollVel.x * sdtHero, rollVel.y * sdtHero, rollVel.z * sdtHero);
        modeVenue?.constrain(player.root.position);
        arenaClamp(player.root.position, arena);
        mySpeed01 = 0;
      } else if (meState.controllable && !striking && !meState.blockHeld) {
        const p = player.root.position, bx = p.x, bz = p.z;
        stepFeet(myFeetS, moveVel, sdtHero);
        p.addInPlaceFromFloats(myFeetS.x * sdtHero, 0, myFeetS.z * sdtHero);
        arenaClamp(p, arena);
        if (sdtHero > 0 && Math.hypot(myFeetS.x, myFeetS.z) >= 0.3 && Math.hypot(p.x - bx, p.z - bz) / sdtHero < 0.3) mySpeed01 = 0;   // pinned on the boundary: no stepping on the spot
      }
      // P7 AUTO-SPACING: a body player has no stick — a strike out of range closes a little, a step in / out / across moves
      // the fighter; a stick past its dead zone always wins
      if (bodyShift) {
        if (Math.hypot(stickX, stickY) > 0.35 || !meState.controllable) bodyShift = null;
        else { const step = Math.min(sdtHero, bodyShift.left); player.root.position.addInPlaceFromFloats(bodyShift.v.x * step, 0, bodyShift.v.z * step); arenaClamp(player.root.position, arena); bodyShift.left -= step; if (bodyShift.left <= 0) bodyShift = null; }
      }

      ring?.set(meState.guard / GUARD_MAX);   // PLAYER RING: the guard gauge
      meDashIframeSec = Math.max(0, meDashIframeSec - sdtHero);   // STORM ticks
      if (queuedKey) {   // STORM: the queued link fires at the cancel point (or the settle), and goes stale after 0.4 s
        const st = animOf(true).strike;
        if (meEvade.rolling) queuedKey.at = now();   // lane/fight-moves
        else if (now() - queuedKey.at > 400) queuedKey = null;
        else if (!striking || (st && st.cancelFrom !== undefined && now() >= st.cancelFrom)) { const k = queuedKey.key, b = queuedKey.body; queuedKey = null; swing(ctx, true, k, b); }
      }
      if (foeLaunchedSec > 0) { foeLaunchedSec = Math.max(0, foeLaunchedSec - sdtRoom); rival.root.position.y = launchHeight(1 - foeLaunchedSec / LAUNCH_AIR_SEC); if (foeLaunchedSec === 0) rival.root.position.y = 0; }
      // rival AI
      if (!tickMatrix(ctx, sdtHero)) player.root.position.y = meEvade.height;   // the arc is EvadeMoves'; nothing here integrates gravity — unless the wall run / kick owns the body (MATRIX)
      if (arena.hazards.length) tickHazards(ctx, sdtRoom);
      // IMPROVE (2026-10-06): the rival reads my openings — a dash, a roll, my swing past its impact (its recovery)
      const meOpen = !!meDash || meEvade.rolling || (striking && myImpactAt !== null && now() > myImpactAt);
      // IMPROVE (2026-10-06): the shared RivalCombatBrain — the same reads, plus a chi bar it spends on a dash when far out
      foeResource.value = foeState.chi;
      const action = brain.decide(sdtRoom, rival.root.position, player.root.position, foeState, striking, foeResource, -1, meOpen);
      // IMPROVE (2026-10-06): the brain says block or parry; the press is stamped for it (a held block no longer parries a jab by accident)
      if (action.block && !foeState.blockHeld) foeState.pressBlock(guardPressMs(now(), action.guard, myImpactAt !== null ? myImpactAt - now() : null));
      if (!action.block && foeState.blockHeld) foeState.releaseBlock();
      if (action.attack) swing(ctx, false, action.attack);
      if (action.spend === 'dash' && !foeDash && foeState.controllable && !foeStriking && foeState.chi >= RIVAL_DASH_CHI) {
        const tx = player.root.position.x - rival.root.position.x, tz = player.root.position.z - rival.root.position.z, d = Math.hypot(tx, tz);
        if (d > 1e-3) {
          foeState.chi -= RIVAL_DASH_CHI; ctx.setHud({ foeChi: Math.round(foeState.chi) });
          foeDash = { dx: tx / d, dz: tz / d, left: DASH.sec };
          SoundKit.play('whoosh', { pitch: 1.1, volume: 0.35 });
          console.info('[KVS-STORM] rival dash');
        }
      }
      let foeSpeed01 = Math.min(1, Math.hypot(action.moveX, action.moveY));   // the brain's INTENT, striking or not — the strike's settle lands on the step, not a one-frame stance
      const foeVel = foeVelS.set(action.moveX * MOVE_SPEED * 0.92, 0, -action.moveY * MOVE_SPEED * 0.92);   // IMPROVE (2026-10-06): scratch
      weighStep(foeVel, rival.root.position, player.root.position);
      if (foeDash || !foeState.controllable || foeStriking || foeState.blockHeld) foeFeetS.setAll(0);
      lastFoeVel = foeVel;   // FREE RUN
      if (foeDash) {   // IMPROVE (2026-10-06): the rival's dash owns its body — a burst at me that stops a reach short (the power dash's stop)
        const r = rival.root.position, step = DASH.speed * sdtRoom;
        r.addInPlaceFromFloats(foeDash.dx * step, 0, foeDash.dz * step);
        arenaClamp(r, arena);
        foeVel.set(foeDash.dx * DASH.speed, 0, foeDash.dz * DASH.speed);
        foeDash.left -= sdtRoom;
        if (foeDash.left <= 0 || Math.hypot(player.root.position.x - r.x, player.root.position.z - r.z) <= DASH.homingStopM || !foeState.controllable) foeDash = null;
        foeSpeed01 = 1;
      } else if (foeState.controllable && !foeStriking && !foeState.blockHeld) {
        const r = rival.root.position, bx = r.x, bz = r.z;
        stepFeet(foeFeetS, foeVel, sdtRoom);
        r.addInPlaceFromFloats(foeFeetS.x * sdtRoom, 0, foeFeetS.z * sdtRoom);
        arenaClamp(r, arena);
        foeSpeed01 = sdtRoom > 0 && Math.hypot(foeFeetS.x, foeFeetS.z) >= 0.3 && Math.hypot(r.x - bx, r.z - bz) / sdtRoom < 0.3 ? 0 : foeVel.length() / MOVE_SPEED;   // the step only while the body moves
      }

      faceEachOther(dt);
      // guard HUD trickle (regen is invisible otherwise). IMPROVE (2026-10-06): pushed only when a value changes — every
      // push was a React setState on the host
      { const g = Math.round(meState.guard), fg = Math.round(foeState.guard); if (g !== guardHud || fg !== foeGuardHud) { guardHud = g; foeGuardHud = fg; ctx.setHud({ guard: g, foeGuard: fg }); } }
      ctx.camDirector.look(lookX, lookY, dt);
      ctx.camDirector.update(player.root.position, moveVel, rival.root.position);
      animate(dt, mySpeed01, foeSpeed01, moveVel, foeVel);
    },

    dispose() {
      mePosture?.dispose(); mePosture = null; foePosture?.dispose(); foePosture = null;
      crowd?.dispose(); crowd = null;
      modeVenue?.dispose?.(); modeVenue = null; arenaHandle?.dispose(); arenaHandle = null; wallRun = null; wallKick = null;
      fx?.dispose(); fx = null; pres?.dispose(); pres = null;
      sups?.dispose(); sups = null;   // lane/combat-hud
      perfDrop?.(); perfDrop = null;   // lane/fight-perf
      cin?.dispose(); cin = null; dragon.cancel(); koCue.reset();   // WAVE 3
      ring?.dispose(); ring = null;
      // IMPROVE (2026-10-06): nothing outlives the mode — the hit beats waiting on either clock, the slides, the banner
      meTimers.clear(); foeTimers.clear(); knock.clear(); bannerSlot.clear(); foeDash = null; meDash = null; queuedKey = null;
      player?.dispose(); rival?.dispose(); SoundKit.stopAmbient();
    },
  };
})();

// HUD CONTRACT (bare values — bezel decorates):
//   hp / foeHp (0-100), guard / foeGuard (0-100), chi / foeChi (0-100),
//   round (string), wins / foeWins (number), banner, hint.
