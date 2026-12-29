// SurfBreakMode v5 — REPLACES the M44 file. The wave finally barrels
// (rideWorlds v3 ships alongside):
//   THE BARREL — the funnel opens only inside a wave's barrel section
//     (surfLineup), not on a fixed clock. Riding the pocket while it's open doubles flow
//     gain and the score trickle ("IN THE BARREL"); hold it ≥1.5s and
//     exiting banks a +250 "BARRELED!" bonus. The tube visibly breathes —
//     you can SEE when the wave is hollow.
//   BUOYS — four fixed obstacles in the lineup; hitting one is a wipeout,
//     same recovery flow as falling behind the wave. Weaving matters now.
// Everything from M44 kept: pocket flow, cutbacks, grabs, the 140-unit
// rider/wave lockstep wrap (E24's fix).

import { stepSpeedFov } from '../core/SpeedFov';
import { BoostKit } from '../core/BoostKit';          // FINISH-RELEASE: the shared boost is the surge now
import { BoostFx } from '../premium/BoostFx';
import { BoostPads } from '../visual/BoostPads';
import { MomentumBus } from '../core/MomentumBus';
import { Vector3, Color3, Axis, type AbstractMesh } from '@babylonjs/core';
import type { ModeContext, ModeDefinition } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import { buildRig, TrickMachine, TRICKS, type BoardRig } from './boardCore';
import { buildSurfBreak, WAVE_SPEED, WAVE_LAP, WAVE_FACE_LEN, type RideWorld } from './rideWorlds';
import { readBoardVenue } from '../nexus/boardVenues';   // three breaks, three seas
import { assertSpawned } from '../core/FrameGuard';
import { BoardAnimTree } from '../anim/boardTree';
import { mountPostureLayer, type PostureLayer } from '../anim/PostureLayer';
import { BoardTrickLayer } from '../anim/BoardTrickLayer';   // TRICK POSE (2026-09-15): tricks recognisable on sight
import { boardPose, boardBank, lookAhead, BOARD_INPUT_IDLE, type BoardPostureInput } from '../core/BoardPosture';
import { BoardStyle } from '../core/boardStyle';   // boards-fun (2026-12-21): the trick book, the SPECIAL meter, the mixed line
import { upgradeFor } from '../core/boardTrickUps';   // 2026-12-16: the same press again takes the trick up a rung
import { trickFor, airTrickFor, asTrickDef, heldTrickDir, basePts as trickPts, SURF_TRICKS, type BoardTrick } from '../core/BoardTricks';   // the named vocabulary
import { angulate } from '../core/DynamicPosture';   // a rider ANGULATES: the board banks, the spine comes back out of it
import { SoundKit } from '../audio/SoundKit';
import { EffectsKit } from '../visual/EffectsKit';
import { Onlookers } from '../visual/Onlookers';
import { RIDE_CONFIG as CFG } from './modeConfigs';
import { mountVenueProps, type VenuePropsHandle } from '../visual/VenueProps';
import { refuse } from '../core/Refusal';            // MECHANICS PASS: a press that cannot act is answered
import { BOARD_PACE } from '../core/BoardMovement';   // WALLS + SPEED (2026-09-15): the shared +35% board pace
import { REPEAT_DECAY } from '../core/ComboChain';   // the same THPS repeat decay the skate and free-run chains use
import { SurfSpray } from '../premium/SurfSpray';   // SURF OCEAN: crest mist, rail spray, splashes
import { ReplayGate } from './boardMoments';   // vis-board (wave 2): which moment earns the replay
// MOVEMENT PLAY P8 (2026-09-26): the body's grab in the air, a quarter-turn on the face (the CUTBACK) or in the air (a spin)
import { RideIntents, rideOf, rideLines, type RideIntent } from '../core/rideBody';
import { spinTrickFor } from '../core/rideTricks';
import { HeatScore, scoreWave } from '../core/SurfHeat';
// IMPROVE (2026-10-06): the owner-picked surf items. The pieces skate and snow added on this lane, reused — the one banner on
// the mode's clock (BannerQueue), the HUD that sends only what moved (HudDelta), the coyote (gameFeel.Coyote), the air-left fit
// (skateScore.fitToAir) — and the surf rules themselves, pure and tested (./surfBreak).
import { BannerQueue, BANNER_PRIO } from '../core/BannerQueue';
import { HudDelta } from './rideHud';
import { Coyote } from '../core/gameFeel';
import { applyInertialBlend } from '../anim/inertialize';   // GAMEPLAY-CLEAN-7
import { fitToAir, skateAirBudget } from './skateScore';
import {
  SURF_GRAB, surfGrabFor, grabFits, surfAirLeft, neutralCutSign, pocketBar, barrelVerdict, tubeRead, BuoyWatch, NEAR_MISS_PTS,
  TrimCoach, swellWorth, setCall, rideCounts, type BuoySpot,
  surfFaceMoveFor, faceShapeAt,
} from './surfBreak';

const RUN_SEC = 90;
/** vis-board: a banked line this big (points) is a highlight at all; a barrel is worth its bonus plus the time held in it. */
const REPLAY_LINE_PTS = 250;
/** phase 10: the score that wins a session without a barrel */
const SURF_WIN_SCORE = 800;
/** How fast a cutback comes around. ~0.4s to complete the turn. */
const CUTBACK_RATE = 6;
/** The camera preset's resting fov, captured on the first frame after load and restored to by SpeedFov. */
let baseFov: number | null = null;

export const POCKET = { min: 1, max: 9 };
/** WALLS + SPEED (2026-09-15): +35% with the other boards (was 9) — the ceiling the surge and the lens normalise against.
 *  BOARD-SPEED (2026-09-21): it rides the shared pace now (9 × BOARD_PACE = 14.4), so the next pace change reaches surf too. */
export const MAX_FORWARD_SPEED = 9 * BOARD_PACE;
/** (The plain X grab's trick-layer shape — an indy — and the named X grabs live in ./surfBreak: SURF_GRAB, SURF_GRABS.) */
/** How far past the bottom of the face the rider may drift before the rail holds them (m) — the wave catches up anyway. */
export const FLAT_LEASH = 8;
/** Wave-relative drift (m/s): stalled on the flat the wave gains this much on you; the face's slide under the lip; the
 *  stick's trim up / drop down; the buried rail's drive. */
/** BOARD-SPEED (2026-09-21): what the RIDER does — trim up, drop in, drive off the rail — moves with the shared pace
 *  (+18.5% with skate and snow). What the WAVE does (flat / slide / trim) does not: the wave is the wave. */
const RIDE_PACE = BOARD_PACE / 1.35;
export const DRIFT = { flat: -1.2, slide: 0.9, trim: 0.6, climb: 2.4 * RIDE_PACE, drop: 2.2 * RIDE_PACE, rail: 2.6 * RIDE_PACE };
export const BARREL_HOLD_SEC = 1.5;
/** IMPROVE (2026-10-06, item 7): a wipe puts the rider back on the wave this long after (s) — on the mode's own clock. */
export const RESPAWN_SEC = 1.6;
export const BARREL_BONUS = 250;
/** Carve depth at which the rider commits and starts SPENDING flow. */
export const SURGE_CARVE = 0.85;
/** Flow burned per second while surging. */
export const SURGE_DRAIN = 45;
/** Extra m/s the surge buys above the normal ceiling. */
export const SURGE_SPEED_BONUS = 4;

/** Ceiling on the flow meter. */
export const FLOW_MAX = 200;
/** Flow gained per second riding the pocket (doubled inside the tube). */
export const FLOW_FILL_PER_SEC = 28;
export const SurfBreakMode: ModeDefinition = (() => {
  let world: RideWorld, waveLipAt: (t: number) => Vector3, barrelActive: (t: number) => boolean;
  let activeProfile: () => { label: string; worth: number } = () => ({ label: 'RUNNER', worth: 1 });
  const heat = new HeatScore();
  let waveMoves: { label: string; difficulty: number }[] = [];
  let riddenTube = 0;
  // IMPROVE (2026-10-06, items 8 / 9 / 20): THE SWELL. A new swell under the rider (rideWorlds' swellSeq) is a new wave: the
  // repeat list clears, the last ride is judged, the set is called and its worth multiplies the wave moves.
  let swellSeq: () => number = () => 0;
  let swellSeen = 0, swellsRidden = 0;
  const replayGate = new ReplayGate();   // vis-board (wave 2)
  let worth = 1;
  /** When the ride being judged started (a respawn or a new swell starts the next). */
  let rideStartT = 0;
  let faceHeightAt: (x: number, z: number, t: number) => number;
  // deep runs light the building here too, not only on a skateboard (boardCore.TrickMachine)
  let trickMomentum = new MomentumBus();
  let props: VenuePropsHandle | null = null, propsGone = false;   // ship pass 4: CC0 prop dressing (visual/venuePropSets.ts)
  let rig: BoardRig, tricks: TrickMachine;
  let crowd: Onlookers;
  let t = 0, timeLeft = RUN_SEC, flow = 0;
  let stickX = 0, stickY = 0, carve = 0;
  const rideIntents = new RideIntents();   // MOVEMENT PLAY P8
  let bodySynced = false;   // MOVEMENT PLAY P8: the body's quarters count from the first frame of play (rideIntents.sync)
  const bodyStats = { grabs: 0, spins: 0, cutbacks: 0, last: '' };
  // phase 8 — THE PUMP: a drop→climb rhythm on the face (stick forward, then back, inside PUMP_WINDOW_SEC) is DRIVE. The
  // grammar's 'pump down the face for speed' had no payoff of its own; the trim alone moved the rider up and down.
  let pumpBoost = 0, pumpSign = 0, pumpAt = -9, pumps = 0;
  /** Seconds inside the current barrel with the stick or R2 working; the share that makes a barrel RIDDEN. */
  let barrelWorked = 0;
  const BARREL_WORK_SHARE = 0.35;
  /** wave-relative forward drift (m/s): forward speed = WAVE_SPEED + rel (ARENA-10PHASE P3) */
  let rel = 0;
  let lookX = 0, lookY = 0;   // R stick → camera look (MODE-STICK-FACE family, 2026-09-07)
  /** Where the board is turning TO. A cutback is a carve, not a pivot. */
  let yawTarget = 0;
  /** MECHANICS PASS: one wave move at a time (the carve finishes first), and repeats on this wave pay less. */
  let waveMoveUntil = 0;
  let faceMove: string | null = null;   // 2026-12-16: the move being shown on the face (surfBreak.faceShapeAt)
  const waveMoveRepeats = new Map<string, number>();
  const WAVE_MOVE_LOCK_SEC = 0.55;
  /** phase 7: lateral speed INTO the channel wall that is a wipe rather than a turn-back (a hard carve tops ~4 m/s). */
  const SURF_EDGE_SLAM_MS = 4.5;
  const PUMP_WINDOW_SEC = 1.15, PUMP_DRIVE = 1.8, PUMP_DECAY = 1.1;
  const SURF_LATERAL_MAX = 7;
  let ended = false, wipedOut = false;
  /** IMPROVE (2026-10-06, item 7): seconds until the wiped rider is put back (−1: not waiting). It was a 1600 ms setTimeout that
   *  ignored hit-stop, kept running after the session ended and the mode was disposed, and then moved the rig and the camera. */
  let respawnT = -1;
  // IMPROVE (2026-10-06, items 2 / 7): ONE BANNER, queued and ticked on the mode's clock (skate's BannerQueue) — every flash here
  // owned a setTimeout clear, so a cutback's 600 ms clear wiped "IN THE BARREL", and the timers outlived the mode.
  const banners = new BannerQueue();
  function bannerFlash(ctx: ModeContext, text: string, ms: number, prio: number = BANNER_PRIO.beat): void {
    if (banners.show(text, ms, prio)) ctx.setHud({ banner: banners.text });
  }
  /** IMPROVE (2026-10-06, item 2): the per-frame HUD (time, flow, boost, pocket, tube) goes out only when a value moved — each
   *  setHud is a React render in the board host, and time, boost and flow went out every frame. */
  const hudOut = new HudDelta();
  function pushHud(ctx: ModeContext, patch: Record<string, string | number | boolean | null>): void {
    const d = hudOut.diff(patch);
    if (d) ctx.setHud(d);
  }
  /** IMPROVE (2026-10-06, item 4): scratch vectors — the pads' placement and the camera's lead were three `new Vector3` and a
   *  `scale()` a frame. */
  const padAt = new Vector3(), leadVel = new Vector3(), camFwd = new Vector3();
  /** IMPROVE (2026-10-06, item 6): seconds until the beach crowd is checked against the lens again. */
  let crowdCullT = 0;
  /** IMPROVE (2026-10-06, item 11): COYOTE on the lip pop (gameFeel.Coyote, skate's and snow's 110 ms). Contact on the face
   *  flickers, and A popped only when grounded that very frame. TUNED. */
  const coyote = new Coyote();
  let wasGrounded = true, leftGroundAt = 0, jumpedAt = 0;
  /** IMPROVE (2026-10-06, item 18): an X the air could not hold — its release ends nothing (snow's POLISH-2 rule). */
  let xRefused = false;
  /** IMPROVE (2026-10-06, item 14): the buoys, watched — the one in the line is lit and pinged, a close pass pays. */
  const buoyWatch = new BuoyWatch();
  let buoySpots: BuoySpot[] = [];
  let buoyMeshes: AbstractMesh[] = [];
  /** IMPROVE (2026-10-06, item 19): the first wave teaches the trim and the pump. */
  const coach = new TrimCoach();
  let lapsSeen = 0;
  let barrelSec = 0, inBarrel = false, barrels = 0;
  let surging = false;
  // BOOST (FINISH-RELEASE, 2026-09-14): the surge used to fire by burying the carve past SURGE_CARVE and burning FLOW —
  // a boost you could not hold back, on the carve trigger. It is the shared BoostKit now: riding the pocket and landing
  // wave tricks fill it, the held R1 (RB · Shift · BOOST pill) burns it, and FLOW goes back to being the score meter.
  let boostKit = new BoostKit();
  let boostFx: BoostFx | null = null;
  let boostPads: BoostPads | null = null;
  let boostHeld = false;
  /** Surf's pads ride the wave: across the face at these x, this far into the pocket. */
  const PAD_XS = [-14, 0, 14];
  const PAD_POCKET_U = 5.5;
  // ANIM-READABILITY (2026-09-07): ONE owner of the rider's clips. The per-frame play(...) here cut every one-shot a
  // frame later (grab 0.13 s, landing 0.13 s; the air one-shot ran out mid-flight and flashed the idle; steering had no
  // lean at all). The BoardAnimTree holds beats and settles one-shots; the mode feeds it state — stick = lean, a
  // cutback leans into its turn, the buried rail is the tuck, the wipe is the bail held through the reset.
  let animTree: BoardAnimTree;
  // BIOMECH-WAVE2 (2026-09-09) — the game-wide bar on the wave (SPEC-FEL-BIOMECH-GAMEWIDE G1–G6). Measured on 2942860:
  //   G1/G5  no clip in the board suite keys the thoracic chain or the head, so the surfer's chest held the last carve
  //          and his eyes pointed down the root yaw — including inside the TUBE, where he looked at the wall instead
  //          of out the end of it. The Posture Poses layer now carries the body per ride window and puts the eyes on a
  //          point down the line (and the barrel gets its own window: crouched under the lip, chest open, eyes out).
  //   G6     the CUTBACK — the mode's signature move, and the whole reason `yawTarget` exists — had NO LEAN in it. The
  //          only thing that rolled the rider was GroundRide's `−steer · 0.28` off the raw stick, and a cutback is
  //          fired on B with the stick anywhere: the board came round 90° with the body standing straight up on it.
  //          Measured over the frames where a carve CLIP is playing, the body was upright (< 3° of roll) on 25/146 of
  //          them before and 7/145 after. The roll reads the same lean the clip does now, scaled by speed
  //          (BoardPosture.boardBank).
  let posture: { layer: PostureLayer; dispose(): void } | null = null;
  let trickLayer: BoardTrickLayer | null = null;
  let style = new BoardStyle('surf'), styleHud = '';
  const bio: BoardPostureInput = { ...BOARD_INPUT_IDLE };
  /** The lean the tree and the body BOTH ride (the stick, or the cutback coming around). */
  let rideLean = 0;
  let bailBeatT = 0, landBeatT = 0, airT = 0, cutbackUntil = 0;
  let edgeHit = false;   // phase 7: one edge read per contact
  let lastLanding: 'clean' | 'sketchy' = 'clean';   // phase 6: which landing beat the tree plays
  // SURF OCEAN (2026-09-15): the living sea's per-frame step, and the water answering the rider
  let updateSea: (dt: number, camera: ModeContext['camera']) => void = () => {};
  let spray: SurfSpray | null = null;
  let lastYaw = 0;
  const BAIL_BEAT_SEC = 1.55, LAND_BEAT_SEC = 0.4;   // the wipe resets the rider at 1.6 s
  const CUTBACK_LEAN_SEC = 0.5;                      // the board leans into a cutback for as long as it comes around
  function driveAnim(dt: number): void {
    if (landBeatT > 0) { landBeatT -= dt; if (landBeatT <= 0) animTree.clearBeat('land_clean', 'land_sketchy'); }
    if (bailBeatT > 0) { bailBeatT -= dt; if (bailBeatT <= 0) animTree.clearBeat('bail'); }
    airT = rig.rider.grounded ? 0 : airT + dt;   // a flicker of lost contact on the wave is not air
    // the stick is intent; a cutback leans into its turn while it comes around (the yaw spring alone would read a
    // released steer as a counter-carve for a few frames)
    const turning = yawTarget - rig.char.root.rotation.y;
    const cutbackLean = t < cutbackUntil && Math.abs(turning) > 0.15 ? Math.sign(turning) : 0;
    rideLean = !rig.rider.grounded ? 0 : Math.abs(stickX) > 0.3 ? stickX : cutbackLean;
    const speed01 = Math.min(1, rig.rider.vel.length() / MAX_FORWARD_SPEED);
    const airborne = !rig.rider.grounded && (airT > 0.1 || rig.rider.vel.y > 0.5);
    // one object, two consumers: the tree picks the clip, the posture layer picks the body under it
    bio.speed01 = speed01; bio.pushing = false; bio.lean = rideLean; bio.airborne = airborne;
    bio.grabHeld = tricks.grabHeld; bio.flipping = tricks.flipping; bio.spinning = tricks.spinning;
    bio.grinding = rig.rider.grinding !== null; bio.manual = false;
    bio.landing = landBeatT > 0; bio.bailing = bailBeatT > 0; bio.tucking = carve > 0.5;
    bio.barrelled = inBarrel;
    animTree.update({
      speed01, pushing: false,
      lean: rideLean,
      airborne,
      grabHeld: tricks.grabHeld, flipping: tricks.flipping, spinning: tricks.spinning,
      grinding: rig.rider.grinding !== null, manual: false,
      landing: landBeatT > 0 ? lastLanding : 'none', bailing: bailBeatT > 0, tucking: carve > 0.5,
    });
  }

  /**
   * IMPROVE (2026-10-06, item 10): THE AIR LEFT, seconds — the face under the rider (the wave's own height function), his rise,
   * and the face falling away under him as he drifts down it (its slope × his wave-relative drift). Airs were judged against a
   * fixed 0.7 s, so Y threw a full air with 0.05 s left and graded it a bail. 0 on the face.
   */
  function airLeftNow(): number {
    if (rig.rider.grounded) return 0;
    const p = rig.char.root.position;
    const under = faceHeightAt(p.x, p.z, t);
    const dropPerM = under - faceHeightAt(p.x, p.z + 1, t);
    return surfAirLeft(p.y - Math.max(0, under), rig.rider.vel.y, Math.max(0, dropPerM) * Math.max(0, rel));
  }

  /** IMPROVE (2026-10-06, items 8 / 9 / 19 / 20): a new swell is under the rider — the last ride is over, the repeat list is
   *  fresh, the set is called and its worth is what the wave moves pay at; the second wave ends the first wave's lesson. */
  function onSwell(ctx: ModeContext): void {
    const first = swellsRidden === 0;
    swellsRidden++;
    const p = activeProfile();
    // item 20: the set is called first, so the last wave's score (a quieter banner) follows it rather than being replaced by it
    // (the first call is the bezel's alone: the venue's name is up)
    if (!first) bannerFlash(ctx, setCall(p), 1200, BANNER_PRIO.news);
    if (!first && !wipedOut) judgeRide(ctx, false);   // judged at the LAST swell's worth (a wipe already judged its ride)
    waveMoveRepeats.clear();                            // item 8: a new wave, a fresh list
    worth = swellWorth(p);
    pushHud(ctx, { swell: setCall(p).replace(/^SET: /, '') });
    if (!first) { const c = coach.finish(); if (c !== null) pushHud(ctx, { coach: c }); }
    console.info(`[SURF-SWELL] ${p.label} ×${worth} (wave ${swellsRidden})`);
  }

  /**
   * IMPROVE (2026-10-06, item 9): EVERY RIDE IS JUDGED. A wave was judged only on a wipeout or a banked barrel and then locked
   * until the next wipe, so a clean session of cutbacks and airs judged nothing, and the `heat` it published was never drawn.
   * A ride ends at a wipeout or when the next swell takes over (and at the horn); each one that was a ride (surfBreak.rideCounts)
   * is scored by SurfHeat and the heat — the best three, a real heat's format — is on the HUD and the end card.
   */
  function judgeRide(ctx: ModeContext, wiped: boolean): void {
    if (rideCounts(waveMoves.length, riddenTube, t - rideStartT)) {
      const score = scoreWave({
        selectionQuality01: Math.max(0, Math.min(1, worth / 1.8)),
        maneuvers: waveMoves,
        tubeSec: riddenTube,
        wipedOut: wiped,
      });
      heat.addWave(score);
      ctx.setHud({ heat: heat.total, waves: heat.waveCount });
      if (!wiped) bannerFlash(ctx, `WAVE ${score.toFixed(1)} · HEAT ${heat.total.toFixed(1)}`, 1300, BANNER_PRIO.beat);
      console.info(`[SURF-HEAT] wave ${score} (${wiped ? 'wiped' : 'ridden'}) moves ${waveMoves.length} tube ${riddenTube.toFixed(1)} → heat ${heat.total}`);
    }
    waveMoves = [];
    riddenTube = 0;
    rideStartT = t;
  }

  function wipeout(ctx: ModeContext, why: string, lipZ: number): void {
    // (IMPROVE 2026-10-06, item 8: the repeat list is the SWELL's now — it clears when a new one arrives, never on a wipe, which
    // paid a rider for falling: after the first wave every cutback decayed to nothing unless you wiped out)
    spray?.splash(rig.char.root.position, 1.2);   // SURF OCEAN: the fall throws the water
    console.info(`[SURF-WIPE] call: ${why}${wipedOut ? ' (already down — ignored)' : ''} | u ${(rig.char.root.position.z - lipZ).toFixed(1)} x ${rig.char.root.position.x.toFixed(1)} rel ${rel.toFixed(1)} pump ${pumpBoost.toFixed(1)}`);   // A+ P0 probe: punches are checked against accepted calls
    if (wipedOut) return;
    judgeRide(ctx, true);
    wipedOut = true;
    tricks.bail();
    // A+ P0 juice (PM brief BOARD-A-PLUS-P0, 2026-09-06): the wipe HITS — hit-stop + shake + ONE low thud (replaces the bare
    // feel.impact, whose thud would double). Once per wipe: this whole function is gated by wipedOut. No hang slowMo.
    ctx.juice.hitStop(50);
    ctx.juice.shake(0.12, 160);
    SoundKit.play('impact', { pitch: 0.6, volume: 0.7 });
    console.info('[SURF-JUICE] wipeout punch');
    SoundKit.play('crowdGroan', { volume: 0.5 });
    EffectsKit.burst(ctx.scene, rig.char.root.position.clone(), 'dust');
    bannerFlash(ctx, why, RESPAWN_SEC * 1000, BANNER_PRIO.news);
    flow = 0; barrelSec = 0; inBarrel = false; barrelWorked = 0;
    pushHud(ctx, { flow: 0, tube: null, tubeOk: null });
    respawnT = RESPAWN_SEC;   // IMPROVE (2026-10-06, item 7): update() counts it down on the mode's clock
  }

  /** IMPROVE (2026-10-06, item 7): the rider back on the wave — what the wipe's setTimeout did, run from update(). */
  function respawn(ctx: ModeContext): void {
    respawnT = -1;
    {
      rel = 0;
      // phase 7 (measured): a wipe AT the channel wall respawned at the wall, facing back up the line (the mirrored yaw), and
      // the Rider's own carve accel along that yaw put him behind the crest inside a second — 15 wipes in a row at the edge.
      // The respawn is inside the break, facing down the line.
      const inside = Math.max(-(world.bound - 12), Math.min(world.bound - 12, rig.char.root.position.x));
      // phase 8 (measured): the respawn used the lip's z from the FRAME OF THE CALL — 1.6 s later the wave had moved 7.2 m, so
      // the rider came back 1.2 m BEHIND the crest and wiped again, every 1.6 s, until the clock ran out (14 in a row after
      // one buoy). The respawn reads the lip where it is now.
      rig.char.root.position.set(inside, 0, waveLipAt(t).z + 6);
      rig.char.root.rotation.y = 0; yawTarget = 0; cutbackUntil = 0;
      // A reposition is a teleport, not motion — the camera must follow it in one
      // step rather than lerping across the gap with the rider out of frame.
      ctx.camDirector.snapTo(rig.char.root.position, waveLipAt(t));
      rig.rider.vel.set(0, 0, 0);
      wipedOut = false;
      rideStartT = t;        // a new ride starts (item 9)
      buoyWatch.reset();     // the buoys are approached afresh from here (item 14)
    }
  }

  /** vis-board (wave 2): offer a moment to the replay gate (the session's best, never near the horn) and play it, skippably. */
  function replayMoment(ctx: ModeContext, kind: string, weight: number, sec: number): void {
    const plan = replayGate.consider(t, { kind, weight, floor: REPLAY_LINE_PTS, sec }, timeLeft);
    if (!plan) return;
    console.info(`[SURF-REPLAY] best ${kind} ${weight} (${plan.lastSeconds.toFixed(1)} s)`);
    void ctx.highlight?.({ lastSeconds: plan.lastSeconds, angles: ['low', 'side', 'follow'] });
  }

  function bankBarrel(ctx: ModeContext): void {
    // (IMPROVE 2026-10-06, item 13: the rule, pure and tested — surfBreak.barrelVerdict — and drawn while it runs: tubeRead)
    const verdict = barrelVerdict(barrelSec, barrelWorked, BARREL_HOLD_SEC, BARREL_WORK_SHARE);
    if (verdict === 'short') { barrelSec = 0; inBarrel = false; barrelWorked = 0; return; }
    // MECHANICS PASS (2026-09-15): the board trims itself into the pocket hands-off, so the barrel paid 250 to a rider with the
    // pad down (idle probe, run 2). A barrel is RIDDEN: it banks only when the rider worked the tube — trimmed with the stick
    // or drove with R2 for a real share of the time inside. Otherwise it is said, and pays nothing.
    if (verdict === 'unworked') {
      barrelSec = 0; inBarrel = false; barrelWorked = 0;
      refuse(ctx, 'RIDE THE TUBE — TRIM OR DRIVE IN IT');
      return;
    }
    barrelWorked = 0;
    barrels++;
    waveMoves.push({ label: 'BARREL', difficulty: 4 });
    tricks.score += BARREL_BONUS;
    // (IMPROVE 2026-10-06, item 9: a barrel no longer closes the wave's judging — the ride goes on, and is judged when it ends)
    SoundKit.play('score', { pitch: 1.3 });
    SoundKit.play('crowdCheer', { volume: 0.5 });
    // The 'surf' preset's own note reads "barrel treatment = tightest (set via
    // pulse when in the tube)" -- an intent that was written down and never
    // wired. pulse() is a push-in of up to 32% on the follow distance, which is
    // exactly that treatment. The run's biggest moment now looks different as
    // well as sounding different.
    ctx.camDirector.pulse(1, 0.6);
    // A+ P0: ONE punch feel — this used to call feel.impact twice back to back (two thuds, two freezes). One feel hit + a soft shake.
    ctx.feel?.impact?.(0.45);
    ctx.juice.shake(0.08, 140);
    console.info('[SURF-JUICE] barrel bank');
    EffectsKit.burst(ctx.scene, rig.char.root.position.add(new Vector3(0, 1.2, 0)), 'net');
    spray?.splash(rig.char.root.position.add(new Vector3(0, 0.5, 2.2)), 1.1);   // vis-board (wave 2): the barrel spits — a curtain of spray out of the tube's mouth as the rider exits
    ctx.setHud({ score: tricks.score });
    bannerFlash(ctx, `BARRELED! +${BARREL_BONUS}`, 900, BANNER_PRIO.news);
    replayMoment(ctx, 'barrel', BARREL_BONUS + Math.round(barrelSec * 40), Math.min(4, barrelSec + 0.6));   // vis-board: the barrel, from inside the water's level
    barrelSec = 0; inBarrel = false;
  }

  /** A wave move (the B list), paid, and turned the way the rider asked — the pad's B + dir and (MOVEMENT PLAY P8) a body's
   *  quarter-turn on the face share it, so the rules are one: one move at a time, the repeat decay, the drawn-out turn carved
   *  in update(). The caller has checked the face and the lock. */
  function waveMove(ctx: ModeContext, wave: BoardTrick, turnSign: number): void {
    const rep = waveMoveRepeats.get(wave.id) ?? 0;
    waveMoveRepeats.set(wave.id, rep + 1);
    waveMoveUntil = t + WAVE_MOVE_LOCK_SEC; faceMove = wave.id;
    // only the reverts swing the board round; a floater or a tube ride holds the line
    if (wave.kind === 'revert') {
      yawTarget += Math.PI * 0.5 * turnSign;
      cutbackUntil = t + CUTBACK_LEAN_SEC;
    }
    waveMoves.push({ label: wave.label, difficulty: wave.difficulty });
    // IMPROVE (2026-10-06, item 20): THE SWELL'S WORTH PAYS. surfLineup documents `worth` as the "multiplier on everything
    // scored on it" (1.0 / 1.35 / 1.8) and only the heat read it; a wave move on the CAVE pays ×1.8 now. TUNED.
    const paid = Math.round((trickPts(wave) + Math.round(flow / 4)) * REPEAT_DECAY[Math.min(rep, REPEAT_DECAY.length - 1)] * worth);
    tricks.score += paid;
    // IMPROVE (2026-10-06, item 15): A WAVE MOVE IS A LINK. It paid straight into the score and never touched the combo, so
    // cutback → air → snap was three separate scores. It joins the open chain now (TrickMachine.link): the air after it lands at
    // the multiplier it raised, and the move's own points go on paying at once as they always did — only what the chain adds on
    // top (paid × (multiplier − 1)) rides the pot, and is lost with it on a wipe. TUNED.
    const chained = paid > 0 ? tricks.link(wave.label, paid, true) : 0;
    if (rep < 2) boostKit.earn(wave.difficulty >= 3 ? 'trickBig' : 'trickSmall');
    ctx.feel?.impact?.(wave.difficulty >= 3 ? 0.2 : 0.12);
    SoundKit.play('whoosh', { pitch: 1.5, volume: 0.35 });
    ctx.juice.scorePop(rig.char.root.position.add(new Vector3(0, 2, 0)), chained > 0 ? `+${paid} +${chained} CHAIN` : `+${paid}`, rep ? '#94a3b8' : '#ffd75e');
    ctx.setHud({ score: tricks.score });
    const label = `${wave.label}${worth > 1 ? ` ×${worth}` : ''}`;
    bannerFlash(ctx, rep ? `${label} · REPEAT ×${rep + 1}` : label, 600);
  }

  /** MOVEMENT PLAY P8: the body's verbs, polled against the game's own air and face (lib/babylon/core/rideBody). */
  function bodyVerbs(ctx: ModeContext): void {
    const view = ctx.body?.() ?? null;
    // (a quarter read before the first frame of play — the turn into the stance at READY — is never a cutback: review fix)
    if (!bodySynced) { rideIntents.sync(view); bodySynced = true; }
    for (const it of rideIntents.poll(view, { airborne: !rig.rider.grounded, onFace: rig.rider.grounded })) bodyVerb(ctx, it, view);
  }
  function bodyVerb(ctx: ModeContext, it: RideIntent, view: ReturnType<NonNullable<ModeContext['body']>>): void {
    if (it.kind === 'grab') { tricks.start(TRICKS.grab); trickLayer?.start(SURF_GRAB); bodyStats.grabs++; bodyStats.last = 'GRAB'; return; }
    if (it.kind === 'grabEnd') { tricks.endGrab(); trickLayer?.release(); return; }
    if (it.kind !== 'spin') return;
    if (it.where === 'air') {
      // IMPROVE (2026-10-06, item 10): the spin the air that is LEFT can finish (it was judged against a fixed 0.7 s)
      const left = airLeftNow();
      const t2 = fitToAir((b) => spinTrickFor('surf', it.dir, b), skateAirBudget(airT, left), left);
      if (!t2) return;
      tricks.start(asTrickDef(t2)); trickLayer?.start(t2);
      bannerFlash(ctx, t2.label, 560);
      bodyStats.spins++; bodyStats.last = t2.label;
      console.info(`[SURF-BODY] ${it.dir} quarter in the air → ${t2.label}`);
      return;
    }
    // ON THE FACE: the CUTBACK — the B list's revert, turned the way the body turned (frontside = the rider's toe side:
    // right for a left lead, left for a right lead, the carve's own sign), under the same rules a press has (one move at a
    // time, repeat decay: the pad's own waveMove) — a body's press is never refused out loud
    if (wipedOut || t < waveMoveUntil || !rig.rider.grounded) return;
    const wave = SURF_TRICKS.find((x) => x.id === 'cutback')!;
    waveMove(ctx, wave, (it.dir === 'fs' ? 1 : -1) * (rideOf(view)?.steerSign ?? 1));
    bodyStats.cutbacks++; bodyStats.last = wave.label;
    console.info(`[SURF-BODY] ${it.dir} quarter on the face → CUTBACK`);
  }

  return {
    modeId: 'surf', camPreset: 'surf',
    hideRingInPlay: true,
    intro: 'walkIn',   // vis-board (wave 2): a crane over the break, then the surfer on the face; the first input skips it (the board trims itself in until then)
    replayDof: false,  // vis-board: the DOF mount flattens the frame (core/ModeHarness.replayDof)
    replay: true,      // vis-board (wave 2): the best barrel or banked line, replayed from the water (ctx.highlight)
    // MOVEMENT PLAY P8: the card — the floor's lines, then the grab, the cutback and the spin this mode reads itself
    body: { lines: rideLines('surf') },
    // Per-venue light and horizon, read at mount (see SkateRunMode). This is also what finally mounts the painted
    // OCEAN backdrop — a sea, a pier and palms that had existed in Backdrops.ts since M61 and were reachable from
    // no mood at all, so every break sat under Venice's city skyline.
    get mood() { return readBoardVenue('surf').mood; },
    get backdrop() { return readBoardVenue('surf').sky; },

    async load(ctx: ModeContext) {
      // ONE BUS PER MOUNT, OWNED BY THE HARNESS. This mode built its own, which worked and was
      // INAUDIBLE: the crowd swell and the tier sting are bound to the harness's bus, and there was
      // exactly one onTierChange subscriber in the game. Same reports, same weights, now heard.
      trickMomentum = ctx.momentum;
      // module-scope state outlives a mount: a remount must re-read the preset's fov, not the last run's.
      baseFov = null;
      const venue = readBoardVenue('surf');
      const built = buildSurfBreak(ctx.scene, POCKET, venue);
      // IMPROVE (2026-10-06): the run's own state — the one banner, the HUD's memory, the heat (it was module state and carried
      // one mount's waves into the next), the swell, the respawn, the coyote, the buoys, the lesson
      banners.clear(); hudOut.reset(); heat.waves = [];
      bannerFlash(ctx, `${venue.name} · ${venue.sub}`, 2200, BANNER_PRIO.news);
      world = built.world; waveLipAt = built.waveLipAt; barrelActive = built.barrelActive; faceHeightAt = built.faceHeightAt;
      activeProfile = built.activeProfile; swellSeq = built.swellSeq;
      waveMoves = []; riddenTube = 0; rideStartT = 0; swellSeen = 0; swellsRidden = 0; worth = 1; waveMoveRepeats.clear();
      respawnT = -1; crowdCullT = 0; wasGrounded = true; leftGroundAt = 0; jumpedAt = 0; xRefused = false;
      buoyWatch.reset(); coach.reset();
      buoySpots = world.obstacles.map((o) => ({ x: o.pos.x, z: o.pos.z, radius: o.radius }));
      buoyMeshes = built.buoys;
      for (const m of buoyMeshes) { m.overlayColor = new Color3(1, 0.25, 0.2); m.overlayAlpha = 0.55; m.renderOverlay = false; }
      updateSea = built.updateSea;
      spray?.dispose(); spray = new SurfSpray(ctx.scene, undefined, (ctx.scene.metadata as { felTier?: string } | null)?.felTier === 'mobile');   // vis-board: a phone's foam wake is lighter
      propsGone = false; void mountVenueProps(ctx.scene, 'surf-break').then((h) => { if (propsGone) h?.dispose(); else props = h; });
      // IMPROVE (2026-10-06, item 3): the Gate-0 "validation" spawn is gone — a whole hero body loaded at y −1000, its bone count
      // compared with an empty if, and disposed: a full character load for nothing (skate's item 1). The rider is the real
      // check: buildRig spawns it and assertSpawned below fails loudly if it is not there.
      // ARENA-10PHASE P3: spawn IN the pocket (the lip starts at z −50; was z −22 = 28 m out on the flat with nothing under
      // the board for the first 6 s), and glue the rider to the face on the way down it (the wave face falls away faster
      // than one frame of gravity, exactly like the pitched piste — see RiderCfgOverrides.stickDown).
      rig = await buildRig(ctx, CFG.heroUrl, new Vector3(0, 0, -50 + POCKET.min + 3), 0, world.ground, '#ffd75e', 'surfboard', { stickDown: 0.9, rayLength: 8, carveAccel: 9 * BOARD_PACE, maxSpeed: 16 * BOARD_PACE });   // WALLS + SPEED: +35% across the face
      style = new BoardStyle('surf'); styleHud = '';
      tricks = new TrickMachine(rig, (h) => ctx.setHud(h), { momentum: trickMomentum, anim: 'external', style, onBeat: (b) => { if (b === 'land' || b === 'land_sketchy') { landBeatT = LAND_BEAT_SEC; lastLanding = b === 'land_sketchy' ? 'sketchy' : 'clean'; spray?.splash(rig.char.root.position, b === 'land' ? 0.5 : 0.8); } else { bailBeatT = BAIL_BEAT_SEC; spray?.splash(rig.char.root.position, 1); } } });
      animTree = new BoardAnimTree(rig.char.animator);
      applyInertialBlend(rig.char.animator, 'surf');   // GAMEPLAY-CLEAN-7: on by default on the surfer (anim.inertialSurfOn; 0 = linear, as before)
      posture?.dispose();
      posture = mountPostureLayer(ctx.scene, rig.char.skeleton, rig.char.root, () => {
        const { window, pose, legs } = boardPose(bio);
        // ANGULATION. The ROOT already banks (boardBank, applied to root.rotation.z) but every authored board stance is
        // [x, 0, 0] — pitch only — so today the whole body rolls as ONE RIGID PIECE. A real rider banks the board and
        // keeps their upper body out of it; the spine counter-angles against the edge. Deliberately the OPPOSITE sign
        // to the hoops bank: a basketball player rolls INTO the turn because nothing else is tilted, a rider's board
        // is already over. Reads the root's own eased roll, so the counter-angle can never disagree with the bank.
        const angled = angulate(pose, rig.char.root.rotation.z, window);
        // G1 on the wave: down the line, at head height — and in the barrel that IS out the end of the tube
        const la = lookAhead(rig.char.root.position, rig.char.root.rotation.y, 7, 1.5);
        const at = new Vector3(la.x, la.y, la.z);
        return { pose: angled, legs, aim: at, eyes: at, window };
      }, 'SURF-PP');
      trickLayer?.dispose();
      ctx.trackReplay?.(rig.board);   // vis-board: a replay shows the board's flip and bank
      trickLayer = new BoardTrickLayer(ctx.scene, rig.char.skeleton, rig.char.root, rig.board);   // after the posture layer: the grab hand is the last word
      if (process.env.NODE_ENV === 'development') {
        const dev = (window as unknown as { __FEL_DEV__?: { boardPosture?: unknown } }).__FEL_DEV__;
        if (dev) dev.boardPosture = { me: () => posture?.layer.get() ?? null, bio: () => ({ ...bio }), aim: () => { const la = lookAhead(rig.char.root.position, rig.char.root.rotation.y, 7, 1.5); return la; } };   // BIOMECH-WAVE2 probes
      }
      replayGate.reset();
      bailBeatT = 0; landBeatT = 0; airT = 0; cutbackUntil = 0; rel = 0; stickY = 0; rideLean = 0;
      pumpBoost = 0; pumpSign = 0; pumpAt = -9; pumps = 0;
      rideIntents.reset(); bodySynced = false; Object.assign(bodyStats, { grabs: 0, spins: 0, cutbacks: 0, last: '' });   // MOVEMENT PLAY P8
      // MOVEMENT PLAY P8: the probe's read-only seam
      (ctx.scene.metadata ??= {}).surf = { state: () => ({
        heading: +rig.char.root.rotation.y.toFixed(3), steer: stickX, trim: stickY, pumps, grounded: rig.rider.grounded,
        wipedOut, flow: Math.round(flow), score: tricks.score, body: { ...bodyStats },
      }) };
      ctx.camDirector.setPreset('surf');   // over the swell back, clear of the crest (was 'board': 2.4 m up, inside a 2.6 m wave)
      assertSpawned(ctx.scene, { hero: rig.char.root, minWorldMeshes: 4, modeId: 'surf' });
      t = 0; timeLeft = RUN_SEC; flow = 0; ended = false; wipedOut = false; lapsSeen = 0; surging = false;
      yawTarget = rig.char.root.rotation.y;
      barrelSec = 0; inBarrel = false; barrels = 0;
      ctx.objectiveRef.current = waveLipAt(t);
      crowd = new Onlookers(ctx.scene, world.crowdSpots, '#3a4a63');   // L4: the beach
      // Phase 3 requires snapTo() at load and update() every frame. All three
      // board modes had only the update: the camera therefore STARTED at its
      // default position and had to lerp in at lag 0.08-0.12, with the rider
      // off-screen the whole way. That is where this mode's [FEL-FRAME] lines
      // came from — a fast board sport outruns a camera that begins behind.
      ctx.camDirector.snapTo(rig.char.root.position, waveLipAt(t));
      SoundKit.startAmbient('ocean');
      EffectsKit.ambient(ctx.scene, 'venice');
      boostKit = new BoostKit(0.2); boostHeld = false;
      boostFx?.dispose(); boostFx = new BoostFx(ctx.scene, ctx.camera, { trailFrom: rig.char.root, trailWidth: 0.5, color: '#bff4ff' });
      boostPads?.dispose(); boostPads = new BoostPads(ctx.scene, PAD_XS.map((x) => ({ pos: new Vector3(x, 0, 0), radius: 2.8 })));   // SHARD-PICKUP: one colour for the mechanic
      ctx.setHud({ score: 0, hint: 'Ride the pocket under the lip · pull BACK to climb, push to drop in · R2 drives · B / X + a direction: wave moves · hold RB / Shift to BOOST · miss the buoys' });
      // IMPROVE (2026-10-06): the per-frame keys through the delta; the heat (item 9), the pocket band (item 12) and the first
      // wave's lesson (item 19) from the start
      const band = pocketBar(0, POCKET, WAVE_FACE_LEN);
      pushHud(ctx, {
        flow: 0, ...boostKit.hud(), time: RUN_SEC, heat: 0, waves: 0, pocketLo: band.lo, pocketHi: band.hi, pocket: null, tubeMark: BARREL_HOLD_SEC,
        tube: null, tubeOk: null, coach: coach.text, swell: null,
      });
    },

    onInput(ctx: ModeContext, e: FelInput) {
      SoundKit.unlock();
      if (e.t === 'stick' && e.side === 'L') {
        stickX = e.x; stickY = e.y;   // P3: y = trim (back climbs the face, forward drops in)
        // phase 8: the pump — a committed drop then a committed climb (or the reverse) inside the window is one pump
        const sign = stickY > 0.5 ? 1 : stickY < -0.5 ? -1 : 0;
        if (sign !== 0 && sign !== pumpSign) {
          if (pumpSign !== 0 && t - pumpAt < PUMP_WINDOW_SEC && !wipedOut) {
            pumpBoost = Math.min(PUMP_DRIVE * 2.5, pumpBoost + PUMP_DRIVE); pumps++;
            console.info(`[SURF-PUMP] ${pumps} drive ${pumpBoost.toFixed(1)}`);
            // IMPROVE (2026-10-06, item 19): every stroke is answered (it was every 3rd), short, so a rhythm reads as a rhythm
            ctx.juice.callout(`PUMP ×${pumps}`, '#7dd3fc', 380);
          }
          pumpSign = sign; pumpAt = t;
        }
      }
      if (e.t === 'stick' && e.side === 'R') { lookX = e.x; lookY = e.y; }   // MODE-STICK-FACE: R stick → the director's look orbit
      if (e.t === 'trigger' && e.side === 'R') carve = e.value;
      if (e.t === 'button' && e.btn === 'R1') boostHeld = e.pressed;   // BOOST: the shared held R1
      if (e.t === 'button' && e.pressed && !wipedOut) {
        if (e.btn === 'A') {
          // IMPROVE (2026-10-06, item 11): COYOTE. A press inside the window after the board lost the face WITHOUT a pop (contact
          // flickers on the face) still pops, told late; after a real pop it never pops again mid-air.
          const late = !rig.rider.grounded && coyote.ok && jumpedAt < leftGroundAt;
          if (rig.rider.grounded || late) {
            rig.rider.jump(0.5 + flow / 200, late);   // the tree reads the air
            jumpedAt = performance.now(); wasGrounded = false;
            SoundKit.play('whoosh', { pitch: 1.3, volume: 0.4 });
            if (late) console.info(`[SURF-JUMP] coyote ${(performance.now() - leftGroundAt).toFixed(0)} ms after the face`);
          }
        }
        if (e.btn === 'B') {
          // THE WAVE LIST (BoardTricks, surf). B used to be one hardcoded cutback; the held direction now picks among
          // five wave tricks — bottom turn, cutback, snap, floater, tube — and each carries its own score.
          //
          // The DRAWN-OUT TURN IS PRESERVED, deliberately. An earlier version snapped the board through 90 degrees in a
          // single frame: a cutback is the most drawn-out turn in surfing (you bury the rail and come back around), and
          // an instant pivot both looks wrong and whips the chase camera hard enough to lose the rider — which is where
          // surf's remaining [FEL-FRAME] lines came from. So the turn is still AIMED here and carved in update().
          const held = heldTrickDir(stickX, stickY);
          const wave = trickFor('surf', held, 'B') ?? trickFor('surf', null, 'B')!;
          // MECHANICS PASS (2026-09-15): the worst row on the scorecard — every B paid full points with no condition, so
          // mashing it out-scored surfing 9 to 1 (14,213 vs 1,530). A wave move is now a MOVE: on the face, one at a time
          // (the carve has to finish), and the same move again on this wave pays less (THPS repeat decay).
          if (!rig.rider.grounded) { refuse(ctx, 'ON THE FACE'); return; }
          // IMPROVE (2026-10-06, item 16): a stick held across picks the side; held up / down or barely off centre, the turn goes
          // BACK TOWARD THE CURL (surfBreak.neutralCutSign) — it was `stickX >= 0`, so a SNAP with the stick up always cut right
          if (t < waveMoveUntil) { refuse(ctx, 'MID-TURN'); return; }
          waveMove(ctx, wave, Math.abs(stickX) > 0.3 ? Math.sign(stickX) : neutralCutSign(rig.char.root.rotation.y, rig.rider.vel.x, rig.char.root.position.x));   // (MOVEMENT PLAY P8: the body's cutback pays through the same move)
        }
        // 2026-12-16 (owner: "way better tricks"): the same press again goes bigger — alley-oop → 360, air reverse → full rotation
        if ((e.btn === 'Y' || e.btn === 'X') && !rig.rider.grounded && trickLayer?.current.trick) {
          const left = airLeftNow(), layer = trickLayer;
          const up = upgradeFor(layer.current.trick, layer.trickElapsed, heldTrickDir(stickX, stickY), e.btn, left, skateAirBudget(airT, left), style.lit);
          if (up && tricks.upgrade(asTrickDef(up.trick), up.elapsed)) {
            layer.upgrade(up.trick, up.elapsed);
            bannerFlash(ctx, `${up.trick.label}!`, 620);
            SoundKit.play('whoosh', { pitch: 1.6, volume: 0.45 });
            return;
          }
        }
        if (e.btn === 'Y') {
          // the AIRS: only legal off the lip, and the air the rider has decides which one. IMPROVE (2026-10-06, item 10): the air
          // LEFT decides — the held direction's air (or the straight air), stepped down the table while its motion cannot finish
          // before the water (skate's fitToAir, Gate Crasher's GC-2 rule); with nothing that fits it is said.
          if (rig.rider.grounded) { refuse(ctx, 'AIRS OFF THE LIP'); return; }
          const left = airLeftNow();
          const held = heldTrickDir(stickX, stickY);
          const fits = fitToAir((b) => airTrickFor('surf', held, 'Y', b), skateAirBudget(airT, left), left);
          if (fits) {
            tricks.start(asTrickDef(fits));
            trickLayer?.start(fits);
            bannerFlash(ctx, fits.label, 560);
          } else refuse(ctx, 'NO AIR LEFT');
        }
        if (e.btn === 'X') {
          // PHONE CONTROLS: a grab on the face was silent. IMPROVE (2026-10-06, item 18): X + a held direction NAMES the grab —
          // across for the RAIL GRAB, up / down for the SLOB (surfBreak.SURF_GRABS); a bare X is the plain grab, as before. And
          // (item 10) a grab the air left cannot hold clean is said rather than thrown into a bail.
          if (rig.rider.grounded) {   // 2026-12-16: X on the face is five more wave moves; in the air it is the grab
            if (t < waveMoveUntil) refuse(ctx, 'MID-TURN');
            else waveMove(ctx, surfFaceMoveFor(heldTrickDir(stickX, stickY)), Math.abs(stickX) > 0.3 ? Math.sign(stickX) : neutralCutSign(rig.char.root.rotation.y, rig.rider.vel.x, rig.char.root.position.x));
          }
          else {
            const named = surfGrabFor(heldTrickDir(stickX, stickY));
            const shape = named ?? SURF_GRAB;
            if (!grabFits(shape, airLeftNow())) { xRefused = true; refuse(ctx, 'NO AIR LEFT'); }
            else {
              tricks.start(named ? asTrickDef(named) : TRICKS.grab); trickLayer?.start(shape);
              if (named) bannerFlash(ctx, named.label, 560);
            }
          }
        }
      }
      if (e.t === 'button' && !e.pressed && e.btn === 'X') {
        if (xRefused) xRefused = false;   // IMPROVE (item 18): the X the air refused ends nothing (the trick going keeps going)
        else { tricks.endGrab(); trickLayer?.release(); }
      }
    },

    update(ctx: ModeContext, dt: number) {
      if (ended) return;
      trickLayer?.begin();   // TRICK POSE: take back last frame's trick offsets before this frame's writes
      t += dt; timeLeft -= dt;
      const lip = waveLipAt(t);
      updateSea(dt, ctx.camera);   // SURF OCEAN: the swell moves and follows the lens, wiped out or not

      const lap = Math.floor((t * WAVE_SPEED) / WAVE_LAP);
      if (lap > lapsSeen) {
        lapsSeen = lap;
        rig.char.root.position.z -= WAVE_LAP;
        ctx.camDirector.snapTo(rig.char.root.position, waveLipAt(t));   // the wrap is a cut: the camera cuts with it (it used to lerp 140 m)
      }
      if (banners.tick(dt * 1000)) ctx.setHud({ banner: banners.text });   // IMPROVE (items 2 / 7): the one banner, on this clock
      // IMPROVE (2026-10-06, items 8 / 9 / 20): a new swell under the rider
      { const seq = swellSeq(); if (seq !== swellSeen) { swellSeen = seq; onSwell(ctx); } }
      // IMPROVE (2026-10-06, item 7): the respawn, on the mode's clock — it stops with the session and with the mode
      if (wipedOut && respawnT > 0) { respawnT -= dt; if (respawnT <= 0) respawn(ctx); }

      if (timeLeft <= 0) {
        ended = true;
        SoundKit.play('whistle');
        if (!wipedOut) judgeRide(ctx, false);   // IMPROVE (item 9): the ride the horn ends is judged too
        // phase 10: the session is WON on a ridden barrel or the score par — it ended 'SESSION_END' with no win before
        const won = barrels >= 1 || tricks.score >= SURF_WIN_SCORE;
        animTree?.finish(won);   // ANIM-WIRING
        console.info(`[SURF-END] ${won ? 'win' : 'complete'} barrels ${barrels} score ${tricks.score} heat ${heat.total}`);
        // IMPROVE (2026-10-06, item 9): the heat on the end card — its total (best three waves), how many were judged, the best
        return ctx.end(won ? 'win' : 'complete', tricks.score, { bestFlow: Math.round(flow), barrels, tricksLanded: tricks.landed, bestCombo: tricks.bestCombo, tricksFound: style.found, trickBook: style.total, specials: style.specials, pumps, heat: heat.total, waves: heat.waveCount, bestWave: heat.waves[0] ?? 0 });
      }

      if (!wipedOut) {
        // IMPROVE (2026-10-06, item 11): the coyote's feed — the flag the A press reads, and when the board last left the face
        if (wasGrounded && !rig.rider.grounded) leftGroundAt = performance.now();
        wasGrounded = rig.rider.grounded;
        coyote.update(rig.rider.grounded);
        // SURGE — the flow meter is a resource you SPEND, which is the half of
        // SSX's boost economy this mode did not have. Flow filled by riding the
        // pocket and then only ever gated a passive score trickle: there was no
        // action anywhere that consumed it, so it was a readout, not a
        // decision. Now burying the rail past SURGE_CARVE burns the meter for
        // drive above the normal ceiling — speed you cannot otherwise get, and
        // the only way to outrun a section closing ahead of you. Bank it for
        // the score trickle or spend it to make the wave; that trade is the
        // decision the meter was missing.
        const bev = boostKit.update(dt, boostHeld, true);
        surging = boostKit.burning;
        if (bev.started) bannerFlash(ctx, 'BOOST', 600, BANNER_PRIO.chatter);
        if (bev.full) bannerFlash(ctx, 'BOOST READY', 700, BANNER_PRIO.chatter);
        boostFx?.update(dt, boostKit, bev);
        if (boostPads) {
          const z = lip.z + PAD_POCKET_U;
          PAD_XS.forEach((x, i) => boostPads!.place(i, padAt.set(x, faceHeightAt(x, z, t), z)));   // IMPROVE (item 4): one scratch vector
          boostPads.update(dt, rig.char.root.position, boostKit);
        }

        // ── WAVE-RELATIVE DRIVE (ARENA-10PHASE P3 / SURF-WAVES-BOUNDS, 2026-09-07) ──
        // The Rider is a flat-park model: its own forward accel (9 m/s² × 0.55 with no pump) ran the surfer up to 14 m/s
        // while the wave travels at 4.5, so an unattended run left the water strip 11 s in and fell off the world
        // (measured: z 137 at 12 s, the camera 71 m up and 320 m behind by 43 s — playtest d3d4a93's empty gradient).
        // A surfer is CARRIED: forward speed = the wave's + a drift the face and the inputs decide. Under the lip the face
        // slides you ahead (steep there, nothing at the bottom); on the flat you stall and the wave catches up; stick
        // BACK trims up the face toward the lip, stick FORWARD drops in; R2 buries the rail for drive (and past
        // SURGE_CARVE spends flow for more). Fall behind the crest and the existing rule wipes you out.
        const u = rig.char.root.position.z - lip.z;
        const slope = u < 0 ? 0.3 : u < WAVE_FACE_LEN ? 1 - u / WAVE_FACE_LEN : 0;   // 1 under the lip → 0 at the bottom
        // hands-off the board trims itself into the face: the slide under the lip beats the trim, the trim wins lower down,
        // so an untouched rider settles a third of the way up the face (u ≈ 3, ~1.1 m up) and RIDES — not the flat
        let relTarget = u >= WAVE_FACE_LEN ? DRIFT.flat : DRIFT.slide * slope - DRIFT.trim;
        // phase 8 (measured): inside a pump rhythm the strokes are weight shifts, not a climb over the lip — a driver pumping
        // ±0.8 every 0.4 s went over the falls 22 times in 50 s with the strokes at full trim authority
        const strokeK = t - pumpAt < PUMP_WINDOW_SEC && pumps > 0 ? 0.4 : 1;
        if (stickY > 0.2) relTarget -= DRIFT.climb * stickY * strokeK;
        else if (stickY < -0.2) relTarget += DRIFT.drop * -stickY * strokeK;
        // the boost drives above the normal ceiling (scaled by its ramp, so the surge arrives and bleeds off smoothly)
        const surge = SURGE_SPEED_BONUS * 1.5 * boostKit.k;
        pumpBoost = Math.max(0, pumpBoost - pumpBoost * PUMP_DECAY * dt);   // phase 8: the pump's drive bleeds off unless fed
        // the pump pays on the FACE and fades to nothing at its bottom (measured: a flat +4 drive ran the surfer off the face
        // onto the flat and into the buoys — 14 wipes in 50 s of pumping). Pump down the face for speed; the flat is the flat.
        relTarget += carve * DRIFT.rail + surge + pumpBoost * Math.max(0, 1 - u / WAVE_FACE_LEN);
        relTarget = Math.min(relTarget, MAX_FORWARD_SPEED - WAVE_SPEED + surge);
        rel += (relTarget - rel) * Math.min(1, dt * 3.2);
        rig.rider.vel.z = WAVE_SPEED + rel;
        rig.rider.update(dt, stickX, carve);
        // phase 7 (measured): the Rider's carve accel along a sideways yaw ran the lateral speed to 24.7 m/s across the face
        // (the intent driver's weave + a held rail); a committed carve is ~5.5 — the wave carries, it does not launch
        if (Math.abs(rig.rider.vel.x) > SURF_LATERAL_MAX) rig.rider.vel.x = Math.sign(rig.rider.vel.x) * SURF_LATERAL_MAX;
        // NEVER OFF THE WAVE: the leash past the bottom of the face (the wave catches up anyway; this is the frame guard)
        const leash = lip.z + WAVE_FACE_LEN + FLAT_LEASH;
        if (rig.char.root.position.z > leash) { rig.char.root.position.z = leash; rel = Math.min(rel, 0); }
        // the board pitches with the face it is on: nose down riding down the slope, level on the flat
        const px = rig.char.root.position.x, pz = rig.char.root.position.z;
        const drop = faceHeightAt(px, pz, t) - faceHeightAt(px, pz + 1, t);
        const pitch = rig.rider.grounded ? Math.atan(drop) * 0.55 : 0;
        rig.char.root.rotation.x += (pitch - rig.char.root.rotation.x) * Math.min(1, dt * 8);

        bodyVerbs(ctx);   // MOVEMENT PLAY P8: the grab, the cutback and the spins the body asks for
        // BUOYS — hitting one ends the ride the same way falling behind does
        const p = rig.char.root.position;
        for (const o of world.obstacles) {
          if (Math.hypot(p.x - o.pos.x, p.z - o.pos.z) < o.radius + 0.6) {
            bankBarrel(ctx);                       // an earned barrel still pays before the splash
            wipeout(ctx, 'BUOY! WIPEOUT', lip.z);
            break;
          }
        }
        if (wipedOut) { driveAnim(dt); pushHud(ctx, { time: Math.ceil(timeLeft) }); return; }
        // IMPROVE (2026-10-06, item 14): THE BUOY IS CALLED, AND A CLOSE PASS PAYS. Contact was an instant wipe with nothing
        // before it. The buoy in the rider's line ahead is lit and pinged once (surfBreak.BuoyWatch); a pass that cleared it by
        // under NEAR_MISS_M pays NEAR_MISS_PTS as a link in the open chain, and a sip of boost. TUNED.
        for (const ev of buoyWatch.update(dt, p.x, p.z, buoySpots)) {
          if (ev.kind === 'warn') { SoundKit.play('uiTick', { pitch: 1.7, volume: 0.45 }); continue; }
          const add = tricks.link('NEAR MISS', NEAR_MISS_PTS);
          boostKit.earn('trickSmall');
          SoundKit.play('whoosh', { pitch: 1.9, volume: 0.3 });
          ctx.juice.scorePop(p.add(new Vector3(0, 2, 0)), `NEAR MISS +${add}`, '#7dd3fc');
          console.info(`[SURF-BUOY] near miss ${ev.clear.toFixed(2)} m → +${add}`);
        }
        buoyMeshes.forEach((m, i) => { const on = buoyWatch.lit(i); if (m.renderOverlay !== on) m.renderOverlay = on; });

        const ahead = rig.char.root.position.z - lip.z;
        const hollow = barrelActive(t);
        if (ahead < -0.5) {
          bankBarrel(ctx);
          wipeout(ctx, 'WIPEOUT', lip.z);
        } else if (ahead >= POCKET.min && ahead <= POCKET.max) {
          // pocket riding — doubled while the tube is open over you
          const mult = hollow ? 2 : 1;
          flow = Math.min(FLOW_MAX, flow + dt * FLOW_FILL_PER_SEC * mult);
          boostKit.earnOver('pocketPerSec', dt, mult);
          // MECHANICS PASS: the pocket fills FLOW (which every move and the barrel multiply) — it no longer drips points. The
          // drip is what scored 921 for a rider who never touched the pad, with no cue for any of it (19 unexplained scores).
          if (hollow) {
            barrelSec += dt;
            riddenTube = Math.max(riddenTube, barrelSec);
            if (Math.hypot(stickX, stickY) > 0.3 || carve > 0.2) barrelWorked += dt;
            if (!inBarrel && barrelSec > 0.3) {
              inBarrel = true;
              SoundKit.play('powerUp', { pitch: 1.2, volume: 0.35 });
              // hood in as the tube closes over you, and hold it while you are inside
              ctx.camDirector.pulse(0.7, 1.2);
              bannerFlash(ctx, 'IN THE BARREL', 800);
            }
          } else if (inBarrel) {
            bankBarrel(ctx);                       // the tube closed while you were in it — pay out
          }
        } else {
          if (inBarrel) bankBarrel(ctx);           // drifted out of the pocket — pay out if earned
          flow = Math.max(0, flow - dt * 30);
        }
        // IMPROVE (2026-10-06, items 2 / 12 / 13): the flow, WHERE the rider is between the lip and the bottom (the pocket bar,
        // its band the scored POCKET), and the TUBE while one is being ridden — its seconds against the 1.5 s mark, and whether
        // the rider is working it enough to bank (the share rule that made "RIDE THE TUBE" refusals feel random). Sent on change.
        // (drawn while the tube is open over a rider who has time in it)
        pushHud(ctx, {
          flow: Math.round(flow),
          pocket: wipedOut ? null : pocketBar(ahead, POCKET, WAVE_FACE_LEN).pos,
          ...(barrelSec > 0 && hollow && !wipedOut ? tubeRead(barrelSec, barrelWorked, BARREL_WORK_SHARE) : { tube: null, tubeOk: null }),
        });
        // IMPROVE (2026-10-06, item 19): the first wave's lesson — climb, drop, pump — one prompt at a time, advanced by doing it
        { const c = coach.update(dt, stickY, pumps); if (c !== null) pushHud(ctx, { coach: c }); }

        const scoreBefore = tricks.score;
        const banner = tricks.update(dt);
        if (banner) bannerFlash(ctx, banner, 900);
        { const sh = style.hud, k = `${sh.special}${sh.specialLit}`; if (k !== styleHud) { if (sh.specialLit && !styleHud.endsWith('true')) SoundKit.play('powerUp', { volume: 0.5, pitch: 1.4 }); styleHud = k; ctx.setHud(sh); } }   // boards-fun: the SPECIAL meter
        // vis-board (wave 2): a banked line is a moment — the best of the session is replayed from the water's level
        if (tricks.score > scoreBefore) replayMoment(ctx, 'line', tricks.score - scoreBefore, 3.2);
        // Clamp AT the water's edge, not 5m inside it. The rider used to stop
        // against nothing while the ocean visibly continued past him.
        const edge = world.bound - 1;   // the break's own width, so the clamp and the water's edge are one number
        if (Math.abs(rig.char.root.position.x) > edge) {
          const side = Math.sign(rig.char.root.position.x);
          rig.char.root.position.x = side * edge;
          // phase 7 — THE EDGE DECIDES (the skate fence / snow piste rule, BAIL HONESTY 09-21): straight into the channel
          // wall at speed is a wipe, not a silent turn-back; a glancing touch turns the board along the wave as before.
          const into = rig.rider.vel.x * side;
          if (!edgeHit) {
            if (into > SURF_EDGE_SLAM_MS && !wipedOut) { console.info(`[SURF-EDGE] slam ${into.toFixed(1)} m/s`); wipeout(ctx, 'EDGE OF THE BREAK — WIPEOUT', waveLipAt(t).z); }
            else console.info(`[SURF-EDGE] turn ${into.toFixed(1)} m/s`);
          }
          edgeHit = true;
          // WALLS + SPEED (2026-09-15): the edge of the break turns the board back along the wave — a clamp alone left the
          // surfer aimed at the edge, carving into it every frame and stuck there
          if (rig.rider.vel.x * side > 0) rig.rider.vel.x = -rig.rider.vel.x * 0.35;
          const r = rig.char.root.rotation.y;
          if (Math.sin(r) * side > 0) { yawTarget = r - 2 * Math.atan2(Math.sin(r), Math.cos(r)); cutbackUntil = t + 0.4; }   // mirror the heading, same winding
        } else edgeHit = false;
      }

      driveAnim(dt);   // every frame, wiped out or not — the tree is the one owner of the rider's clips

      // carve toward the aimed heading (~0.4s to come around)
      const yawErr = yawTarget - rig.char.root.rotation.y;
      if (Math.abs(yawErr) > 0.001) rig.char.root.rotation.y += yawErr * Math.min(1, dt * CUTBACK_RATE);
      // G6: BURY THE RAIL. The turn above is the whole move and it had no lean under it — the roll now reads the same
      // lean the clip does (stick, or the cutback coming around), scaled by speed, layered over GroundRide's own ease.
      if (!wipedOut && rig.rider.grounded) {
        const want = boardBank(rideLean, Math.min(1, rig.rider.vel.length() / MAX_FORWARD_SPEED));
        rig.char.root.rotation.z += (want - rig.char.root.rotation.z) * Math.min(1, 10 * dt);
      }
      if (trickLayer) {   // 2026-12-16: a move on the face has a shape of its own
        const s = faceMove && rig.rider.grounded && !wipedOut ? faceShapeAt(faceMove, 1 - (waveMoveUntil - t) / WAVE_MOVE_LOCK_SEC) : null;
        if (!s && t >= waveMoveUntil) faceMove = null;
        trickLayer.overridePose = s;
      }
      trickLayer?.apply(dt, !rig.rider.grounded);   // TRICK POSE: the spin, the cork, the grab — after the mode's own root writes
      ctx.camDirector.setAir(!rig.rider.grounded && !rig.rider.grinding ? 1 : 0);   // the AIR CAM: the trick in the picture

      crowd.update(dt);
      // IMPROVE (2026-10-06, item 6): the beach crowd stands behind a lens that faces out to sea — four times a second, the bodies
      // behind the camera's plane are put away (disabled, their clip paused) and come back when the lens turns to them
      if ((crowdCullT -= dt) <= 0) { crowdCullT = 0.25; ctx.camera.getDirectionToRef(Axis.Z, camFwd); crowd.cullBehind(ctx.camera.position, camFwd); }
      if (spray) {
        const yaw = rig.char.root.rotation.y, yawRate = dt > 0 ? Math.abs(yaw - lastYaw) / dt : 0; lastYaw = yaw;
        const carving = t < cutbackUntil;
        spray.update({
          lip, rider: rig.char.root.position, speed: rig.rider.vel.length(),
          carve: carving ? 1 : Math.min(1, yawRate / 2.2 + Math.abs(rideLean) * 0.5),
          carveSide: -Math.sign(yaw - lastYaw || rideLean || 1), hollow: barrelActive(t), grounded: rig.rider.grounded && !wipedOut,
          yaw,   // vis-board (wave 2): the foam wake lies behind the heading
        });
      }
      pushHud(ctx, { time: Math.ceil(timeLeft), ...boostKit.hud() });   // IMPROVE (item 2): only what moved
      const vel = rig.rider.vel;
      leadVel.copyFrom(vel); if (vel.lengthSquared() > 0.01) leadVel.scaleInPlace(1.6);   // IMPROVE (item 4): the scratch lead
      ctx.camDirector.look(lookX, lookY, dt);
      ctx.camDirector.update(rig.char.root.position, leadVel, lip);
      // SPEED YOU CANNOT SEE IS NOT SPEED. The lens widens toward top speed and eases back, normalised
      // against THIS mode's ceiling so flat-out feels the same in every discipline. Frame-independent:
      // see SpeedFov (a per-frame lerp settles 2.4x faster at 144 fps than at 60).
      baseFov ??= ctx.camera.fov;
      ctx.camera.fov = stepSpeedFov(ctx.camera.fov, baseFov * (boostFx?.fovMult(boostKit) ?? 1), Math.hypot(rig.rider.vel.x, rig.rider.vel.z), rig.rider.topSpeed, dt);
    },

    dispose() { respawnT = -1; banners.clear(); trickLayer?.dispose(); trickLayer = null; spray?.dispose(); spray = null; updateSea = () => {}; boostFx?.dispose(); boostFx = null; boostPads?.dispose(); boostPads = null; posture?.dispose(); posture = null; propsGone = true; props?.dispose(); props = null; crowd?.dispose(); rig?.dispose(); world?.dispose(); SoundKit.stopAmbient(); },
  };
})();

// HUD: score, flow, time, banner, hint — unchanged — plus `barrels` in the
// end-of-session stats.
