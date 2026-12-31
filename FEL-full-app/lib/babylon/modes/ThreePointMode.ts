import { resolveThreePointShot } from './threePointSkillShot';
import { phase6AudioAllowed } from '../audio/phase6/phase6Guard';
import { PlantWeightSynth, plantWeightOn, resolveCourtSurface } from '../audio/phase6/plantWeightSfx';
import { mapRimPlayToAudio, playRimNetOutcome, rimNetSfxOn } from '../audio/phase6/rimNetSfx';
// ThreePointMode — Babylon 9 Three-Point Shootout.
//
// Ported from the react-three-fiber implementation (components/games/
// three-point-3d.tsx) so 3PT runs on the same Babylon stack as every other
// mode instead of dragging a second renderer into the bundle. The tuned
// constants are carried over VERBATIM — they came from the proven 2D shootout
// and are the reason the mechanic feels right. // TUNE(elijah)
//
// The shot is a timing mechanic: an oscillating release bar sweeps 0..1 and the
// sweet spot is SHOT_TARGET. How close the release lands to that decides the
// make. That is exactly why this mode is the Controller Link reference target —
// if a phone can hit a timing window, the transport is fast enough for anything.
//
// BENCHMARK (locked): NBA 2K9 Three-Point Contest. That means a FIELD and
// ROUNDS, not a solo time attack — the 2009 event ran six shooters through a
// qualifying round, advanced the top three, and decided it on a final round.
// The shot format was already right (5 racks x 5 balls, last ball of each rack
// is the money ball worth 2, 30 max, 60s); what was missing was the contest
// around it, so a score had nothing to be measured against but a fixed number.
//
// Controller Link contract (see lib/controller-link/schemas/registry.ts):
//   'shoot'  — release. Optional payload {power} from a tilt charge; when the
//              phone sends power we bias the arc, but the TIMING is still what
//              decides the make, so a button-only controller is not handicapped.
//   'charge' — live 0..1 wind-up, streamed for the on-screen power ring.
//
// BIOMECH-HOOPS-WAVE1 (2026-09-08) — the dunk contest's body control, ported (SPEC-BIOMECH-HOOPS-WAVE1 G1–G6):
//   G6 the ball rides the shooting HAND (attachBallToHand) through the jog and the load, and leaves it at the jumpshot's
//      release frame from where the hand is — it used to float 1.9 m over the root and start its arc from there;
//   G1 the jog to the next rack faces the travel (the body ran sideways between racks), the load slews onto the rim (a
//      snap at arrival before); G2 the jog carries the ball two-handed at the chest (HandIK) — not an empty-handed run;
//   G5 the shot holds its FOLLOW-THROUGH (the authored beat, then the eyes on the iron through the arc) instead of
//      dropping to the idle; the shared Posture Poses layer (anim/PostureLayer) squares the chest to the rim through the
//      load / release / follow and keeps the eyes on the iron.

import { SPORT_CLIP } from '../anim/clipRegistry';
import { mountModeCrowd, type ModeCrowd } from '../visual/crowd/modeCrowd';   // w3-crowds (A9.9)
import { mountDusk, threePointEvening, type DuskHandle } from '../court/mount/hoopsDusk';         // lane/rich-venice (art.showcaseVenice, 0 = as before)
import { showcaseOf } from '../scene/showcaseHook';
import { heatLevel, pointsLeft, FIRE_STREAK } from '../core/shootoutHud';
import { readDisplaySetting, displayBanner } from '@/lib/controller-link/tvMode';
import { Color3, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, InstancedMesh, Material, Mesh, Observer, ParticleSystem, Scene, TransformNode } from '@babylonjs/core';
import { EffectsKit, applyTrail, type TrailLevel } from '../visual/EffectsKit';   // suite pass: the net's answer and the hot hand's trail (the dunk contest's)
import { attachBallToHand, palmOffsetOf, polishDribbleHand, releaseBall } from '../anim/ballRig';
import { rightHandHoops, rightHandBall, hoopsHand } from '../anim/hoopsHand';   // HOOPS MOTION phase 3: right-handed on screen
import { rightHandDunks } from '../anim/dunkHand';                             // …the dunk family too (the make's celebration is a dunk_ clip)
import { mountBallCarry, type BallCarry } from '../anim/ballCarry';            // HOOPS MOTION phase 3: the jog's hold is the shared carry's
import { RIM_HEIGHT_M } from '../core/courtDims';
/** HOOPS MOTION phase 3b (review): the shooter's idle between shots has its own knees (idle_stand keys no leg: 76 / 41° take to take). */
const WATCH_IDLE = 'bball_idle_stand';
import { mountPostureLayer, type PostureLayer } from '../anim/PostureLayer';   // BIOMECH-HOOPS-WAVE1
import { mountMotionLayers, type MotionMount } from '../anim/motionLayers';   // HOOPS MOTION phase 3c: the dunk pass's motion layers on the shooter
import { mountAnimPolish, type AnimPolishHandle } from '../anim/animPolish';   // lane/anim-polish (owner 2026-12-07)
import { BeatOwner } from '../anim/beatOwner';   // HOOPS MOTION phase 3d: one owner per body (the raw onEnd chains are gone)
import { hoopsPose, HOOPS_INPUT_IDLE, RELEASE_SEC, type HoopsPostureInput, type ShotWindow } from '../core/HoopsPosture';
import { slewYaw, yawTo, yawOfVel } from '../core/Biomech';
import { RELEASE_FRAME_01, syncedShotSpeed } from '../core/BallHandling';
import { releaseFrameOf, riseStartOf } from '../anim/opponentMotion';
import { CATCH_HOP_CLIP } from '../anim/authored/shotKit';   // hoops-shot-content: the catch-and-shoot hop
import { readShotInputMode, DEFAULT_SHOT_INPUT, type ShotInputMode } from '../core/ShotInputMode';   // HOOPS-10PHASE-2 phase 2
import { refuse } from '../core/Refusal';   // MECHANICS PASS: a press that cannot act is answered   // HOOPS MOVEMENT: the release frame of the clip that plays
import { type SpawnedCharacter } from '../core/CharacterLibrary';
import { CharacterPipeline } from '../core/characterPipeline';   // suite pass: the sanctioned spawn paths
import { DEFAULT_HERO_URL } from '../core/athleteRoster';
import { neverBindPose } from '../anim/importSanitizer';
import { installSafePlay } from '../anim/clipRegistry';
import { VenueKit } from '../visual/VenueKit';
import { dressBall as dressMeshyBall } from '../visual/meshyProps';   // suite pass: the Meshy leather every other hoops mode plays with
import { cloneForTint } from '../core/playerIdentity';
import { netExitVelocity, netExitMph } from '../core/NetExit';
import { boneNode } from '../anim/boneLookup';   // POLISH: the rack pick aims at the hand   // NET EXIT (2026-09-17): the swish leaves with pace and bounces off the floor before the next ball
import { mountPlayerRing, type PlayerRingHandle } from '../visual/PlayerRing';   // PLAYER RING (2026-09-17): stamina at the feet, the creator glyph over the head
import { readPlayerIcon } from '../visual/playerIcon';
import { mountVenue, type VenueHandle } from '../core/NexusVenue';
import { collectFadeLeaves, updateFade, type FadeLeaf, type Pt } from './threePointOcclusion';
import { THREE_POINT_INTRO, holdForIntro } from './threePointIntro';   // the broadcast intro: the clock waits for it   // CAM-FIXES: the trees the corner camera stands in
import { applyOceanCourt } from '../visual/CourtSurface';
import { ShotArc, followThroughFor, ShotMeter, SHOT_QUALITY_PCT, distanceContest01, type ShotQuality } from '../core/BasketballCore';
import { BallSim } from '../core/BallPhysics';
import { resolveRim, forcedMissProfile } from '../core/RimPhysics';   // a shootout miss you can READ
import { rimDecides, type RimVerdict } from '../core/RimDecides';   // THE RIM DECIDES (Phase 7): the ring's geometry answers the shot
import { planRimPlay, forcedMakeProfile, maybeAirball, rimPlaySuffix, type RimPlay } from '../core/RimPlay';   // RIM PLAY (2026-09-18): the ball's time on the iron
import { THREE_CORNER_R, THREE_TOP_R, threePointRadius } from '../core/BasketballCore';
import { SoundKit } from '../audio/SoundKit';
import { glassKissSound } from '../audio/hoopsSfx';   // hoops-items: the backboard kiss, the drift's squeak, the quiet throw
import { ModeMic } from '../audio/mic/ModeMic';   // THE MIC (2026-09-24): the court's MC, the sidekick and the crowd call the shootout
import type { MicEvent } from '../audio/mic/MicDirector';
import { mountRimFx, type RimFxHandle } from '../hoops/RimFx';   // vis-hoops-dunk: the rim's light on a make, the fire on a streak (visual only)
import { tierFromShot } from '../hoops/hoopsLook';
import { landMarks, shotMarks, stampCourt } from '../hoops/courtMarks';   // vis-hoops-dunk: the court keeps the shooter's feet (visual only)
import { ReplayGate } from './boardMoments';   // vis-hoops-dunk: the replay's pacing (the board lane's, pure): the run's best, a few a run, never near the end card
import { mountBallHalos, type BallHalosHandle } from '../hoops/BallHalo';   // vis-hoops-dunk: the money ball's glow
import { mountShootoutDressing, type ShootoutDressingHandle } from '../hoops/shootoutDressing';   // vis-hoops-dunk: the lit racks and the 3D scoreboard
import { HoopJuice } from '../visual/HoopJuice';   // A+ P0 CONTACT-lite: the hoop answers a make (shared with Dunk / 1v1 / 3v3; Meshy never scaled)
import { mountShotMeter3D, type ShotMeter3DHandle } from '../visual/ShotMeter3D';   // THE SHOT METER (owner, 2026-09-18): the bar beside the shooter's head
import type { ModeContext, ModeDefinition, HudValue } from '../core/ModeHarness';
import { dressBallsInstanced, type InstancedBallSkin } from '../visual/meshyProps';   // IMPROVE (2026-10-06) #11: the racks' leather as instances
import {
  NEXT_UP_SEC, FLIGHT_POOL, NO_MONEY_RACK, moneyBall, rivalCentre, projectedCut, EMPTY_PIPS, pushPip, formTag, canSkipStandings,
  perfectRun, runOptions, readPracticePick, readMoneyRackPick,
} from './threePointRules';   // IMPROVE (2026-10-06): the owner-picked items' pure rules
import type { FelInput } from '../core/InputBus';
import type { CameraDirector } from '../core/CameraDirector';
import type { BodyView } from '../core/ModeHarness';
import type { BodyEvent } from '@/lib/pose/BodyReader';
import { BodyShot, THREE_BODY, meterTFor, BODY_SHOT_MAX_MS, HELD_ERR_MS, type ShotVerdict } from '@/lib/move/hoopsBody';   // HOOPS BODY (2026-10-07): the shot on the body's clock
import { replaySkipOn } from '../core/replaySkip';   // hoops-flow (owner 2026-11-12): any press skips the replay (knob hoops.replaySkipOn)
import { loadMarks } from '../core/loadMarks';   // lane/improve-hoops phase 3: the load's stages (logging only)
import { markShadowMover } from '../scene/ShadowCache';   // trim-threepoint: the balls are drawn into the phone shadow map as movers, never baked
import { mountThinGroup, mountThinJoin, mountThinLod, setThinLodTag, unmountThinLod } from '../scene/thinLodBatch';   // trim-threepoint: the racks, one active mesh a look
import { feel } from '@/lib/feel-panel/feel';

// ── TRIM-THREEPOINT (lane/trim-threepoint, 2026-12-03; owner: "3-Point is well over its phone limits when sideways" -> "Trim it back under
// the limits", no visible change, no gameplay change). Measured (scripts/probes/trim-threepoint): the phone row's worst frames were the
// shadow cache RE-BAKING the whole venue (+36 to +77 draws in a frame) each time a ball did what balls do here — a flight ball shown for a
// shot and then moving, a rack ball hidden as it is taken and then carried to the hand, the 25 rack skins settling into the bake after the
// money rules dressed them — and sideways the 22 rack balls in view were 22 active meshes (one per copy), the five stands five more.
//   * Every ball (the hand's, the flight pool's, the 25 on the racks, and their leather) is declared a shadow MOVER from the start
//     (ShadowCache.markShadowMover, trim-3v3's pass-ring precedent): it is drawn into the map every frame it is shown, which is where the
//     re-bakes put each of them anyway (demoted on its first move), so the map is the same picture and nothing re-bakes for a ball. The
//     rack balls cost two shadow draws a frame for that (one per look: they are instances).
//   * The rack balls' leather (instances of one hidden template per look) draws as one thin-instance batch per look, and the five stands
//     (five boxes of one size and material) as one batch: thinLodBatch, the palms' batching (the same matrices, the same shader; the
//     copies only leave the camera's pass, the shadow map keeps every caster).
// `perf.threePointTrim`: 1 = on (the batches on the tiers perf.thinLodProps batches, the phone; the movers wherever the shadow cache runs,
// the phone); 0 = as before.
export const THREE_POINT_TRIM = 1;
const threePointTrimOn = (): boolean => feel('perf.threePointTrim', THREE_POINT_TRIM) >= 0.5;
/**
 * The Venice palms (the master of each part and every copy: veniceBoardwalk names them `palm_hero_lod0_primitive0/1` and
 * `vb_palm_<i>_palm_hero_lod0_primitive0/1`). At the first corner rack the camera's line to the shooter runs through a palm, and the
 * occluder fade (core/OccluderFade) hides that copy while it is in the way: a baked caster hidden, then shown again, was a re-bake of the
 * whole map each time — the last two re-bakes left in the run (sideways 266 draws against 264, measured). As movers the palms are drawn
 * into the map each frame they are shown (one draw per detail level per part: they are instances), so a faded palm takes its shadow
 * with it, as the re-bake did, and nothing re-bakes.
 */
export const TP_PALM_CASTER = /^(vb_palm_\d+_)?palm_hero_lod0_primitive[01]$/;
let palmWatch: Observer<AbstractMesh> | null = null;
/** The thinLodBatch tags of this mode's batches (the probes' A/B holds them off: scene.__felTrimThreePoint). */
export const TP_THIN_TAGS = ['tp_rack_balls', 'tp_rack_stands'] as const;
/** A node and every mesh under it: a shadow mover from now on. */
function markMovers(n: { getChildMeshes(directDescendantsOnly?: boolean): AbstractMesh[] } & object): void {
  markShadowMover(n);
  for (const c of n.getChildMeshes(false)) markShadowMover(c);
}
/** The rack balls' leather, batched per look (after every build of the instances: a restyle disposes them and makes new ones). */
function batchRackBalls(scene: Scene): void {
  unmountThinLod(scene, 'tp_rack_balls');
  const sources = new Set<Mesh>();
  for (const row of rackBalls) for (const bm of row) for (const c of bm.getChildMeshes(false)) if (c.getClassName() === 'InstancedMesh') sources.add((c as InstancedMesh).sourceMesh);
  if (sources.size) mountThinLod(scene, [...sources], 'tp_rack_balls');
}

// ── PHASE1-FINISH (lane/phase1-finish, 2026-12-04; owner card v14: 3-Point sideways 113 active meshes against 93, "Do the two safe
// cuts, then raise to the measured number"). The second cut: the set pieces that stand twice in the sideways view, alike in shape and
// look, draw as one batch each (thinLodBatch: the same matrices, the same shader, the same pixels; held by the same-frame A/B,
// scripts/probes/phase1-finish): the venue's two lamp posts (`lpost`, `lhead`: plain meshes, each lamp its own material of the same
// values, so mountThinGroup with alikeMaterials) and the two boats on the water (sail_billboard_0 and _1: thin-instanced masters of
// the same hull and mast, mountThinJoin; their sails differ and stay apart). The props land after the venue, so the mode looks for
// them on its frames until they are there.
// `perf.threePointSetBatch`: 1 = on (the phone tier, as perf.thinLodProps); 0 = as before.
export const THREE_POINT_SET_BATCH = 1;
const setBatchOn = (): boolean => feel('perf.threePointSetBatch', THREE_POINT_SET_BATCH) >= 0.5;
// ── FX-PHONE (lane/fx-phone, 2026-12-05; owner card 21:00 UTC: "3-Point: the limit had to be 118, not 18" → "Hold 18: trim hot-hand and
// money-ball effects on phones"). Lane budgets measured a phone's live particles at a make: 18 (the net splash), 41 on a hot hand (+ the
// ball trail 23), 93 on the money ball (+ the mode's sparks 20 + the rim's money sparks 32), and the rim's flame on fire adds up to 25.
// On a PHONE with this on, the net splash (the owner's signature, 18) is the only particle effect 3-Point fires; what the others said is
// said with light and meshes, which cost no particle: the hot hand's ball flies glowing (its leather's emissive) inside a wide
// flame-orange halo where its trail was (BallHalo, the money ball's own glow in another colour); the money ball keeps its gold, its gold
// halo, its gold flash and its ring of light without the sparks; and a rim on fire burns in a crown of flame on the iron (RimFx
// particleFree: one additive sleeve, hoopsLook.PHONE_FLAME_CROWN) instead of a ring of flame particles. Desktop and TV: nothing read,
// nothing built, the same frame.
// `perf.threePointPhoneFxCap`: 1 = held to the splash on a phone; 0 = today's phone look.
export const THREE_POINT_PHONE_FX_CAP = 1;
/** The hot hand's halo on a phone (the trail's place): the burst sparks' orange (EffectsKit), apart from the money ball's gold, and a
 *  third wider than the money ball's (0.95 m). Look numbers. */
export const HOT_HALO_HEX = '#ff8f3d';
export const HOT_HALO_SIZE = 1.3;
/** …and the hot hand's ball itself glows (its leather's emissive, the money ball's 0.35 of gold the model): this orange × HOT_GLOW_K. Look numbers. */
export const HOT_GLOW_HEX = '#ff7a1a';
export const HOT_GLOW_K = 0.6;
let phoneFx = false;   // set at load: a phone, with the cap on
let hotHalos: BallHalosHandle | null = null;   // FX-PHONE: built on a phone with the cap on only
/** The set batches' tags (the probes' A/B holds them off: scene.__felSetBatch3pt). */
export const TP_SET_TAGS = ['tp_set_lamps', 'tp_set_boats'] as const;
/** The lamps' parts (the venue spec's lamp: NexusWebScene 'lamp') and the boats' parts (the venice kit's sail_billboard_*). */
const TP_LAMP_PARTS = ['lpost', 'lhead'] as const;
const TP_BOAT_PARTS = ['sail_hull', 'sail_mast', 'sail_cloth'] as const;
let setBatchTries = 0;
const setBatchDone = new Set<string>();
/** Once a second or so until every part is batched (or found unlike, or ~40 s pass): batch what has landed. */
function trySetBatch(scene: Scene): void {
  if (setBatchTries > 40 || setBatchDone.size >= TP_LAMP_PARTS.length + TP_BOAT_PARTS.length) return;
  setBatchTries++;
  const order = new Map<AbstractMesh, number>(); scene.meshes.forEach((m, i) => order.set(m, i));
  const byOrder = (a: AbstractMesh, b: AbstractMesh) => order.get(a)! - order.get(b)!;
  for (const name of TP_LAMP_PARTS) {
    if (setBatchDone.has(name)) continue;
    const ms = scene.meshes.filter((m) => m.name === name && m.getClassName() === 'Mesh' && !m.isDisposed()).sort(byOrder) as Mesh[];
    if (ms.length < 2) continue;
    mountThinGroup(scene, ms, 'tp_set_lamps', { alikeMaterials: true });
    setBatchDone.add(name);   // batched, or found unlike (the copies keep drawing): either way, once
  }
  for (const name of TP_BOAT_PARTS) {
    if (setBatchDone.has(name)) continue;
    const ms = scene.meshes.filter((m) => m.name === name && m.getClassName() === 'Mesh' && !m.isDisposed() && (m as Mesh).hasThinInstances).sort(byOrder) as Mesh[];
    if (ms.length < 2) continue;
    mountThinJoin(scene, ms, 'tp_set_boats');
    setBatchDone.add(name);
  }
}

let modeVenue: VenueHandle | null = null;   // ship pass 4: the mounted venue spec, disposed with the mode
const p6PlantSynth = new PlantWeightSynth();
let p6Location: string | undefined = undefined;
// HOOPS-10PHASE-2 (3PT corner camera): CameraDirector.clampToBounds derives its camera-roaming
// box from any VENUE_SHELL-named mesh in the scene — here that is basketball_h2h's 16x19
// venue_ground alone (no wall_/venue_box dressing in this venue spec). That box is barely
// wider than the court itself, while the camera's 'hoops' preset wants to stand WELL outside
// the sideline to frame a corner shooter opposite the rim (verified with a geometry probe: the
// camera's natural, unclamped vantage for the 30/150 deg corner racks sits ~13m out in X — more
// than the real NBA court is wide). The clamp then crushes that position back onto the sideline,
// which collapses the subject-to-rim viewing angle from ~5 deg to ~22-26 deg — inside a desktop
// lens but OUTSIDE a portrait phone's much narrower horizontal FOV (vertical-fixed FOV narrows
// horizontally below 1:1 aspect), so the rim fell out of frame on exactly the devices this app is
// built for. An invisible, unpickable, un-rendered box gives the camera that extra roaming room
// without moving the painted floor, without touching gameplay bounds, and without altering the
// 'hoops' preset or the per-frame follow math racks 2-5 ease through during the jog.
let camBoundsMesh: Mesh | null = null;
// CAM-FIXES: location decor (Blossom / Canopy trees) that fades while it is between the camera and the rim or the shooter. See threePointOcclusion.ts.
let fadeLeaves: FadeLeaf[] = [];
let fadeFrames = 0;   // frames since load: the decor is collected on the first, and looked for once more on the 90th if the venue mount was still building it
const fadeFocus: Pt[] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
function updateFadeLeaves(ctx: ModeContext, dt: number): void {
  if (fadeFrames === 0 || (fadeFrames === 90 && fadeLeaves.length === 0)) fadeLeaves = collectFadeLeaves(ctx.scene.meshes);
  fadeFrames++;
  if (fadeLeaves.length === 0) return;
  const cam = ctx.scene.activeCamera; if (!cam || !player) return;
  const p = player.root.position;
  fadeFocus[0].x = RIM.x; fadeFocus[0].y = RIM.y + 0.1; fadeFocus[0].z = RIM.z;   // the ring
  fadeFocus[1].x = p.x; fadeFocus[1].y = p.y + 1.3; fadeFocus[1].z = p.z;          // the shooter's chest
  updateFade(fadeLeaves, cam.position, fadeFocus, dt);
}
/** Exported so the rim-in-frame regression test builds the IDENTICAL box the mode mounts, not a guess at it. */
export const CAM_BOUNDS_SIZE = { width: 34, height: 6, depth: 30 } as const;
export const CAM_BOUNDS_CENTER = new Vector3(0, 3, 7);
/**
 * CAM-FIXES (2026-10-13, owner playtest: "can't see the hoop when shooting from the corners"): the box above, as the plain XZ rectangle the
 * director clamps against. MEASURED on the running rig (scratch cam-fixes, Playwright, stepped 60 Hz): the box MESH never reached the
 * real camera. mountVenue hands CameraDirector an EXPLICIT box (setBounds) and an explicit box ignores invalidateBounds() — so the
 * 'venue_box_3pt_cam_bounds' mesh was only ever seen by its own unit test. In Venice the baked map's box happens to be wide enough
 * (camera at x 11.8 on a corner rack); in Blossom Park / Canopy / Rooftop / Orbit the box is the 16 m ground, the camera is pinned at
 * x 6.8 and the rim is 0.44 of a screen off-frame on a portrait phone (100 % of the frames at both corner racks). This rectangle goes
 * to CameraDirector.extendBounds, which unions it into whatever box is in force.
 */
export const CAM_BOUNDS_RECT = {
  minX: CAM_BOUNDS_CENTER.x - CAM_BOUNDS_SIZE.width / 2, maxX: CAM_BOUNDS_CENTER.x + CAM_BOUNDS_SIZE.width / 2,
  minZ: CAM_BOUNDS_CENTER.z - CAM_BOUNDS_SIZE.depth / 2, maxZ: CAM_BOUNDS_CENTER.z + CAM_BOUNDS_SIZE.depth / 2,
} as const;

/** What load() does for the corner racks' camera, as one call so the unit test can run the same code the mode runs. */
export function widenCamBounds(dir: Pick<CameraDirector, 'invalidateBounds' | 'extendBounds'>): void {
  dir.invalidateBounds();               // the mesh above, for a venue with no explicit box (the VenueKit fallback)
  dir.extendBounds(CAM_BOUNDS_RECT);    // …and the rectangle, for the one with (every mountVenue)
}

// ── EXACT tuned constants (verbatim from the proven 2D/R3F shootout) ──
const RACKS = 5;
const BALLS_PER_RACK = 5;
const GAME_LEN = 60;
/** 2009 field size. Top FINALISTS advance from qualifying to the final round. */
const FIELD_SIZE = 6;
const FINALISTS = 3;
// The real NBA three-point line is NOT a constant radius: 6.71m in the corners,
// 7.24m at the top of the arc. The racks sit ON that line, so a corner rack is a
// genuinely shorter shot than the top-of-key rack — which is the reason the top
// rack is the hard one in the real contest. A single radius flattened that away.
// Re-exported from the shared basketball core so 3PT and the 5-on-court modes
// cannot drift to different three-point lines. Names kept for 3PT's own tests.
export const RACK_CORNER_R = THREE_CORNER_R;   // NBA corner three
export const RACK_TOP_R = THREE_TOP_R;         // NBA top-of-arc three
export const RACK_ANGLES = [30, 60, 90, 120, 150].map((d) => (d * Math.PI) / 180);
/** Radius at a given arc angle: corner distance at the ends, top distance at 90 deg. */
export const rackRadius = threePointRadius;

/** Rim position matches VenueKit.buildCourt's hoop. */
export const RIM = new Vector3(0, RIM_HEIGHT_M, -0.6);

/** Rack stations swept along the arc in FRONT of the rim (+z side). */
export const RACK_POS = RACK_ANGLES.map(
  (a) => new Vector3(RIM.x + rackRadius(a) * Math.cos(a), 0, RIM.z + rackRadius(a) * Math.sin(a)),
);

/**
 * TV MODE (mission Phase C, 2026-09-13).
 *
 * Mirroring delays the PICTURE, not the input: on AirPlay or Chromecast the player sees the meter at the
 * perfect moment, presses, and the press lands 60–300 ms late — every time, consistently, through no error
 * of their own. So on a mirrored display the window is widened to give that time back. It is compensation
 * for a display, not a difficulty setting.
 *
 * Read once per load rather than per shot: a player who changes the setting mid-rack would otherwise be
 * judged by two different windows inside one rack. HOOPS-10PHASE-2 phase 2: applied to the shared ShotMeter
 * via `widenBy` now, not to a pair of fixed constants — the window it widens IS the window the meter grades.
 */
let shotFactor = 1;
/** How long the ball lives off the iron before the next ball is in the hand. Long enough to SEE where
 *  the miss went (that is the whole point), short enough that a shootout still feels like a shootout. */
const RIM_OUT_SEC = 0.85;
/** Seconds to travel between rack stations. */
const MOVE_SEC = 0.85;             //TUNE(elijah)
/** How long the standings board holds between rounds. */
const STANDINGS_SEC = 4.0;         //TUNE(elijah)

type Phase = 'move' | 'shoot' | 'flight' | 'standings' | 'done';
type Round = 'qualifying' | 'final';
/** IMPROVE (2026-10-06) #6: the practice rack runs before qualifying — no clock, no field, nothing posted. */
type RunRound = Round | 'practice';

export interface Shooter {
  name: string;
  score: number;
  isPlayer: boolean;
  shot: boolean;      // has posted a score this round
  /** IMPROVE (2026-10-06) #7: a rival's skill this round (the one its reveal draws with), for the board's HOT / COLD tag. */
  skill?: number;
}

/** Fictional rivals — deliberately not real 2009 competitors, since shipping
 *  real athletes' names is a licensing question, not an engineering one. */
const RIVAL_NAMES = ['V. MARCH', 'D. OKAFOR', 'R. SOLIS', 'T. HALE', 'K. NDIAYE'];

/**
 * A rival's round score. Real 2009 scores ran ~9-19 in qualifying and ~12-19 in
 * the final, so this centres there rather than spanning the full 0-30 — a field
 * that can post 3 or 29 makes the player's own score feel arbitrary.
 * `skill` biases the centre; the triangular draw keeps extremes rare.
 */
export function simulateRival(skill: number, round: Round, moneyRack = false): number {
  // IMPROVE (2026-10-06) #5: a contest with a money rack gives every shooter one (threePointRules.rivalCentre's bonus, and
  // the 34 a perfect run can post); without one this is the shipped draw exactly
  const centre = rivalCentre(skill, round, moneyRack);
  const spread = round === 'final' ? 3.2 : 4.0;
  const tri = (Math.random() + Math.random()) / 2;          // triangular, centred
  const raw = centre + (tri * 2 - 1) * spread * 2;
  return Math.max(3, Math.min(moneyRack ? perfectRun(0) : 30, Math.round(raw)));
}

let player: SpawnedCharacter | null = null;
let meter3d: ShotMeter3DHandle | null = null;
// HOOPS-10PHASE-2 phase 2: ONE METER, shared with 1v1 / 3v3 (BasketballCore.ShotMeter), graded against the
// jumpshot clip's real release frame instead of an independent sweeping bar. `shotInputMode` picks which edge
// of the press grades it; both modes read the SAME greenCenter01 / greenHalfWidth01 this meter computes.
let shotMeter = new ShotMeter();
let shotInputMode: ShotInputMode = DEFAULT_SHOT_INPUT;
/** True while a hold-release press is held (the gather + jumper are playing, the meter is running toward its own end). */
let holding = false;
/**
 * HOOPS BODY (2026-10-07, Mirror & coaching Phase 7 — the plan's row 6): THE SHOT BY BODY. A real jump starts the hold (the
 * press's own pressHold: the meter and the rise), and the real release is graded against the body's own apex
 * (lib/move/hoopsBody BodyShot, both instants on the capture clock, so the camera's lag cancels out); the meter is then
 * placed where that timing puts it and released through releaseHold, so the make, the arc and EARLY / LATE are the pad's.
 * While the body's shot is up the meter does not run out on it (the take-off and the release are told late). The pad's
 * press path is untouched: nothing below runs without a body event.
 */
const bodyShot = new BodyShot();
/** App ms the body began this ball's shot (−1: the body has not). */
let bodyShotAt = -1;
/** Distance narrows the window exactly like a defender does (BasketballCore.distanceContest01 → ShotMeter.start's
 *  contestLevel01) — the top-of-key rack (7.24 m) is the hard one, the corners (6.71 m) the forgiving ones, same
 *  as the real event. Capped at 0.4 so a deep rack is harder, not a different game. */
function distanceContestForRack(rackIdx: number): number {
  const at = RACK_POS[Math.min(Math.max(rackIdx, 0), RACKS - 1)];
  return distanceContest01(Vector3.Distance(at, RIM), RACK_CORNER_R, RACK_TOP_R) * 0.4;
}
/** A fresh ball in the shooter's hand: draw the band at this rack's window. Tap-timing starts the sweep running
 *  (desynced so it cannot be memorised); hold-release shows the band but leaves the meter paused for the press. */
function beginShootPhase(): void {
  // IMPROVE (2026-10-06) #8: the shot input is shown on READY and can be switched on the pause screen
  // (components/games/three-point-options.tsx); a switch takes effect from the next ball — never inside one
  shotInputMode = readShotInputMode();
  if (plantWeightOn() && phase6AudioAllowed('threepoint')) {
    const g = SoundKit.phase6Graph();
    if (g) p6PlantSynth.play(g.ctx, g.sfx, { surface: resolveCourtSurface(p6Location), grade: 'good', speed01: 0.55, kind: 'plant', actorId: '3pt-me' });
  }
  shotMeter.start(distanceContestForRack(S.rack), 'jumper', 0);
  shotMeter.widenBy(shotFactor);
  bodyShot.reset(); bodyShotAt = -1;   // HOOPS BODY: a new ball, a new shot
  meter3d?.begin({ center: shotMeter.greenCenter01, half: shotMeter.greenHalfWidth01 });
  if (shotInputMode === 'tap-timing') shotMeter.update(Math.random() * shotMeter.durationSec);
  else shotMeter.active = false;   // HOLD-RELEASE: shown, not running — the press starts it
  holding = false;
}
/** Owner decision 2026-09-05: the contest's other shooters are ROSTER BODIES waiting behind the arc (idle, never seen
 *  shooting — D4's ruling stands); they replace the venue's capsule placeholders. */
let rivalBodies: (SpawnedCharacter | null)[] = [];
/**
 * HOOPS MOTION phase 3d: ONE OWNER PER BODY. The shooter's clips were played from five places with raw onEnd chains (the set's freeze, the
 * follow-through → absorb → idle, the make's celebrate → idle) — and Babylon raises a clip's end from stop() too, so a link CUT by the next
 * clip ran its chain anyway: the celebrate cut the absorb and the absorb's chain faded idle in over the celebrate; the next ball's set cut
 * the celebrate and ITS chain faded idle in over the set, which then froze back in over the idle (rE's weight log: the gather / jumpshot /
 * follow-through each at full weight on top of idle_stand, 80 frames of one shot; celebrate + jumpshot on four more). Every play goes
 * through a BeatOwner now: a cut beat's end is ignored (its token), a chain is a beat started from onSettle, and the body settles into the
 * loop it asked for last. The sideline bodies' reactions too.
 */
let beats: BeatOwner | null = null;
let rivalBeats: (BeatOwner | undefined)[] = [];
/**
 * IMPROVE (2026-10-06) #13: PARK THE SIDELINE. The five skinned bodies played their idle through the whole run, but they only
 * act on the board (each answers its number). Outside a board their clips are paused on the frame they are at — the pose
 * holds, the bones stop changing, so their skins stop being rebuilt — and they play again the moment a board is up.
 */
let sidelineParked = false;
function sidelinePark(park: boolean): void {
  if (park === sidelineParked) return;
  sidelineParked = park;
  for (const b of rivalBodies) {
    const g = b?.animator.currentGroup;
    if (!g) continue;
    if (park) { if (g.isPlaying) g.pause(); }
    else if (g.isStarted && !g.isPlaying) g.play(g.loopAnimation);
  }
}
const RIVAL_SEEDS = ['#F25F5C', '#2EC4B6', '#FFBF47', '#5B8DEF', '#B07CF5'];
let ball: Mesh | null = null;
const NET_EXIT_SEC = 0.55;   // NET EXIT: the made ball is live (falling, bouncing) this long before the next ball is in the hand
/**
 * IMPROVE (2026-10-06) #1: NEXT BALL UP AT RELEASE. A shot in the air is its own record now — its ball, its arc, its bounce,
 * what the release decided (the make, the grade, the gold, the timing error) and the call it lands with — so the hand can
 * take the next ball off the rack NEXT_UP_SEC after the release while this one finishes its flight, its rim play and its
 * bounce on its own (advanceBall waited out the flight plus 0.55 s / 0.85 s before). `ball` stays the HAND's ball (the carry,
 * the motion layers and the pick all hold it); at the release it is let go and hidden, and a flight ball flies from where it was.
 */
interface Flight {
  mesh: Mesh;
  skin: { mesh: AbstractMesh; base: Material; money: Material }[];
  arc: ShotArc;
  sim: BallSim;
  state: 'idle' | 'air' | 'out';
  /** Seconds left of the ball living off the iron / out of the net (state 'out'). */
  out: number;
  made: boolean; perfect: boolean; money: boolean;
  /** The release's signed timing error (shotErr at the press): early is short, late is long. */
  err: number;
  /** The booth's call for this ball, said when it reaches the iron (null: said, or stale). */
  call: MicEvent | null;
  /** One landing beat a ball (contactMake / missClank). */
  contact: boolean;
  /** The run ended with this ball in the air (the horn): it still lands, but no banner, no call, no celebration. */
  quiet: boolean;
  /** The run's last ball: its landing, not a timer, brings up what comes next (the board, or qualifying after practice). */
  endsRun: boolean;
  /** The streak was ON FIRE when this ball was released (the next shot may have moved it by the time this one lands). */
  hot: boolean;
  seq: number;
}
let flights: Flight[] = [];
let flightSeq = 0;
/** Seconds until the next ball comes off the rack (after a release); −1 = none pending. */
let nextUpIn = -1;
/** Signed timing error of the shot in flight: negative = EARLY (short), positive = LATE (long). */
let shotErr = 0;
let ballMat: StandardMaterial | null = null;   // the plain sphere until the Meshy skin lands (and if it never does)
let trail: ParticleSystem | null = null; let trailLevel: TrailLevel = 'off';
/** POLISH (2026-09-17): the next ball comes off the RACK into the hand over PICK_SEC (it teleported 4–9 m from wherever the last one landed — measured: a 6 m ball jump on every ball). */
let pick: { from: Vector3; t: number; mesh: Mesh; r: number; b: number; hand: TransformNode | null } | null = null;   // IMPROVE (2026-10-06) #12 #14: its rack slot, and the hand bone looked up once
/** IMPROVE (2026-10-06) #14: the hot path's scratch vectors (the pick's target, the meter's anchor, the pick's palm offset). */
const tmpTo = new Vector3(), tmpMeter = new Vector3(), tmpPalm = new Vector3();
/** Where the pick is headed this frame: the PALM of the hand drawn on his right, written into `tmpTo` (no allocation). */
function pickTarget(): Vector3 {
  if (!player || !ball || !pick) return tmpTo;
  const handName = hoopsHand(player);
  const hand = pick.hand ??= boneNode(player.skeleton, handName) ?? null;
  if (hand) { hand.computeWorldMatrix(true); tmpPalm.copyFrom(palmOffsetOf(ball, handName)); Vector3.TransformCoordinatesToRef(tmpPalm, hand.getWorldMatrix(), tmpTo); }
  else tmpTo.set(0.3, 1.0, 0.3).addInPlace(player.root.position);
  return tmpTo;
}
let ring: PlayerRingHandle | null = null;   // PLAYER RING (no turbo here: the ring stays full, the glyph says who you are)   // `mesh` = the rack ball that travels; the live ball is hidden until the hand
const PICK_SEC = 0.24;   // the ball's trail: lit for the flight of a hot hand, a white cut on the money ball
/** IMPROVE (2026-10-06) #15: the trail is STOPPED while off (applyTrail 'off' left the 120-particle system running at rate 0
 *  between hot-hand shots); a level that lights it starts it again. */
function setTrail(level: TrailLevel, hex?: string): void {
  if (!trail || level === trailLevel) return;
  if (phoneFx && level !== 'off') return;   // FX-PHONE: a phone held to the splash never lights it (the hot halo says it: launch)
  trailLevel = level;
  if (level === 'off') { trail.stop(); return; }
  applyTrail(trail, level, hex);
  if (!trail.isStarted()) trail.start();
}
/** IMPROVE (2026-10-06) #1: the trail rides one ball at a time — the hand's while a shot rises, then the flight it left as. */
function trailOn(mesh: AbstractMesh | null): void { if (trail && mesh) trail.emitter = mesh; }
/** The live ball's skin meshes with their leather and their money-ball gold, swapped per shot. */
let ballSkin: { mesh: AbstractMesh; base: Material; money: Material }[] = [];
/** One gold clone per shared skin material — the rack balls and the live ball all wear the same two. */
const moneyMats = new Map<Material, Material>();
function moneyMatFor(base: Material): Material {
  let m = moneyMats.get(base);
  if (!m) {
    const c = cloneForTint(base as Material & { albedoColor?: Color3; diffuseColor?: Color3 }, `${base.name}_money`) as (Material & { albedoColor?: Color3; diffuseColor?: Color3; emissiveColor?: Color3 }) | null;
    if (!c) return base;
    c.albedoColor?.copyFrom(MONEY_COLOR); c.diffuseColor?.copyFrom(MONEY_COLOR);
    if (c.emissiveColor) c.emissiveColor.copyFrom(MONEY_COLOR.scale(0.35));   // a touch of glow so the money ball reads at distance under the venue grade
    m = c; moneyMats.set(base, m);
  }
  return m;
}
/** FX-PHONE: one glowing clone per shared skin material for the hot hand's flight on a capped phone. Made when the skin lands (skinBall),
 *  as the money clone is: later the leather may carry the set batches' material plugin (thinLodBatch, the rack balls), and a clone of it
 *  then throws — measured: the first hot flight stopped the run. A clone that cannot be made leaves the leather (the halo still says it). */
const hotMats = new Map<Material, Material>();
function hotMatFor(base: Material): Material {
  let m = hotMats.get(base);
  if (!m) {
    let c: (Material & { emissiveColor?: Color3 }) | null = null;
    try { c = cloneForTint(base as Material & { albedoColor?: Color3; diffuseColor?: Color3 }, `${base.name}_hot`) as (Material & { emissiveColor?: Color3 }) | null; } catch { c = null; }
    if (!c) { hotMats.set(base, base); return base; }
    if (c.emissiveColor) c.emissiveColor.copyFrom(Color3.FromHexString(HOT_GLOW_HEX).scale(HOT_GLOW_K));
    m = c; hotMats.set(base, m);
  }
  return m;
}
/** Dress a ball sphere in the Meshy leather; `money` paints it gold. Resolves with the skin meshes (empty if the skin did not land). */
async function skinBall(sphere: Mesh, money: boolean): Promise<{ mesh: AbstractMesh; base: Material; money: Material }[]> {
  const ok = await dressMeshyBall(sphere, 'basketball');
  if (!ok || sphere.isDisposed()) return [];
  const out: { mesh: AbstractMesh; base: Material; money: Material }[] = [];
  for (const mesh of sphere.getChildMeshes()) {
    if (!mesh.material) continue;
    const pair = { mesh, base: mesh.material, money: moneyMatFor(mesh.material) };
    if (phoneFx) hotMatFor(mesh.material);   // FX-PHONE: the hot glow's clone, made now (see hotMatFor)
    if (money) mesh.material = pair.money;
    out.push(pair);
  }
  return out;
}
/** One ball-rack per station: the frame plus its five balls. */
let rackBalls: Mesh[][] = [];
let rackMeshes: Mesh[] = [];
/** IMPROVE (2026-10-06) #12: where each rack ball sits on its rack. A picked ball used to be left where the hand caught it
 *  (disabled), so the final's refilled racks showed those balls floating at hand height by every station. */
let rackHome: Vector3[][] = [];
/** IMPROVE (2026-10-06) #11: the 25 rack balls' leather — instances of one hidden template per look (2 draw calls, not 25). */
let rackSkin: InstancedBallSkin | null = null;
let rackMat: StandardMaterial | null = null;
/** IMPROVE (2026-10-06) #12: a still mesh's world matrix (and its skin's) is computed once, until the hand takes it. */
function freezeTree(m: Mesh): void { m.freezeWorldMatrix(); for (const c of m.getChildren(undefined, false)) (c as AbstractMesh).freezeWorldMatrix?.(); }
function thawTree(m: Mesh): void { m.unfreezeWorldMatrix(); for (const c of m.getChildren(undefined, false)) (c as AbstractMesh).unfreezeWorldMatrix?.(); }

/** Regulation ball vs the money ball. In the real contest (and in 2K9) the money
 *  ball is a different colour — seeing it coming is part of the tension, and it
 *  is the only cue that the next shot is worth double. */
const BALL_COLOR = Color3.FromHexString('#c1571f');       // leather orange
const MONEY_COLOR = Color3.FromHexString('#ffd75e');      // money-ball gold

/** Hide the balls already taken, so a rack visibly empties as it is shot. */
function syncRacks(): void {
  for (let r = 0; r < rackBalls.length; r++) {
    for (let b = 0; b < rackBalls[r].length; b++) {
      // Racks ahead stay full; the current rack empties left-to-right; racks
      // already finished stay empty.
      const taken = r < S.rack || (r === S.rack && b < S.ballIdx);
      if (!(pick && pick.mesh === rackBalls[r][b])) rackBalls[r][b].setEnabled(!taken);   // setEnabled, not isVisible: the Meshy skin is a child node and isVisible does not cascade; the travelling pick keeps its own state
    }
  }
}

/** Recolour the loaded ball for whichever shot is next up. */
/**
 * HOOPS-DEPTH S2 (2026-09-23): THE SET. The shooter stood in `idle_stand` — arms down, knees straight, on every frame of
 * the body smoke (731 / 731 straight-armed) — while the bar swept, and the whole jump shot (load, rise, release) played
 * AFTER the press at 1.5×: a pop from a stand, the decision before the body. 2K's catch-and-shoot is a SET: the feet
 * plant and the knees load as the ball arrives, and the press is the release out of that. So the catch lands in the
 * pull-up gather (the plant + the ball to the chest, 0.3 s) and HOLDS its loaded frame while the bar sweeps; the jump
 * shot fades out of it at the fire. `freezeAtEnd` parks the clip live so the rise fades FROM the set, not from idle.
 */
function setFeet(): void {
  if (!player) return;
  beats?.beat(CATCH_HOP_CLIP, { fadeSec: 0.1, holdEnd: true });   // HOOPS MOTION phase 3d: held on its loaded frame until the shot cuts it (hoops-shot-content: a hop into the set — the pull-up gather's set key in the same 0.3 s)
  beats?.loop(WATCH_IDLE, { fadeSec: 0.2 });   // …and after the shot's chain, the body settles here (the set is in flight: not played now)
  console.info('[3PT-SET] feet set — loaded for the release');
}

function dressBall(): void {
  syncRacks();
  const money = isMoneyBall(S.ballIdx);
  for (const p of ballSkin) p.mesh.material = money ? p.money : p.base;   // the Meshy leather, or its gold
  if (ball) halos?.set(ball, money);   // vis-hoops-dunk: and its glow
  if (!ballMat) return;
  ballMat.diffuseColor = money ? MONEY_COLOR : BALL_COLOR;
  // A touch of emissive so the money ball reads at distance under the venue grade.
  ballMat.emissiveColor = money ? MONEY_COLOR.scale(0.35) : Color3.Black();
}

// A ModeDefinition is a module singleton, so its state is shared by every
// harness instance that mounts it. In dev, React mounts twice (StrictMode /
// Fast Refresh): instance A loads, instance B loads, then A's teardown runs and
// nulls player/ball/arc out from under the LIVE instance B. update() then
// early-returns forever — the scene renders, the camera tracks, and nothing
// ever moves. Counting loads against disposals lets a stale teardown skip.
let loadCount = 0;
let disposeCount = 0;
// ── A+ P0 CONTACT-lite (PM brief THREEPOINT-A-PLUS-P0, 2026-09-06) ────────────────────────────────────────────
// The release names the result (scorePop / feel.impact / score SFX stay where they were); the RIM answers when the ball
// arrives — a soft shake + HoopJuice on a make, a clank on a miss. No hang slowMo, no dunk hit-stop, no FOV stack.
let rimFx: RimFxHandle | null = null;   // vis-hoops-dunk
let stands: ModeCrowd | null = null;   // w3-crowds (A9.9): the crowd on the far sand
let evening: DuskHandle | null = null, eveningAt: number | null = null;   // lane/rich-venice: the showcase court's sky turns pink as the run runs down (null on every other court)
let halos: BallHalosHandle | null = null;   // vis-hoops-dunk
const replayGate = new ReplayGate();   // vis-hoops-dunk: which make earns a broadcast replay (reset with each run)
let dressing: ShootoutDressingHandle | null = null;   // vis-hoops-dunk: the racks' LED trim and aprons, the scoreboard
let hoopJuice: HoopJuice | null = null;   // juice-only ring + net + material clones at RIM; no meshy_hoop_* transform is touched
let landing: { perfect: boolean; money: boolean } = { perfect: false, money: false };   // what the release decided, for the landing beat (one landing beat per ball: Flight.contact)
// ── THE MIC (owner, 2026-09-24: "add a MC announcer on the mic at the events so it has better commentary and audio") ──────
// The court's MC calls the contest: the welcome, the racks, the money ball, every shot AT THE RIM (the release already
// shows it with the score SFX; saying it there would spoil the ball in the air), the streaks and the cold spells, ten
// seconds, the buzzer, the board, the final and the champion. The stands answer; the sidekick jumps in on the hot hand.
// Speech never touches play: nothing here waits on a voice, and no timing or score reads it.
let mic: ModeMic | null = null;
let micOpened = false, micQuiet = false;
/** The call for the shot in the air — decided with the shot at the release, spoken when the ball reaches the iron. */
let micLanding: MicEvent | null = null;
/** Misses in a row (the mode keeps no such count: its 'cold' heat only means "no streak"), for the cold-spell call. */
let missRun = 0;
/** The final's "that's the number" call, once per run. */
let micClinched = false;
// ── BIOMECH-HOOPS-WAVE1 (2026-09-08) ────────────────────────────────────────────────────────────────────────────
let posture: { layer: PostureLayer; dispose(): void } | null = null;
/** HOOPS MOTION phase 3: the shooter's carry — the shared hoops carry (ballCarry), so its fixes reach the shootout: the jog's two-hand
 *  chest hold (setHold, 3PT's own carryApply until now), the wrists, the right hand. The shooter never dribbles. */
let carry: BallCarry | null = null;
let polish: AnimPolishHandle | null = null;   // lane/anim-polish: the shooter's drawn pose's last word (anim/animPolish)
let layers: MotionMount | null = null;   // HOOPS MOTION phase 3c
const bio: HoopsPostureInput = { ...HOOPS_INPUT_IDLE, role: 'offense', hasBall: true };
let shotWin: ShotWindow = 'none', shotSec = 0;
let releaseIn = -1;                        // seconds until the ball leaves the hand (the jumpshot's release frame); −1 = none pending
let pendingMade = false;
let pendingPerfect = false;   // Phase 9: the release's grade, for the result banner at the rim
/** RIM PLAY (2026-09-18): planned at the fire from the timing, started with the arc at the release frame. */
let pendingPlay: RimPlay | null = null;
/** The jumpshot's pace on the release: the timing decision is the press, the ball leaves at the clip's release frame
 *  RELEASE_FRAME_01 · 0.9 s / 1.5 ≈ 0.27 s later — the hand, not a point over the head. */
const SHOT_CLIP_SPEED = 1.5;
const FACE_RATE = 10, FACE_RIM_RATE = 8;
const S = {
  phase: 'move' as Phase,
  lookX: 0, lookY: 0,   // R stick → camera look (MODE-STICK-FACE family, 2026-09-07)
  rack: 0,
  ballIdx: 0,
  pts: 0,
  streak: 0,
  best: 0,
  clock: GAME_LEN,
  moveT: 0,
  from: new Vector3(),
  /** Live wind-up charge streamed from a phone; 0 when playing on keys. */
  charge: 0,
  fired: false,
  // ── contest layer ──
  round: 'qualifying' as RunRound,
  /** IMPROVE (2026-10-06) #5 #6: the READY screen's picks are read on the run's first frame (the card is up after load). */
  optsRead: false,
  /** IMPROVE (2026-10-06) #5: the all-money rack, zero-based (NO_MONEY_RACK: none — the 2009 format). */
  moneyRack: NO_MONEY_RACK,
  /** IMPROVE (2026-10-06) #4: this run's release grades, one character a ball (threePointRules.pushPip). */
  pips: EMPTY_PIPS,
  /** IMPROVE (2026-10-06) #3: the projected qualifying cut (threePointRules.projectedCut), fixed with the field's skills. */
  cut: 0,
  /** IMPROVE (2026-10-06) #2: how long this board has been up (a press skips it only after SKIP_ARM_SEC). */
  boardAge: 0,
  field: [] as Shooter[],
  /** Per-rival skill 0..1, fixed for the whole contest so form is consistent. */
  skills: [] as number[],
  standingsT: 0,
  /** The hero answered their posted number this standings window (celebrate/flinch, once). */
  heroReacted: false,
  /** Rival field indices awaiting a staged reveal, weakest first — the
   *  favourite's number lands last, which is the drama a results board is FOR. */
  revealQueue: [] as number[],
  /** Tiebreak playoffs run so far (a tied final is shot again by the tied shooters). */
  playoff: 0,
  revealT: 0,
  /** True while the finalists' FINAL scores post before the player's run (never in a rivals-only playoff: no run follows). */
  finalistsPosting: false,
  /** The player's final card, kept while a rivals-only playoff runs (its board no longer holds the player). */
  finalCard: null as FinalCard | null,
  eliminated: false,
  /** Previous hero position, for the camera's velocity term. */
  prevPos: new Vector3(),
  vel: new Vector3(),
};

function resetState(): void {
  S.phase = 'move'; S.rack = 0; S.ballIdx = 0; S.pts = 0; S.streak = 0; S.best = 0;
  S.clock = GAME_LEN; S.moveT = 0; S.charge = 0; S.fired = false; replayGate.reset();
  S.from.copyFrom(RACK_POS[0]);
  S.round = 'qualifying';
  S.standingsT = 0;
  S.heroReacted = false;
  S.revealQueue = [];
  S.revealT = 0;
  S.playoff = 0;   // S is module state: a second contest in the session started with the last one's playoffs spent
  S.finalistsPosting = false;
  S.finalCard = null;
  S.eliminated = false;
  S.skills = RIVAL_NAMES.map(() => 0.25 + Math.random() * 0.7);
  S.field = [
    { name: 'YOU', score: 0, isPlayer: true, shot: false },
    ...RIVAL_NAMES.slice(0, FIELD_SIZE - 1).map((name, i) => ({
      name, score: 0, isPlayer: false, shot: false, skill: S.skills[i],
    })),
  ];
  S.optsRead = false; S.moneyRack = NO_MONEY_RACK; S.pips = EMPTY_PIPS; S.boardAge = 0;
  S.cut = projectedCut(S.skills);
}

/** IMPROVE (2026-10-06) #7: the rival skills were re-rolled for a new board — each card carries the one its reveal draws with
 *  (the reveal reads S.skills[index − 1]; the tag must predict that draw, not another). */
function tagSkills(): void { S.field.forEach((f, i) => { f.skill = f.isPlayer ? undefined : S.skills[i - 1] ?? 0.5; }); }

/**
 * IMPROVE (2026-10-06) #5 #6: the READY screen's picks (components/games/three-point-options.tsx), read when the run starts —
 * never on a staked or head-to-head run (threePointRules.optionsOffered). The racks' gold follows the money rack.
 */
function readRunOptions(ctx: ModeContext): void {
  S.optsRead = true;
  const search = typeof window === 'undefined' ? '' : window.location.search;
  const o = runOptions(search, { practice: readPracticePick(), moneyRack: readMoneyRackPick() });
  S.moneyRack = o.moneyRack;
  S.cut = projectedCut(S.skills, S.moneyRack !== NO_MONEY_RACK);
  if (o.practice) { S.round = 'practice'; S.pips = EMPTY_PIPS; pushHud(ctx, 'PRACTICE RACK — NO CLOCK'); }
  else if (S.moneyRack !== NO_MONEY_RACK) pushHud(ctx, `MONEY RACK ${S.moneyRack + 1}`);
  restyleRacks();
  dressBall();
  console.info(`[3PT] run options: practice ${o.practice ? 'on' : 'off'}, money rack ${S.moneyRack < 0 ? 'none' : S.moneyRack + 1}`);
}
/** The rack balls wear the gold the money rules give them now (the skin may land before or after the picks are read). */
function restyleRacks(): void {
  if (!rackSkin) return;
  const scene = rackBalls[0]?.[0]?.getScene();
  const trim = !!scene && threePointTrimOn();
  if (trim) unmountThinLod(scene, 'tp_rack_balls');   // trim-threepoint: the restyle disposes the batched copies
  rackSkin.restyle();
  for (const row of rackBalls) for (const bm of row) if (!(pick && pick.mesh === bm)) freezeTree(bm);
  if (trim) { for (const row of rackBalls) for (const bm of row) markMovers(bm); batchRackBalls(scene); }   // trim-threepoint: the new leather
}

/** vis-hoops-dunk: what the set's scoreboard and racks are told — the numbers the HUD already shows (read only). */
function dressState(): Parameters<ShootoutDressingHandle['update']>[0] {
  const practice = S.round === 'practice';
  return { score: S.pts, rack: S.rack, racks: RACKS, clock: practice ? null : S.clock, streak: S.streak, fireAt: FIRE_STREAK, moneyRack: !practice && S.moneyRack !== NO_MONEY_RACK, moneyRackIdx: practice ? -1 : S.moneyRack };
}

/** Reset only the per-run shooting state, keeping contest standings. */
function resetRun(): void {
  endFlights();   // IMPROVE (2026-10-06) #1: nothing from the last run is still in the air
  nextUpIn = -1; S.pips = EMPTY_PIPS;   // IMPROVE (2026-10-06) #4: a fresh run's pips
  S.phase = 'move'; S.rack = 0; S.ballIdx = 0; S.pts = 0; S.streak = 0;
  S.clock = GAME_LEN; S.moveT = 0; S.charge = 0; S.fired = false; replayGate.reset();   // vis-hoops-dunk: a fresh run's replays
  S.from.copyFrom(RACK_POS[0]);
  shotWin = 'none'; releaseIn = -1; holding = false;
  if (player && ball) { ball.setEnabled(true); attachBallToHand(ball, player.skeleton, hoopsHand(player)); }   // BIOMECH-HOOPS-WAVE1 — HOOPS MOTION phase 3: the right hand as drawn (IMPROVE #1: shown — a release hides it)
  dressBall();   // the racks refill and the hand's ball wears its gold
}

/** Posted shooters by score; anyone still to post sinks to the bottom (their
 *  card reads "—" until their number lands). */
const standings = (): Shooter[] =>
  [...S.field].sort((a, b) => (b.shot ? b.score : -1) - (a.shot ? a.score : -1));

/** Top posted rival score — the number the session should report as opponentScore. */
export function topRivalScore(board: Shooter[]): number {
  const rivals = board.filter((f) => !f.isPlayer && f.shot);
  return rivals.length ? Math.max(...rivals.map((f) => f.score)) : 0;
}

/** A rack's last ball is the money ball — 2 points instead of 1. IMPROVE (2026-10-06) #5: every ball of the money rack the
 *  player picked is one too (never in the practice rack). */
const isMoneyBall = (i: number, rack: number = S.rack): boolean => moneyBall(rack, i, S.round === 'practice' ? NO_MONEY_RACK : S.moneyRack);

/** Phase 9: a banner pushed once used to be cleared by the next frame's pushHud (banner ?? null) — the shootout's
 *  "MISS — FRONT RIM" lived for one frame, invisible (and never reached the caption bus). It holds for this long now. */
const BANNER_HOLD_SEC = 0.9;
let bannerText: string | null = null, bannerUntil = 0;
/**
 * IMPROVE (2026-10-06) #10: ONLY WHAT CHANGED GOES TO THE HOST. Every frame built the whole HUD (a sorted copy of the field,
 * a filter/map for the need, three toFixed→Number) and the host replaced its React state with it — a re-render a frame for a
 * clock that ticks once a second. The values are read without the sort or the string work, compared with what the host was
 * last told (`hudMemo`), and only the keys that differ are sent; the host merges them. The board is rebuilt only when what it
 * shows can have changed (boardSignature). A banner pushed explicitly always goes (the same words twice are two calls).
 */
const hudMemo = new Map<string, HudValue>();
const r2 = (x: number): number => Math.round(x * 100) / 100;
const r3 = (x: number): number => Math.round(x * 1000) / 1000;
/** "1/5" … "5/5", built once (a template string a frame for a label that changes once a ball). */
const OF_RACKS = Array.from({ length: RACKS }, (_, i) => `${i + 1}/${RACKS}`);
const OF_BALLS = Array.from({ length: BALLS_PER_RACK }, (_, i) => `${i + 1}/${BALLS_PER_RACK}`);
/** A number that changes whenever anything the board shows does (phase, round, every card's score, post and form). */
function boardSignature(): number {
  let h = (S.phase === 'done' ? 7 : 3) + (S.round === 'final' ? 11 : 0) + S.field.length * 13;
  for (let i = 0; i < S.field.length; i++) {
    const f = S.field[i];
    h = (h * 31 + (f.shot ? f.score + 1 : 0) * 7 + i + (f.isPlayer ? 97 : 0) + Math.round((f.skill ?? 0) * 100) * 389) % 1_000_000_007;
  }
  return h;
}
let boardSig = NaN;
let boardCache: HudValue = null;
/** The board's cards — the same array (so the memo sees no change) until its signature moves. */
function boardCards(): HudValue {
  const sig = boardSignature();
  if (sig === boardSig) return boardCache;
  boardSig = sig;
  boardCache = standings().map((f, i) => ({
    name: f.name,
    score: f.shot ? f.score : '—',
    line: !f.shot ? 'SHOOTING…'
      : S.round === 'qualifying' && i < FINALISTS ? 'ADVANCES'
      : S.round === 'final' && i === 0 ? 'CHAMPION'
      : `${i + 1}${i === 0 ? 'st' : i === 1 ? 'nd' : i === 2 ? 'rd' : 'th'}`,
    form: formTag(f.skill),   // IMPROVE (2026-10-06) #7: HOT / COLD — why the reveal order is what it is
  }));
  return boardCache;
}
function pushHud(ctx: ModeContext, banner?: string): void {
  const now = performance.now() / 1000;
  if (banner !== undefined) { bannerText = banner; bannerUntil = now + BANNER_HOLD_SEC; }
  else if (now >= bannerUntil) bannerText = null;
  const practice = S.round === 'practice';
  const moneyRack = practice ? NO_MONEY_RACK : S.moneyRack;
  const v: Record<string, HudValue> = {
    score: S.pts,
    rack: OF_RACKS[Math.min(S.rack, RACKS - 1)],
    ball: OF_BALLS[Math.min(S.ballIdx, BALLS_PER_RACK - 1)],
    streak: S.streak,
    clock: practice ? null : Math.max(0, Math.ceil(S.clock)),   // IMPROVE (2026-10-06) #6: the practice rack has no clock
    meter: S.phase === 'shoot' ? r2(shotMeter.t) : null,
    meterGreen: S.phase === 'shoot' ? r3(shotMeter.greenCenter01) : null,
    meterHalf: S.phase === 'shoot' ? r3(shotMeter.greenHalfWidth01) : null,
    money: isMoneyBall(S.ballIdx),
    // A+ mission #4 (Wii readability): the host draws rack pips, points left and the heat from these numbers
    rackIdx: S.rack, ballIdx: S.ballIdx, left: pointsLeft(S.rack, S.ballIdx, RACKS, BALLS_PER_RACK, moneyRack), heat: heatLevel(S.streak),
    moneyRack,          // IMPROVE (2026-10-06) #5: the host paints that rack's pips gold
    relPips: S.pips,    // IMPROVE (2026-10-06) #4: EARLY / GOOD / PERFECT / LATE under every ball shot
    charge: S.charge > 0.02 ? r2(S.charge) : null,
    round: S.round === 'final' ? 'FINAL' : practice ? 'PRACTICE' : 'QUALIFYING',
    // The bezel renders a scorecard from {name,score,line} triples, so the
    // standings board reuses the judged-contest HUD channel rather than
    // inventing a second one. An unposted rival's card reads "—" until their
    // number lands in the staged reveal.
    board: S.phase === 'standings' || S.phase === 'done' ? boardCards() : null,
    // THE NEED — the final round's pressure number, live during the run.
    // The finalists post first; the player shoots last, at a known target,
    // exactly as the top qualifier does in the real event. (finalNeed: max rival + 1)
    need: S.round === 'final' && !S.finalistsPosting && S.phase !== 'standings' && S.phase !== 'done'
      ? finalNeed()
      : null,
    // IMPROVE (2026-10-06) #3: THE CUT — qualifying's pressure number, projected from the field's form (projectedCut)
    cut: S.round === 'qualifying' && S.phase !== 'standings' && S.phase !== 'done' ? S.cut : null,
    banner: bannerText,
  };
  // IMPROVE (2026-10-06) #10: only what changed goes to the host (see hudMemo); a banner pushed now always goes
  let out: Record<string, HudValue> | null = null;
  for (const k in v) {
    const x = v[k];
    if (!(k === 'banner' && banner !== undefined) && hudMemo.has(k) && hudMemo.get(k) === x) continue;
    hudMemo.set(k, x);
    (out ??= {})[k] = x;
  }
  if (out) ctx.setHud(out);
}

/**
 * HOOPS-10PHASE-2 phase 1 (2026-10-03): ONE PRESS = ONE SHOT. A press is an EDGE, not a level — the latch spends on the
 * rising edge and re-arms only when the release edge arrives. A press delivered twice (a touch control's pointerdown AND
 * click both normalising to FelInput, a double-registered listener) used to be able to fire twice: the second delivery
 * landed after advanceBall re-armed S.fired and took a second shot the player never asked for. S.fired stays as the
 * per-ball guard; this is the per-press guard, in front of it.
 */
export class ShotLatch {
  private armed = true;
  /** The rising edge. True = this press may act; false = a re-delivery of a press already spent — never a second shot. */
  press(): boolean {
    if (!this.armed) return false;
    this.armed = false;
    return true;
  }
  /** The falling edge re-arms the next press. */
  release(): void { this.armed = true; }
  get isArmed(): boolean { return this.armed; }
}
const shotLatch = new ShotLatch();

/** Seconds from the press to the ball leaving the hand: the clip enters at `start01` (the rise — its own load is the set
 *  the shooter is holding) and releases at `release01`, paced by `speedRatio`. */
export function releaseDelaySec(release01: number, start01: number, durationSec: number, speedRatio: number): number {
  return Math.max(0, release01 - start01) * durationSec / speedRatio;
}

/**
 * HOOPS-10PHASE-2 phase 2: the decision + scoring + mic/juice feedback, shared by BOTH shot inputs — `fire()`
 * (tap-timing: the tap already graded it) and `releaseHold()` (hold-release: the button-up grades it). Only the
 * ANIMATION start differs between them (tap starts the clip here; hold already started it at the press), so that
 * stays with each caller. `shotErr` must already be set (t − greenCenter01 at the graded instant) before this runs.
 */
function applyShotOutcome(ctx: ModeContext, quality: ShotQuality, power?: number): void {
  meter3d?.end(quality);
  const err = Math.abs(shotErr);
  // A tilt charge nudges the odds but never replaces timing — a phone player and
  // a keyboard player are judged on the same window.
  const powerBonus = typeof power === 'number' ? (1 - Math.abs(power - 0.75)) * 0.05 : 0;
  const perfect = quality === 'perfect';
  // THE RIM DECIDES (Phase 7): the grade sets the make RATE (SHOT_QUALITY_PCT — the SAME table 1v1 / 3v3 shoot
  // by), a power-ring tilt only sweetens a 'good' release; the ring's geometry decides this shot, and its dwell is
  // planned from the same error, so what you see on the iron is what the scoreboard says.
  const q01 = perfect ? 0.95 : Math.max(0.15, 1 - err / Math.PI);
  const bias = { short: shotErr < 0 ? 0.8 : -0.8 };
  const toShooter3 = player!.root.position.subtract(RIM); toShooter3.y = 0;
  const resolved3 = resolveThreePointShot({
          rim: RIM, toShooter: toShooter3, quality, offsetSec: shotMeter.offsetSec, greenHalfSec: shotMeter.greenHalfSec, q01, bias, powerBonus });
  const pct3 = resolved3.pct3;
  const verdict3: RimVerdict = resolved3.verdict;
  const made = verdict3.made;
  console.info(`[3PT-RIM] ring ${made ? 'YES' : 'no'} radial ${verdict3.radial.toFixed(3)} m at pct ${pct3.toFixed(2)}`);

  const worth = isMoneyBall(S.ballIdx) ? 2 : 1;
  if (made) {
    S.pts += worth;
    S.streak += 1;
    S.best = Math.max(S.best, S.streak);
  } else {
    S.streak = 0;
  }
  pendingMade = made;
  {   // RIM PLAY: what this timing earned on the iron — early is short, late is long; a make inside the good window can rattle
    pendingPlay = verdict3.play;
    console.info(`[3PT-RIM] plan ${pendingPlay.kind}${pendingPlay.duration ? ` ${pendingPlay.duration.toFixed(2)} s` : ''}`);
  }
  S.phase = 'flight';
  S.pips = pushPip(S.pips, S.rack, S.ballIdx, quality);   // IMPROVE (2026-10-06) #4: the release's grade under this ball's pip
  trailOn(ball);   // IMPROVE (2026-10-06) #1: the trail rides the hand's ball until the release hands it to the flight
  if (S.streak >= FIRE_STREAK || isMoneyBall(S.ballIdx)) setTrail('hang', isMoneyBall(S.ballIdx) ? '#ffd75e' : '#ffb36b'); else setTrail('off');   // the hot hand's flight leaves a trail

  const money = isMoneyBall(S.ballIdx);
  landing = { perfect, money };   // A+ P0: the landing beat (update → 'made' | 'missed') reads these — carried onto the flight at the release (IMPROVE #1)
  // THE MIC: the call is picked now, with the counts this shot just set, and its clip decoded while the ball flies
  missRun = made ? 0 : missRun + 1;
  micLanding = micShotCall(made, money, quality !== 'perfect' && quality !== 'good');
  mic?.expect(micLanding);
  if (made) {
    ctx.juice.scorePop(RIM.clone(), perfect ? `PERFECT +${worth}` : `+${worth}`,
      perfect ? '#22d3ee' : '#ffd75e');
    ctx.feel.impact(perfect ? 0.5 : 0.3);
    // THE RACK RUN IS THE EVENT. A shooter going 5-for-5 is the moment this mode exists for and the
    // Game-Breaker layer could not see a single make -- 3PT reported nothing into it.
    // (IMPROVE (2026-10-06) #6: never from the practice rack — nothing there counts)
    if (S.round !== 'practice') {
      ctx.momentum.report({ kind: 'big_make', weight: perfect ? 12 : 7 });
      if (money || S.streak >= 4) ctx.momentum.report({ kind: 'chain', weight: money ? 18 : 12 });
    }
    SoundKit.play('score');
    // Phase 7/8 — a money ball IS the crowd moment in this event, and a hot
    // streak is the other one. Landing them identically to a routine make is
    // what made the run read flat. Camera punch + exposure flash + crowd.
    if (money || S.streak >= 4) {
      SoundKit.play('crowdCheer');
      ctx.camDirector.pulse(money ? 0.7 : 0.45, 0.45);       //TUNE(elijah)
      ctx.lights.flashBeat();
    }
  } else {
    SoundKit.play('miss');
    // Bricking the double-value ball deserves the groan.
    if (money) SoundKit.play('crowdGroan');
  }
  S.charge = 0;
  // Phase 9: the release says what the TIMING was (the ball is still in the air); the ring's answer goes on the banner
  // when the ball gets there (the rim-contact sites below) — measured before: "MISS — OFF THE LEFT IRON" at the release and
  // "OFF THE LEFT IRON" again at the iron, two banners for one shot
  pushHud(ctx, quality === 'perfect' ? 'PERFECT' : quality === 'good' ? 'GOOD' : quality === 'early' ? 'EARLY' : 'LATE');
  pendingPerfect = perfect;
}

/**
 * HOLD-RELEASE (HOOPS-10PHASE-2 phase 2): the press starts the gather + jumper and arms the meter — modelled on
 * OneVOneMode's meterStart/beginRise. The clip is paced so ITS OWN release frame lands when the meter reaches its
 * green centre, so holding through the green reads as the top of the jump; releaseHold (the button-up, or the
 * meter running out) is what actually grades and fires — same split as the 1v1 jumper.
 */
function pressHold(ctx: ModeContext): void {
  if (S.phase !== 'shoot' || S.fired || holding || !player || !ball || !flights.length) return;
  holding = true;
  shotMeter.active = true;
  const release01 = releaseFrameOf(player.animator, 'jumpshot', RELEASE_FRAME_01);
  const rise01 = Math.min(riseStartOf(player.animator, 'jumpshot', 0), release01);
  const riseLeftSec = Math.max(0.05, release01 - rise01) * (player.animator.durationOf('jumpshot') ?? 0.9);
  const toGreenSec = Math.max(0.05, shotMeter.greenCenter01 * shotMeter.durationSec);
  const speedRatio = riseLeftSec / toGreenSec;   // the clip's OWN pace, re-timed so its release frame lands on the meter's green
  beats?.beat('jumpshot', { speedRatio, fadeSec: 0.08, holdEnd: true, from01: rise01 });
  console.info(`[3PT-SHOT] hold: set(held) → jumpshot ${rise01.toFixed(2)}→${release01.toFixed(2)}, meter armed at speed ${speedRatio.toFixed(2)}`);
}

/** The button-up (or the meter timing out): grade NOW and fire — the ball leaves the hand immediately, same shape
 *  as OneVOneMode.releaseJumper; the clip is already mid-rise and keeps playing to its own held end. */
function releaseHold(ctx: ModeContext): void {
  if (S.phase !== 'shoot' || S.fired || !holding || !player || !ball || !flights.length) return;
  S.fired = true; holding = false;
  const quality = shotMeter.release();
  shotErr = shotMeter.t - shotMeter.greenCenter01;
  releaseIn = 0;   // the clip is already rising; the ball leaves the hand on this frame's flight step
  console.info(`[3PT-SHOT] release: ${quality} at t=${shotMeter.t.toFixed(2)} (green ${shotMeter.greenCenter01.toFixed(2)} ± ${shotMeter.greenHalfWidth01.toFixed(2)})`);
  applyShotOutcome(ctx, quality);
}

/** HOOPS BODY: the body's jump (or a release on the floor) starts the hold, as the press would. */
function bodyStart(ctx: ModeContext): void {
  if (S.phase !== 'shoot' || S.fired || holding) return;
  pressHold(ctx);
  if (holding) bodyShotAt = performance.now();
}

/** HOOPS BODY: the body's verdict — the meter placed at the body's timing, then the hold's own release grades it. */
function bodyRelease(ctx: ModeContext, v: ShotVerdict): void {
  if (S.phase !== 'shoot' || S.fired) return;
  if (!holding) pressHold(ctx);
  if (!holding) return;
  bodyShotAt = -1;
  shotMeter.t = meterTFor(v.errMs, shotMeter);
  console.info(`[3PT-BODY] ${v.why} release ${v.lateMs === null ? '—' : `${Math.round(v.lateMs)} ms`} vs the apex (${v.hand ?? '?'} hand) → t=${shotMeter.t.toFixed(2)}`);
  releaseHold(ctx);
}

/** HOOPS BODY: the capture clock moved on — a jump held through, a set shot, or a body gone past the wait. */
function bodyTick(ctx: ModeContext): void {
  if (bodyShotAt < 0 || S.phase !== 'shoot' || S.fired) return;
  const r = ctx.body?.()?.read;
  const v = r ? bodyShot.tick(r.t) : null;
  if (v) bodyRelease(ctx, v);
  else if (performance.now() - bodyShotAt >= BODY_SHOT_MAX_MS) { bodyShotAt = -1; shotMeter.t = meterTFor(HELD_ERR_MS, shotMeter); releaseHold(ctx); }
}

/** Release the loaded ball, grading on how close the bar was to the sweet spot. */
function fire(ctx: ModeContext, power?: number): void {
  if (S.phase !== 'shoot' || S.fired || !player || !ball || !flights.length) return;
  S.fired = true;
  stampCourt(ctx.scene, shotMarks(player.root.position, player.root.rotation.y));   // vis-hoops-dunk: the set feet

  const quality = shotMeter.release();
  shotErr = shotMeter.t - shotMeter.greenCenter01;   // the SIGN is the feedback: early is short, late is long

  // 'jumpshot' is a real registered clip; SPORT_CLIP has no shooting alias. BIOMECH-HOOPS-WAVE1: the clip is CUT at its
  // release frame into the authored FOLLOW-THROUGH (update → flight: the ball leaves the hand there) — chained after the
  // clip's END it crossfaded from arms-down into the overhead first key, through a T (8–10 T frames a ball, measured).
  // HOOPS-10PHASE-2 phase 1: the capture's own dip is cut too (from01 = the rise start) — the set the shooter is holding
  // IS the load, and replaying it read as a SECOND arm-raise, two shots from one press. One press now reads as one
  // motion: set (held) → rise → release → follow-through → absorb.
  const release01 = releaseFrameOf(player.animator, 'jumpshot', RELEASE_FRAME_01);
  const rise01 = Math.min(riseStartOf(player.animator, 'jumpshot', 0), release01);
  beats?.beat('jumpshot', { speedRatio: SHOT_CLIP_SPEED, fadeSec: 0.08, holdEnd: true, from01: rise01 });   // S2: the rise fades out of the SET; cut at the release (a late end holds its last frame)
  releaseIn = releaseDelaySec(release01, rise01, player.animator.durationOf('jumpshot') ?? 0.9, SHOT_CLIP_SPEED);
  console.info(`[3PT-SHOT] one press: set(held) → jumpshot ${rise01.toFixed(2)}→${release01.toFixed(2)} (${releaseIn.toFixed(2)} s to the release) → follow-through → absorb`);

  applyShotOutcome(ctx, quality, power);
}

// ── THE MIC ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The number the final is shot at (the HUD's NEED): one more than the best finalist's posted score. */
const finalNeed = (): number => { let m = 0; for (const f of S.field) if (!f.isPlayer && f.score > m) m = f.score; return m + 1; };   // IMPROVE (2026-10-06) #10: a loop (the HUD reads it every frame)

/** What the booth says when this shot reaches the rim. A make is under a second before the next ball, so the plain calls are
 *  tiny; the bigger beats (the money ball, a streak, the number passed in the final) outrank them. */
function micShotCall(made: boolean, money: boolean, brick: boolean): MicEvent {
  if (!made) {
    if (missRun === 3) return { moment: 'three.cold', priority: 2, crowd: { moment: 'crowd.groan', n: 1 } };
    return { moment: 'three.miss', priority: 1,
      crowd: money ? { moment: 'crowd.groan', n: 2 } : brick && Math.random() < 0.3 ? { moment: 'crowd.heckle', n: 1 } : undefined };
  }
  // (only when the player is IN the final's field: a rivals-only playoff's board holds no card for the player, and "it's
  // won" there would be a lie the result then takes back)
  if (S.round === 'final' && !micClinched && S.field.some((f) => f.isPlayer) && S.pts >= finalNeed()) {
    micClinched = true;   // past the number: this one wins it (unless the horn beats the ball to the rim: then it is the buzzer's)
    return { moment: 'three.clinch', priority: 3, crowd: { moment: 'crowd.erupt', n: 3 } };
  }
  // on fire at five, and again at every five after (a call on every ball of a hot run would be a chant, not a call)
  // `rack:clean` when the five are this whole rack (this is its last ball): the lines that say "clean rack" / "whole rack" need
  // it once they are tagged in the scripts; a streak across two racks, after misses, is not one
  if (S.streak >= 5 && S.streak % 5 === 0) return { moment: 'three.fire', priority: 2, side: 0.4, crowd: { moment: 'crowd.erupt', n: 2 },
    tags: S.ballIdx === BALLS_PER_RACK - 1 ? ['rack:clean'] : undefined };
  if (money) return { moment: 'three.make.money', priority: 2, crowd: { moment: 'crowd.cheer', n: 2 } };
  if (S.streak === 3 || S.streak === 4) return { moment: 'three.streak', priority: 2, crowd: { moment: 'crowd.cheer', n: 1 } };
  return { moment: 'three.make', priority: 1, crowd: Math.random() < 0.35 ? { moment: 'crowd.cheer', n: 1 } : undefined };
}
/** The ball reached the iron: the call picked at the release, now (IMPROVE (2026-10-06) #1: the flight's own — the next shot
 *  may already have picked its call). */
function micLand(f: Flight): void {
  if (!f.call) return;
  mic?.say(f.call);
  f.call = null;
}
/** Every frame: the mic's clock, the welcome on the first live frame, and the stands' chatter only while the board is up
 *  (the run itself has no dead time: a ball every second and a half). */
function micTick(ctx: ModeContext): void {
  if (!mic) return;
  mic.update();
  const live = ctx.phase() === 'playing';
  if (!micOpened && live) {
    // There is no 3-2-1 here: the first press starts the clock, so the welcome plays over the first rack (the shot calls under
    // it give way; the stands still answer them).
    micOpened = true;
    mic.say({ moment: 'intro.court', priority: 2, crowd: { moment: 'crowd.hype', n: 2 } });
    mic.then({ moment: 'three.intro', priority: 2 });
  }
  const quiet = live && S.phase === 'standings';
  if (quiet !== micQuiet) {
    micQuiet = quiet;
    mic.setFiller(quiet ? ['filler.crowd', 'filler.banter'] : null);
    mic.setCrowdIdle(quiet ? 'crowd.idle' : null);
  }
}

/** The make's landing beat: a soft shake, a short flash on a PERFECT or the money ball, and the hoop answers. Latched once per ball.
 *  No hit-stop here — feel.impact at the release already carries its 45–55 ms freeze and its own thud, so nothing is stacked. */
function contactMake(ctx: ModeContext, f: Flight): void {
  if (f.contact) return;
  f.contact = true;
  const big = (f.perfect || f.money) && !f.quiet;
  ctx.juice.shake(big ? 0.10 : 0.06, 100);
  // hoops detail pass (2026-09-18): the shooter ANSWERS a perfect / money make with arms up (the sideline bodies did; he never did)
  // IMPROVE (2026-10-06) #1: only while his hands are empty — with the next ball already up, the celebrate would cut the set
  if (big && player && S.phase === 'flight' && !pick) beats?.beat(SPORT_CLIP.scoreCelebrate, { fadeSec: 0.12 });   // settles into the loop (WATCH_IDLE, set with the set)
  if (big) ctx.juice.flash(f.money ? '#ffd75e' : '#fff6dd', 90);
  hoopJuice?.punch(true);   // RIM PLAY: escalates over a rattle's graze
  rimFx?.make(tierFromShot({ perfect: f.perfect, money: f.money })); rimFx?.streak(S.streak, FIRE_STREAK);   // vis-hoops-dunk: the iron lights up, and burns on a streak (visual only; reads the streak, never writes it)
  // vis-hoops-dunk: THE REPLAY — a money ball dropped on a hot streak, once in a while, in the first stretch of a run: never the run's last ball or the
  // buzzer's (f.endsRun / f.quiet), never the practice rack, never inside the board lane's tail guard (its playback time + 14 s of a clock that is
  // held while it plays). Skippable by any press; ReplayDirector puts every body, the ball and the camera back where they were.
  if (f.money && !f.endsRun && !f.quiet && S.round !== 'practice') {
    const plan = replayGate.consider(GAME_LEN - S.clock, { kind: 'money', weight: S.streak, floor: FIRE_STREAK, sec: 2.2 }, S.clock);
    if (plan) void ctx.highlight?.({ lastSeconds: plan.lastSeconds, angles: ['tight', 'high'], objective: RIM });   // (a long lens, then from above: the default side and low cuts look back at the venue's signs from behind)
  }
  // THE NET ANSWERS (suite pass, 2026-09-16): 1v1, 3v3 and the dunk contest burst the net on a make; the shootout —
  // the mode that is nothing but makes — did not. Sparks on the money ball and the perfect release.
  if (rimNetSfxOn() && phase6AudioAllowed('threepoint')) {
    const g = SoundKit.phase6Graph();
    if (g && (!f.arc.play || f.arc.play.kind === 'swish')) {
      playRimNetOutcome(g.ctx, g.sfx, 'swish', { strength01: f.perfect ? 0.95 : 0.78, dedupKey: '3pt:swish' });
    }
  }
  SoundKit.setPhase6CrowdContext({ runStreak: S.streak, closeFinish: S.round !== 'practice' && S.clock <= 10 });
  if (big || S.streak >= 3) SoundKit.triggerPhase6BigPlay(f.money ? 0.95 : 0.7);
  EffectsKit.burst(ctx.scene, RIM, 'net');
  if (big) { if (!phoneFx) EffectsKit.burst(ctx.scene, RIM, 'sparks'); if (trail?.emitter === f.mesh) setTrail('flash', '#ffffff'); }   // FX-PHONE: no sparks on a capped phone
  console.info(`[3PT-JUICE] make${f.perfect ? ' perfect' : ''}${f.money ? ' money' : ''}`);
}
/** The miss's landing beat: a light metallic clank with a small feel hit — never the make's answer, never HoopJuice. */
function missClank(ctx: ModeContext, f: Flight): void {
    hoopJuice?.graze();   // hoops detail pass: the miss rattles the iron and the net (no flash)
  if (f.contact) return;
  f.contact = true;
  ctx.feel.impact(0.4);
  SoundKit.play('impact', { pitch: 1.35, volume: 0.45 });
  rimFx?.streak(S.streak, FIRE_STREAK);   // vis-hoops-dunk: a miss ends the burn when the ball gets to the iron
  console.info('[3PT-JUICE] miss clank');
}

function advanceBall(ctx: ModeContext): void {
  // IMPROVE (2026-10-06) #1: the trail and the last ball's call belong to its flight now (finishFlight ends them) — this runs
  // NEXT_UP_SEC after the release, with that ball still in the air
  nextUpIn = -1;
  S.ballIdx += 1;
  S.fired = false;
  shotWin = 'none';
  const rackBall = S.ballIdx < BALLS_PER_RACK ? rackBalls[S.rack]?.[S.ballIdx] : null;
  if (player && ball && rackBall) {   // the pick: the RACK BALL travels to the hand; the live ball waits, hidden, where it landed
    if (ball.parent) releaseBall(ball);
    ball.setEnabled(false);
    thawTree(rackBall);   // IMPROVE (2026-10-06) #12: frozen on the rack; it moves now
    rackBall.setEnabled(true); rackBall.setParent(null);
    pick = { from: rackBall.getAbsolutePosition().clone(), t: 0, mesh: rackBall, r: S.rack, b: S.ballIdx, hand: null };
  } else if (player && ball) {
    // BIOMECH-HOOPS-WAVE1 G6: the next ball is in the hand (a rack change: the jog carries it) — HOOPS MOTION phase 3: the right
    // hand as drawn. IMPROVE (2026-10-06) #1: shown again (the release hid it where it left the hand, a hand's length away: a
    // gather from there would read as a second catch of the ball in the air) — put in the palm, as the old far-off reset was
    ball.setEnabled(true); attachBallToHand(ball, player.skeleton, hoopsHand(player));
  }
  if (S.ballIdx >= BALLS_PER_RACK) {
    S.ballIdx = 0;
    if (S.round === 'practice') { endPractice(ctx); return; }   // IMPROVE (2026-10-06) #6: one rack, then the contest
    S.rack += 1;
    if (S.rack >= RACKS) { endRun(ctx); return; }
    S.from.copyFrom(player?.root.position ?? RACK_POS[0]);
    S.moveT = 0;
    S.phase = 'move';
    return;
  }
  beginShootPhase();   // HOOPS-10PHASE-2 phase 2: the shared ShotMeter, graded at this rack's distance
  S.phase = 'shoot';
  dressBall();
  // THE MIC: the gold ball is up (an ordinary call: it waits behind the last shot's call rather than cutting it); the last
  // rack's is the run's last ball, and the stands get up for it
  // Priority 0: said now or not at all. At 1 it queued behind the last shot's call and started after the gold ball had left the
  // hand (mic probe, run 1: +0.82 s and +0.50 s), and the money ball's own call then queued behind it and landed late.
  // (IMPROVE (2026-10-06) #5: in a money rack it is said once, on its first ball — not five times)
  if (isMoneyBall(S.ballIdx) && (S.ballIdx === 0 || !isMoneyBall(S.ballIdx - 1))) mic?.say({ moment: 'three.money', priority: 0, crowd: S.rack === RACKS - 1 ? { moment: 'crowd.hype', n: 2 } : undefined });
}

/** IMPROVE (2026-10-06) #6: the practice rack is shot — the contest starts: qualifying, the clock, the field. Nothing from the
 *  practice rack is kept (points, streak, best, pips). */
function endPractice(ctx: ModeContext): void {
  S.round = 'qualifying';
  resetRun();
  restyleRacks();   // the money rack's gold (the practice rack shoots the 2009 rack)
  S.best = 0; missRun = 0; micLanding = null;
  pushHud(ctx, 'QUALIFYING — THE CLOCK STARTS');
  mic?.say({ moment: 'three.go', priority: 3, crowd: { moment: 'crowd.hype', n: 2 } });
  console.info('[3PT] practice rack done — qualifying');
}

/** IMPROVE (2026-10-06) #1: is this ball the last one the run shoots (its landing brings up what follows, not a timer)? */
const lastBallOfRun = (): boolean => S.ballIdx === BALLS_PER_RACK - 1 && (S.round === 'practice' || S.rack === RACKS - 1);

/** IMPROVE (2026-10-06) #1: the pick lands in the hand (on its own clock, or at once when a shot leaves before it got there). */
function finishPick(): void {
  if (!pick || !player || !ball) return;
  pickTarget();
  const p = pick; pick = null;
  const handName = hoopsHand(player);
  p.mesh.setEnabled(false);
  p.mesh.position.copyFrom(rackHome[p.r]?.[p.b] ?? p.mesh.position); freezeTree(p.mesh);   // IMPROVE #12: back on its rack, still
  ball.setEnabled(true); ball.position.copyFrom(tmpTo); attachBallToHand(ball, player.skeleton, handName);
  if (S.phase === 'shoot' && !S.fired) setFeet();   // S2: the catch is the set
}

/** IMPROVE (2026-10-06) #1: the ball leaves the hand — a flight ball takes its place in the air and the hand's ball is hidden. */
function launchFlight(): void {
  if (!ball || !flights.length) return;
  finishPick();
  ball.computeWorldMatrix(true);
  const from = ball.getAbsolutePosition().clone();
  releaseBall(ball);    // the carry and the motion layers see the release (their wrist snap and arm skip read it)
  ball.setEnabled(false);
  // a free ball, else the oldest in the air ends early (FLIGHT_POOL: two in the air is all a run reaches)
  let f = flights.find((x) => x.state === 'idle');
  if (!f) { f = flights.reduce((a, b) => (a.seq < b.seq ? a : b)); finishFlight(null, f); }
  f.seq = ++flightSeq;
  f.state = 'air'; f.out = 0; f.contact = false; f.quiet = false;
  f.made = pendingMade; f.perfect = pendingPerfect; f.money = landing.money; f.err = shotErr;
  f.call = micLanding; micLanding = null;
  f.endsRun = lastBallOfRun(); f.hot = S.streak >= FIRE_STREAK;
  const glowHot = phoneFx && f.hot && !f.money;   // FX-PHONE: a capped phone's hot hand flies glowing, where its trail was
  for (const p of f.skin) p.mesh.material = f.money ? p.money : glowHot ? hotMatFor(p.base) : p.base;
  f.mesh.position.copyFrom(from); f.mesh.rotationQuaternion = null; f.mesh.setEnabled(true); halos?.set(f.mesh, f.money);   // (the glow rides the flight of a money ball)
  hotHalos?.set(f.mesh, f.hot && !f.money);   // FX-PHONE: a capped phone's hot hand flies in a flame-orange glow where its trail was
  f.arc.start(from, RIM, f.made, 'jumper', 0, null, pendingPlay); pendingPlay = null;
  if (plantWeightOn() && phase6AudioAllowed('threepoint')) {
    const g = SoundKit.phase6Graph();
    if (g) p6PlantSynth.play(g.ctx, g.sfx, { surface: resolveCourtSurface(p6Location), grade: f.perfect ? 'perfect' : 'good', speed01: f.perfect ? 0.85 : 0.65, kind: 'takeoff', actorId: '3pt-me' });
  }
  trailOn(f.mesh);
  nextUpIn = f.endsRun ? -1 : NEXT_UP_SEC;
}

/** IMPROVE (2026-10-06) #1: a flight is over (it bounced out its time, a newer one needed its ball, or the run reset). */
function finishFlight(ctx: ModeContext | null, f: Flight): void {
  if (f.state === 'idle') return;
  const ends = f.endsRun && !f.quiet;
  f.state = 'idle'; f.call = null; f.arc.active = false; f.sim.active = false;
  f.mesh.setEnabled(false);
  hotHalos?.set(f.mesh, false);   // FX-PHONE
  if (trail?.emitter === f.mesh) setTrail('off');
  if (ends && ctx) advanceBall(ctx);   // the run's last ball has landed: the board (or, after practice, qualifying)
}
function endFlights(): void { for (const f of flights) finishFlight(null, f); }

/** IMPROVE (2026-10-06) #1: every ball in the air, every frame, whatever the phase (a ball in the air at the horn still lands). */
function stepFlights(ctx: ModeContext, dt: number): void {
  for (const f of flights) {
    if (f.state === 'out') {
      // the ball is live off the iron (or out of the net): let it bounce where the timing sent it
      f.sim.step(dt);
      f.out -= dt;
      if (f.out < 0) finishFlight(ctx, f);
      continue;
    }
    if (f.state !== 'air') continue;
    const r = f.arc.step(dt, f.mesh.position, f.mesh);
    let bounceIdx = 0;
    for (const t of f.arc.takeTouches()) {   // RIM PLAY: the iron answers every touch of the dwell
      if (rimNetSfxOn() && phase6AudioAllowed('threepoint')) {
        const g = SoundKit.phase6Graph();
        if (g) {
          const out = mapRimPlayToAudio(f.arc.play?.kind ?? (t.on === 'glass' ? 'glass_out' : 'front_iron'), t.on);
          if (out) playRimNetOutcome(g.ctx, g.sfx, out, { strength01: t.strength01, bounceIndex: bounceIdx++, dedupKey: `3pt:${t.on}` });
        }
        if (t.on !== 'glass') hoopJuice?.graze();
        continue;
      }
      if (t.on === 'glass') { const gk = glassKissSound(); SoundKit.play(gk.name, gk.opts); console.info(`[3PT-RIM] glass kiss`); }   // hoops-items: its own sound (hoops.glassSoundOn)
      else { SoundKit.play('rattle', { volume: 0.18 + t.strength01 * 0.22 }); hoopJuice?.graze(); }
    }
    if (r === 'made') {
      if (!f.quiet) pushHud(ctx, `${f.perfect ? 'SPLASH' : 'GOOD'}${rimPlaySuffix(f.arc.play)}${f.hot ? ' · ON FIRE' : ''}`);
      contactMake(ctx, f); micLand(f);   // A+ P0: the hoop answers the make
      const v = netExitVelocity('jumper'); f.sim.launch(f.mesh.position.clone(), new Vector3(v.x, v.y, v.z));   // NET EXIT: the ball drops through with pace and bounces
      f.state = 'out'; f.out = NET_EXIT_SEC;
      console.info(`[3PT-NET] jumper exit ${netExitMph('jumper')} mph`);
    } else if (r === 'missed') {
      missClank(ctx, f);                          // A+ P0: the miss has weight — a clank off the iron, never HoopJuice
      micLand(f);                                 // THE MIC: the call lands with the ball, not at the release
      // A shootout is nothing but shooting feedback, and the ball used to vanish to the next rack the
      // instant a shot missed — so EARLY and LATE looked identical and the shooter learned nothing
      // from the one thing the mode is about. Now the iron answers the timing: early is short off the
      // front and comes back at me, late is long off the back and runs away.
      const toShooter = (player?.root.position ?? RACK_POS[0]).subtract(RIM); toShooter.y = 0;
      const q01 = Math.max(0.15, 1 - Math.abs(f.err) / Math.PI);
      const hit = f.arc.play   // RIM PLAY: the dwell already showed the miss; the ball leaves from where it left it
        ? { kind: f.arc.play.hit, contact: f.mesh.position.clone(), outVel: f.arc.play.exitVel.clone(), label: f.arc.play.label }
        : resolveRim(RIM, toShooter, forcedMissProfile(q01, { short: f.err < 0 ? 0.8 : -0.8 }), 0.05);
      f.sim.launch(hit.contact, hit.outVel);
      f.state = 'out'; f.out = RIM_OUT_SEC;
      if (!f.quiet) pushHud(ctx, `MISS — ${hit.label}`);
      console.info(`[3PT-RIM] ${hit.kind} — ${hit.label} (err ${f.err.toFixed(2)})`);
    }
  }
}

/** IMPROVE (2026-10-06) #2: a press on the board — every number still to come lands now, and the hold ends. */
function skipStandings(ctx: ModeContext): void {
  while (S.revealQueue.length) revealNext(ctx, S.revealQueue.length === 1);
  S.standingsT = STANDINGS_SEC;
  if (beats && !S.heroReacted) { S.heroReacted = true; beats.beat(S.pts >= 16 ? SPORT_CLIP.scoreCelebrate : 'bball_contact_react', { fadeSec: 0.15 }); beats.loop(WATCH_IDLE); }
  console.info('[3PT] standings skipped');
}

/** IMPROVE (2026-10-06) #2: a shoot button on the board — the press edge (through the shot latch) skips it once it is armed. */
function boardPress(ctx: ModeContext, e: FelInput): void {
  if (e.t !== 'button' || !(e.btn === 'A' || e.btn === 'B' || e.btn === 'X')) return;
  if (!e.pressed) { shotLatch.release(); return; }
  if (!shotLatch.press()) return;
  if (canSkipStandings(S.boardAge)) skipStandings(ctx);
}

/** One staged card: the next rival's number lands (and its body on the sideline answers it). `tick`: the reveal's sound. */
function revealNext(ctx: ModeContext, tick = true): void {
  const idx = S.revealQueue.shift();
  if (idx === undefined) return;
  const f = S.field[idx];
  f.score = simulateRival(S.skills[idx - 1] ?? 0.5, S.round === 'final' ? 'final' : 'qualifying', S.moneyRack !== NO_MONEY_RACK);
  f.shot = true;
  if (tick) SoundKit.play('uiTick', { pitch: 0.8 + f.score * 0.02, volume: 0.4 });
  // A+ mission #4: the body on the sideline ANSWERS its number — a big round celebrates, a poor one flinches.
  // (Lock D4 rules out visible rival shooting; a reaction to the posted score is not a shot.)
  const body = rivalBodies[RIVAL_NAMES.indexOf(f.name)];
  const owner = rivalBeats[RIVAL_NAMES.indexOf(f.name)];
  // HOOPS MOTION phase 3d: through the body's owner — the beat first, then the loop it settles into (busy: not played over it)
  if (body && owner) { owner.beat(f.score >= 16 ? SPORT_CLIP.scoreCelebrate : 'bball_contact_react', { fadeSec: 0.15 }); owner.loop(WATCH_IDLE); }
  pushHud(ctx);
  if (!S.revealQueue.length) { micPlaced(); if (S.finalistsPosting) mic?.expect({ moment: 'three.go' }); }   // THE MIC: the last number is up
}

/** The player's run for this round is over — post the score, run the field. */
function endRun(ctx: ModeContext): void {
  if (S.phase === 'done' || S.phase === 'standings') return;

  const me = S.field.find((f) => f.isPlayer);
  if (me) { me.score = S.pts; me.shot = true; }
  micRunOver();
  // IMPROVE (2026-10-06) #1: a ball still in the air at the horn lands on its own (its points went up at the press), quietly:
  // no banner over the board's, no call after the buzzer; and no next ball comes off the rack
  for (const f of flights) if (f.state !== 'idle') { f.quiet = true; f.call = null; }
  nextUpIn = -1; holding = false;

  // The field's numbers land ONE AT A TIME, weakest first — a results board
  // that appears fully formed has no drama, and the dunk contest's staged
  // reveal already proved the idiom. In the final, the rivals posted before
  // the player's run (see afterStandings), so the queue is empty there.
  S.revealQueue = S.field
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => !f.isPlayer && !f.shot)
    .sort((a, b) => (S.skills[a.i - 1] ?? 0.5) - (S.skills[b.i - 1] ?? 0.5))
    .map(({ i }) => i);
  S.revealT = 0;

  S.phase = 'standings';
  S.standingsT = 0; S.boardAge = 0;
  pushHud(ctx, S.round === 'qualifying' ? 'QUALIFYING RESULTS' : 'FINAL RESULTS');
}

/** THE MIC — the run is over (the horn, or the 25th ball). A made ball still in the air at the horn counts (the points went
 *  up at the press) and never reaches its landing beat: that is the buzzer call, over everything. Then the board, after the
 *  booth's last call: in qualifying the field's numbers are about to come in; in the final the finalists posted first, so the
 *  result is known now and the 4 s hold is its window (ctx.end comes after it, with nothing left to say). A tie at the top
 *  goes to a playoff and is not called here. */
function micRunOver(): void {
  // (IMPROVE (2026-10-06) #1: the made ball in the air may be a flight already — its call is its own now)
  const buzzer = (!!micLanding && pendingMade) || flights.some((f) => f.state === 'air' && !!f.call && f.made);
  micLanding = null;
  if (!mic) return;
  if (buzzer) mic.say({ moment: 'three.buzzer', priority: 3, crowd: { moment: 'crowd.erupt', n: 3 } });
  if (S.round === 'qualifying') { mic.then({ moment: 'three.results', priority: 2 }); return; }
  const board = standings();   // the same read afterStandings makes at the end of the hold
  // a playoff the player is in waits for it; two rivals tied above the player settle it with no run for the player, so
  // the player's result is known now
  const top = board.filter((f) => f.score === board[0].score);
  if (top.length > 1 && top.some((f) => f.isPlayer) && S.playoff < 3) return;
  if (board[0]?.isPlayer) mic.then({ moment: 'three.champion', priority: 3, side: 0.5, crowd: { moment: 'crowd.erupt', n: 3 } });
  else mic.then({ moment: 'outro.loss', priority: 3, side: 0.5, crowd: { moment: 'crowd.groan', n: 1 } });
}
/** THE MIC — the last qualifying number is up: the player's place is settled (the decision waits out the 4 s hold). */
function micPlaced(): void {
  if (!mic || S.round !== 'qualifying' || S.finalistsPosting) return;
  const through = standings().findIndex((f) => f.isPlayer) < FINALISTS;
  mic.then(through
    ? { moment: 'three.advance', priority: 3, crowd: { moment: 'crowd.cheer', n: 2 } }
    : { moment: 'three.out', priority: 3, crowd: { moment: 'crowd.groan', n: 1 } });
}

/** Called once the standings board has been shown long enough to read. */
function afterStandings(ctx: ModeContext): void {
  const board = standings();
  const me = board.findIndex((f) => f.isPlayer);
  const myScore = board[me]?.score ?? 0;

  if (S.round === 'final') {
    // THE PLAYOFF (lock D-tiebreak, 2026-09-03): a tie at the top is shot
    // again by the tied shooters, as the real event does — it no longer goes
    // to the earlier poster.
    const step = settleFinal(board, S.playoff, S.finalCard);
    if (step.kind === 'playoff') {
      const { tied } = step;
      S.playoff += 1;
      S.finalCard = step.card;
      S.field = tied.map((f) => ({ ...f, score: 0, shot: false }));
      S.skills = S.field.map(() => 0.35 + Math.random() * 0.6);
      tagSkills();   // IMPROVE (2026-10-06) #7
      // only a playoff the player is IN hands them a run: two rivals tied above the player post and the board settles
      // after the hold (a run here posted nowhere and the contest ended on a missing row: 0 points, place 0)
      S.finalistsPosting = step.playerIn;
      S.revealQueue = S.field.map((f, i) => ({ f, i })).filter(({ f }) => !f.isPlayer).map(({ i }) => i);
      S.revealT = 0;
      S.phase = 'standings';
      S.standingsT = 0; S.boardAge = 0;
      pushHud(ctx, `PLAYOFF ${S.playoff} — TIED AT ${board[0].score}`);
      // THE MIC: no playoff line exists; the final's call fits it (the tied shooters post, the player shoots last at the number)
      // — only when the player is one of the tied (a rivals-only tie is theirs to settle: "the player shoots last" would be false)
      if (tied.some((f) => f.isPlayer)) mic?.then({ moment: 'three.final', priority: 2 });
      return;
    }
    S.phase = 'done';
    ctx.end(step.won ? 'win' : 'complete', step.score, {
      points: step.score, bestStreak: S.best, place: step.place, round: 2, rivalScore: topRivalScore(board),
    });
    return;
  }

  // Qualifying: top three advance, exactly as the 2009 event ran.
  if (me >= FINALISTS) {
    S.eliminated = true;
    S.phase = 'done';
    ctx.end('complete', myScore, {
      points: myScore, bestStreak: S.best, place: me + 1, round: 1, rivalScore: topRivalScore(board),
    });
    return;
  }

  // Advance: the field shrinks to the finalists — and the finalists post
  // FIRST, staged, so the player runs the final at a known number. The real
  // event shoots the final in reverse qualifying order; with one human in
  // the field the dramatic choice is the same one the broadcast makes: the
  // player shoots last. Recorded in the lock (this is board order only —
  // D4's ruling against visible rival shooting stands).
  S.round = 'final';
  S.field = board.slice(0, FINALISTS).map((f) => ({ ...f, score: 0, shot: false }));
  S.skills = S.field.map(() => 0.35 + Math.random() * 0.6);
  tagSkills();   // IMPROVE (2026-10-06) #7
  S.finalistsPosting = true;
  S.revealQueue = S.field
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => !f.isPlayer)
    .sort((a, b) => (S.skills[a.i - 1] ?? 0.5) - (S.skills[b.i - 1] ?? 0.5))
    .map(({ i }) => i);
  S.revealT = 0;
  S.phase = 'standings';
  S.standingsT = 0; S.boardAge = 0;
  pushHud(ctx, 'THE FIELD POSTS…');
  mic?.then({ moment: 'three.final', priority: 2 });   // THE MIC: the final round starts (its ~5.5 s setup is the window)
}

/**
 * Pure round resolution — the 2K9 contest rule, isolated from scene state so it
 * can be proved without a renderer. Qualifying advances the top FINALISTS; the
 * final is won outright by the leader.
 */
export function resolveRound(field: Shooter[], round: Round): {
  board: Shooter[];
  place: number;
  advances: boolean;
  champion: boolean;
} {
  const board = [...field].sort((a, b) => b.score - a.score);
  const place = board.findIndex((f) => f.isPlayer) + 1;
  return {
    board,
    place,
    advances: round === 'qualifying' && place >= 1 && place <= FINALISTS,
    champion: round === 'final' && place === 1,
  };
}

/** The player's posted card in the final: their points and their place on its board. */
export interface FinalCard { score: number; place: number }
export type FinalStep =
  | { kind: 'playoff'; tied: Shooter[]; playerIn: boolean; card: FinalCard | null }
  | { kind: 'end'; won: boolean; score: number; place: number };

/**
 * The final's board after its hold — pure, like resolveRound. A tie at the top is shot again by the tied shooters (up to
 * three playoffs); only a playoff the player is IN hands them a run. Two rivals tied above the player settle it between
 * themselves, and that playoff's board holds just the two of them, so the contest ends on the card the player posted
 * (`kept`, carried as `card`), never on the missing row.
 */
export function settleFinal(board: Shooter[], playoffsRun: number, kept: FinalCard | null): FinalStep {
  const me = board.findIndex((f) => f.isPlayer);
  const card = me >= 0 ? { score: board[me].score, place: me + 1 } : kept;
  const tied = board.filter((f) => f.score === board[0].score);
  if (tied.length > 1 && playoffsRun < 3) return { kind: 'playoff', tied, playerIn: tied.some((f) => f.isPlayer), card };
  return { kind: 'end', won: me === 0, score: card?.score ?? 0, place: card?.place ?? 0 };
}

export const ThreePointMode: ModeDefinition = {
  modeId: 'threepoint',
  mood: 'goldenHour',
  camPreset: 'hoops',
  replay: true,       // vis-hoops-dunk: the money ball on a hot streak, replayed (ctx.highlight in contactMake, through the board lane's ReplayGate)
  replaySkipAny: replaySkipOn,   // hoops-flow (owner 2026-11-12): any press — a trigger, a tap — skips the money-ball replay too
  intro: THREE_POINT_INTRO,   // the broadcast crane over the venue before the first rack (skippable; none under reduced motion)
  replayDof: false,   // …without the depth of field (the board lane measured it flattening a frame on desktop; the replay is otherwise the same)
  replayCast: () => ({ bodies: player ? [player.root] : [], loose: [ball, ...flights.map((f) => f.mesh)].filter((m): m is Mesh => !!m) }),   // the shooter, and every ball
  // HOOPS BODY (2026-10-07): the body drives the shot (claims: the jump and the release; the card's lines). The floor presses
  // nothing here (the row binds nothing), so a dip or a stray jump never fires a ball on its own.
  body: THREE_BODY,
  onBody(ctx: ModeContext, ev: BodyEvent, _view: BodyView): boolean {
    if (ctx.camDirector.inIntro) return false;   // no shot is taken under the broadcast intro
    if (S.phase !== 'shoot' || S.fired) return false;
    const act = bodyShot.see(ev);
    if (act.start) bodyStart(ctx);
    if (act.verdict) bodyRelease(ctx, act.verdict);
    return act.took;
  },

  async load(ctx: ModeContext): Promise<void> {
    loadCount += 1;
    resetState();
    hudMemo.clear(); boardSig = NaN; boardCache = null;   // IMPROVE (2026-10-06) #10: a new host knows nothing yet — the first push sends every key
    nextUpIn = -1; flightSeq = 0;
    shotLatch.release();   // HOOPS-10PHASE-2 phase 1: a fresh contest starts armed
    // THE MIC: made before the first await, so a newer load always owns the one mic (an older load resuming later never
    // replaces it; a stale teardown skips it with the rest)
    mic?.dispose(); mic = new ModeMic(ctx, { groups: ['three', 'names'], court: ctx.location });
    micOpened = false; micQuiet = false; micLanding = null; missRun = 0; micClinched = false;

    // TV MODE. Read once at load (see shotFactor): a player who flips the setting mid-rack must not be
    // judged by two different windows inside one rack. The banner says WHY the timing moved, so a widened
    // window can never be mistaken for the game quietly going easy.
    const display = readDisplaySetting(typeof navigator === 'undefined' ? undefined : {
      userAgent: navigator.userAgent,
      touchPoints: navigator.maxTouchPoints,
      width: typeof window === 'undefined' ? 0 : window.innerWidth,
      height: typeof window === 'undefined' ? 0 : window.innerHeight,
    });
    shotFactor = display.factor;
    if (display.mode === 'mirrored') console.info(`[3PT] ${displayBanner(display)}`);
    // HOOPS-10PHASE-2 phase 2: read once at load, same reasoning as shotFactor above — one setting per run.
    shotInputMode = readShotInputMode();
    holding = false;

    // trim-threepoint: the Venice palms are drawn into the phone shadow map as movers (see TP_PALM_CASTER), marked as they are made —
    // before the cache's first bake, which is when it sorts the casters
    palmWatch?.remove(); palmWatch = null;
    if (threePointTrimOn()) palmWatch = ctx.scene.onNewMeshAddedObservable.add((m) => { if (TP_PALM_CASTER.test(m.name.replace(/^instance of /, ''))) markShadowMover(m); });   // (a copy is named once made)

    // ship pass 4: the venue spec (with its baked map) first; the kit venue only if no spec

    p6Location = ctx.location;
    modeVenue = mountVenue(ctx, 'basketball_h2h', { keepGameplayCamera: true, location: ctx.location });

    if (!modeVenue) VenueKit.buildCourt(ctx.scene, 'venice');
    applyOceanCourt(ctx.scene, 'venice');
    const lm = loadMarks(); lm.mark('venue');   // lane/improve-hoops phase 3: the load's stages (logging only)

    player = await CharacterPipeline.spawnPlayer(ctx.scene, DEFAULT_HERO_URL, {
      position: RACK_POS[0].clone(),
      startClip: 'idle_stand',
      modeId: 'threepoint',
    });
    neverBindPose(player.animator, 'idle_stand');
    installSafePlay(player.animator, 'threepoint');
    beats = new BeatOwner(player.animator);   // HOOPS MOTION phase 3d: the shooter's one owner (after the play wrappers: it plays through them)
    // HOOPS MOTION phase 3: the shooter right-handed on screen — the hoops family and the dunk family (dunk_mc_celebrate_big is every make's
    // answer, and it played unmirrored: the next ball came off the rack into a hand crossing the body, 0.23 m left, measured)
    console.info(`[HOOPS-HAND] 3PT right-handed: ${rightHandHoops(player.animator, player.skeleton)} hoops / ${rightHandDunks(player.animator, player.skeleton)} dunk clips mirrored`);
    lm.mark('body.hero');
    ring?.dispose(); ring = mountPlayerRing(ctx.scene, player.root, { color: '#22d3ee', icon: readPlayerIcon() });   // PLAYER RING
    ctx.groundLock.track(player.root, player.skeleton);
    ctx.heroRef.current = player.root;
    // the field waits along the left sideline, facing the rim, one body per rival card
    // THE FIELD WAITS ON THE SIDELINE — sequentially, on TWO roster bodies (suite pass, 2026-09-16). Five rival cards
    // used to spawn five DISTINCT roster bodies at once, the moment the mode reported loaded: five GLBs' worth of
    // skin maps landing on the GPU in the same second the venue kit did, and on the dev server the device reset —
    // "WebGL context lost … Graphics were reset by the device", every load, the shootout a black canvas until the
    // harness reloaded it. The cards keep their five names; the bodies behind them alternate two seeds (two shared
    // containers) and arrive one at a time, after the court is up.
    // IMPROVE (2026-10-06) #19: the two looks are spawned one after the other (the two GLBs' first load — the reason for the
    // sequence); the other three are instantiated from those two now-cached containers together (CharacterLibrary keeps one
    // AssetContainer per body a scene), so the field is up in two spawns' time instead of five.
    void (async () => {
      const bodies: (SpawnedCharacter | null)[] = []; const owners: (BeatOwner | null)[] = [];
      const one = async (i: number): Promise<SpawnedCharacter | null> => {
        if (!player || ctx.scene.isDisposed) return null;
        const z = 4 - i * 1.9;
        const b = await CharacterPipeline.spawnNpc(ctx.scene, DEFAULT_HERO_URL, {
          position: new Vector3(-9.2, 0, z), yawRad: Math.atan2(RIM.x - -9.2, RIM.z - z), tint: RIVAL_SEEDS[i % 2], startClip: 'idle_stand', identity: false, modeId: 'threepoint',
        });
        neverBindPose(b.animator, 'idle_stand');
        rightHandHoops(b.animator, b.skeleton); rightHandDunks(b.animator, b.skeleton);   // HOOPS MOTION phase 3: every body right-handed on screen
        return b;
      };
      const spawned: (SpawnedCharacter | null)[] = [];
      try {
        for (let i = 0; i < Math.min(2, RIVAL_NAMES.length); i++) spawned.push(await one(i));
        // every one of the rest is waited for (allSettled), so none lands after the teardown check below and leaks
        const rest = await Promise.allSettled(RIVAL_NAMES.slice(2).map((_, j) => one(j + 2)));
        for (const r of rest) {
          if (r.status === 'fulfilled') spawned.push(r.value);
          else { spawned.push(null); console.warn('[FEL-3PT] a rival body did not spawn', (r.reason as Error)?.message ?? r.reason); }
        }
      } catch (e) { console.warn('[FEL-3PT] rival bodies did not spawn', (e as Error)?.message ?? e); }
      for (const b of spawned) {   // a body that failed keeps its card and its slot (the reveal finds a body by its card's index)
        if (!b) { bodies.push(null); owners.push(null); continue; }
        bodies.push(b);
        owners.push(new BeatOwner(b.animator));   // HOOPS MOTION phase 3d
      }
      if (!player || ctx.scene.isDisposed) { bodies.forEach((b) => b?.dispose()); return; }
      rivalBodies = bodies; rivalBeats = owners.map((o) => o ?? undefined);
      loadMarks().mark('rivals (background)');
      sidelineParked = false;
      sidelinePark(S.phase !== 'standings');   // IMPROVE (2026-10-06) #13: still until a board is up
    })();

    halos?.dispose(); halos = mountBallHalos(ctx.scene);   // vis-hoops-dunk (before the ball: dressBall lights it)
    phoneFx = (ctx.scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' && feel('perf.threePointPhoneFxCap', THREE_POINT_PHONE_FX_CAP) >= 0.5;   // FX-PHONE
    hotHalos?.dispose(); hotHalos = phoneFx ? mountBallHalos(ctx.scene, HOT_HALO_HEX, HOT_HALO_SIZE) : null;
    (ctx.scene.metadata ??= {}).felHoops = { probe: () => ({ phase: S.phase, t: shotMeter.t, green: shotMeter.greenCenter01, half: shotMeter.greenHalfWidth01, active: shotMeter.active, streak: S.streak, ballIdx: S.ballIdx, money: isMoneyBall(S.ballIdx), fire: rimFx?.fire ?? 0, clock: S.clock }) };   // for the rig's probes (read only)
    ball = MeshBuilder.CreateSphere('tp_ball', { diameter: 0.24, segments: 16 }, ctx.scene);
    ballMat = new StandardMaterial('tp_ballMat', ctx.scene);
    ball.material = ballMat;
    dressBall();
    // THE MESHY LEATHER (suite pass, 2026-09-16): 1v1, 3v3 and the dunk contest play with the baked ball; the shootout
    // shot a flat orange sphere. The skin rides the sphere; the money ball swaps its materials for gold clones.
    if (threePointTrimOn()) markMovers(ball);   // trim-threepoint: rides the hand
    void skinBall(ball, isMoneyBall(S.ballIdx)).then((skin) => { if (ball && !ball.isDisposed()) { ballSkin = skin; dressBall(); if (threePointTrimOn()) markMovers(ball); } });
    trail?.dispose(); trail = EffectsKit.ballTrail(ctx.scene, ball); trailLevel = 'soft'; setTrail('off');
    // IMPROVE (2026-10-06) #1: the balls a shot flies as (FLIGHT_POOL), each in the same leather — hidden until a release
    for (const f of flights) f.mesh.dispose();
    flights = [];
    for (let i = 0; i < FLIGHT_POOL; i++) {
      const mesh = MeshBuilder.CreateSphere(`tp_ball_flight_${i}`, { diameter: 0.24, segments: 16 }, ctx.scene);
      mesh.material = ballMat; mesh.isPickable = false; mesh.setEnabled(false);
      const f: Flight = { mesh, skin: [], arc: new ShotArc(), sim: new BallSim(mesh, 0.12), state: 'idle', out: 0, made: false, perfect: false, money: false, err: 0, call: null, contact: false, quiet: false, endsRun: false, hot: false, seq: 0 };
      flights.push(f);
      if (threePointTrimOn()) markMovers(mesh);   // trim-threepoint: shown for a shot, then it flies (each was a re-bake and a demotion)
      void skinBall(mesh, false).then((skin) => { if (!mesh.isDisposed()) { f.skin = skin; if (threePointTrimOn()) markMovers(mesh); } });
    }
    // BIOMECH-HOOPS-WAVE1 G6: the ball rides the shooting hand (it used to float 1.9 m over the root)
    rightHandBall(ball);   // HOOPS MOTION phase 3: rig LeftHand is the right hand on screen — its palm is the right's mirror
    attachBallToHand(ball, player.skeleton, hoopsHand(player));
    // the Posture Poses layer (chest on the rim, eyes on the iron, feet) — then the jog's two-hand carry, solved after it
    player.secondary?.setLookTarget(() => null);   // the layer owns the eyes
    posture?.dispose();
    posture = mountPostureLayer(ctx.scene, player.skeleton, player.root, () => { const { window, pose, legs } = hoopsPose(bio); return { pose, legs, aim: RIM, eyes: RIM, window }; }, '3PT-PP');
    // HOOPS MOTION phase 3c: THE MOTION LAYERS — the drag insert-first, the side lean after the posture layer (before the carry's hold),
    // and the hinge after the carry: the arms' last writer
    layers?.dispose(); layers = mountMotionLayers({ scene: ctx.scene, skeleton: player.skeleton, root: player.root, ball, hinge: false });
    carry?.dispose();
    carry = mountBallCarry({ scene: ctx.scene, ball, root: player.root, skeleton: player.skeleton, hoops: true });   // after the posture layer: the hold solves off the posed chest
    layers.mountHinge();
    polish?.dispose(); polish = mountAnimPolish({ scene: ctx.scene, skeleton: player.skeleton, root: player.root, ball, tag: 'me', role: () => 'carrier', onBall: () => true, dribbleHand: () => (player ? polishDribbleHand(player.skeleton, carry?.active ? carry.handBone : null) : null) });   // lane/anim-polish: the shooter's planted feet and his hands on the ball (drawn only); his eyes stay the posture's (the iron)
    shotWin = 'none'; releaseIn = -1;
    if (process.env.NODE_ENV === 'development') { const dev = (window as unknown as { __FEL_DEV__?: { hoopsPosture?: unknown } }).__FEL_DEV__; if (dev) dev.hoopsPosture = { me: () => posture?.layer.get() ?? null, bio: () => ({ me: { ...bio } }) }; }
    // The objective is the RIM, not the ball. The 'hoops' preset frames hero and
    // objective together (fitTwo), so pointing this at the ball — which sits in
    // the shooter's own hands — gave it two coincident points and the framing
    // degenerated to a view of the boardwalk with neither player nor hoop in it.
    ctx.objectiveRef.current = RIM;

    // Phase 6 / Concept Lock D3 — the racks belong ON the court. 2K9 shows them,
    // and without them nothing tells the player where the balls are, how many are
    // left, or which one is the money ball until it is already in their hands.
    rackBalls = [];
    rackMeshes = [];
    rackHome = [];
    // IMPROVE (2026-10-06) #12: ONE rack material (five identical ones before), frozen — and each stand's world matrix computed once
    rackMat?.dispose();
    rackMat = new StandardMaterial('rackMat', ctx.scene);
    rackMat.diffuseColor = Color3.FromHexString('#2b3038');
    rackMat.freeze();
    for (let r = 0; r < RACKS; r++) {
      const at = RACK_POS[r];
      const stand = MeshBuilder.CreateBox(`rack_${r}`, { width: 0.9, height: 0.12, depth: 0.34 }, ctx.scene);
      // Sit the rack just outside the arc so the shooter is never inside it.
      const outward = at.subtract(RIM).normalize();
      stand.position.copyFrom(at).addInPlace(outward.scale(0.75));
      stand.position.y = 0.62;
      stand.material = rackMat;
      stand.freezeWorldMatrix();
      rackMeshes.push(stand);

      const balls: Mesh[] = []; const homes: Vector3[] = [];
      for (let b = 0; b < BALLS_PER_RACK; b++) {
        const bm = MeshBuilder.CreateSphere(`rack_${r}_ball_${b}`, { diameter: 0.2, segments: 10 }, ctx.scene);
        bm.position.copyFrom(stand.position);
        bm.position.x += (b - (BALLS_PER_RACK - 1) / 2) * 0.21;
        bm.position.y += 0.16;
        bm.isPickable = false;
        homes.push(bm.position.clone());
        freezeTree(bm);   // IMPROVE (2026-10-06) #12: still until the hand takes it (advanceBall thaws it)
        if (threePointTrimOn()) markMovers(bm);   // trim-threepoint: hidden when taken, carried to the hand (each was a re-bake)
        balls.push(bm);
      }
      rackBalls.push(balls);
      rackHome.push(homes);
      rackMeshes.push(...balls);
    }
    // trim-threepoint: the five stands (one size, one material) draw as one batch: one active mesh and one draw, not five
    if (threePointTrimOn()) mountThinGroup(ctx.scene, rackMeshes.filter((m) => /^rack_\d+$/.test(m.name)), 'tp_rack_stands');
    // the probes' same-frame A/B (scripts/probes/trim-threepoint/ab.mts): set(false) puts every batched copy back, set(true) batches again
    (ctx.scene as unknown as { __felTrimThreePoint?: unknown }).__felTrimThreePoint = {
      set(on: boolean) { for (const t of TP_THIN_TAGS) setThinLodTag(ctx.scene, t, on); },
      stats: () => ({ on: threePointTrimOn(), tags: TP_THIN_TAGS }),
    };
    // phase1-finish: the set batches' handle (scripts/probes/phase1-finish/ab.mts JOB=set)
    setBatchTries = 0; setBatchDone.clear();
    (ctx.scene as unknown as { __felSetBatch3pt?: unknown }).__felSetBatch3pt = {
      set(on: boolean) { for (const t of TP_SET_TAGS) setThinLodTag(ctx.scene, t, on); },
      stats: () => ({ on: setBatchOn(), tries: setBatchTries, done: [...setBatchDone], thin: (ctx.scene as unknown as { __felTrimMeshes?: { stats(): unknown } }).__felTrimMeshes?.stats() }),
    };
    // IMPROVE (2026-10-06) #11: the rack wears the same leather (the money balls gold) — as INSTANCES of one hidden template per
    // look, two draw calls for the 25 (each ball cloned its own skin before); the sphere hides under it. The look follows the
    // money rules when the run's picks are read (restyleRacks).
    rackSkin?.dispose(); rackSkin = null;
    const allRack = rackBalls.flat();
    void dressBallsInstanced(allRack, 'basketball', (i, base) => (isMoneyBall(i % BALLS_PER_RACK, Math.floor(i / BALLS_PER_RACK)) ? moneyMatFor(base) : base))
      .then((skin) => {
        if (!skin) return;
        if (ctx.scene.isDisposed || allRack.some((m) => m.isDisposed())) { skin.dispose(); return; }
        rackSkin = skin; restyleRacks();
      });

    dressing?.dispose(); dressing = mountShootoutDressing(ctx.scene, rackMeshes.filter((m) => /^rack_\d+$/.test(m.name)).map((m) => m.position.clone()), RIM, dressState());   // vis-hoops-dunk (display only)
    meter3d?.dispose(); meter3d = mountShotMeter3D(ctx.scene);
    hoopJuice?.dispose(); hoopJuice = new HoopJuice(ctx.scene, RIM);   // A+ P0: once per load, at the rim the arc lands on
    rimFx?.dispose(); rimFx = mountRimFx(ctx.scene, RIM, (ctx.scene.metadata as { felTier?: string } | null)?.felTier, { particleFree: phoneFx });   // vis-hoops-dunk; FX-PHONE: no rim particles on a capped phone
    stands?.dispose(); stands = mountModeCrowd(ctx, 'threepoint');   // w3-crowds: a bleacher on the far sand; it hears the makes (ctx.momentum)
    if (process.env.NODE_ENV === 'development') { const dev = (window as unknown as { __FEL_DEV__?: { hoopJuiceUsed?: unknown } }).__FEL_DEV__; if (dev) dev.hoopJuiceUsed = hoopJuice.used; }

    S.from.copyFrom(RACK_POS[0]);
    S.prevPos.copyFrom(player.root.position);

    // 3PT CORNER CAMERA (see camBoundsMesh above): widen the camera's roaming box past the
    // painted court so the 'hoops' preset can retreat far enough to frame a corner shooter
    // opposite the rim. Invisible, unpickable (never an occlusion hit or a wall), disposed with
    // the mode. Sized past every rack's natural camera vantage (checked against the geometry
    // probe up to x +/-13m, z 15.2m) with headroom for CameraDirector's own 1.2m bounds margin.
    fadeLeaves = []; fadeFrames = 0;   // CAM-FIXES: a fresh load looks for its own trees
    // lane/rich-venice: 1v1's own dusk, on this court only; see threePointEvening
    evening?.dispose(); evening = null; eveningAt = null;
    if (showcaseOf(ctx.scene)) {
      evening = mountDusk(ctx, () => eveningAt ?? threePointEvening(S.round, S.rack / RACKS, S.clock / GAME_LEN));
      Object.assign((ctx.scene.metadata ??= {}).felHoops ?? {}, { force(p: number | null, snap?: boolean) { eveningAt = p; if (snap && p !== null) evening?.snap(p); } });   // for the rig's pictures
    }
    camBoundsMesh?.dispose();
    camBoundsMesh = MeshBuilder.CreateBox('venue_box_3pt_cam_bounds', CAM_BOUNDS_SIZE, ctx.scene);
    camBoundsMesh.position.copyFrom(CAM_BOUNDS_CENTER);
    camBoundsMesh.isVisible = false;
    camBoundsMesh.isPickable = false;
    lm.mark('court.fx');
    widenCamBounds(ctx.camDirector);   // CAM-FIXES: the mesh above is ignored under an explicit (mountVenue) box; the rectangle is not

    // ModeHarness constructs the CameraDirector but does NOT drive it — each
    // mode owns its own framing. Without these calls the camera stays at its
    // construction default (0, 3, -8), which sits behind the hoop looking out
    // at the boardwalk: no shooter, no rim, no shot arc in frame.
    ctx.camDirector.snapTo(player.root.position, RIM);
    pushHud(ctx, 'RACK 1');
  },

  onInput(ctx: ModeContext, e: FelInput): void {
    if (ctx.camDirector.inIntro) return;   // the intro's input: the press that skips it (the harness's skipIntro) is never a shot
    if (e.t === 'stick' && e.side === 'R') { S.lookX = e.x; S.lookY = e.y; return; }   // MODE-STICK-FACE: R stick → the director's look orbit
    if (S.phase === 'done') return;
    // IMPROVE (2026-10-06) #2: SKIP THE STANDINGS. The board ignored every press for 0.75 s a card plus a 4 s hold; a press
    // (once the board has been up SKIP_ARM_SEC — never the run's own last press) lands every number now and ends the hold.
    // Through the same latch as a shot: one press edge is one skip.
    if (S.phase === 'standings') return boardPress(ctx, e);

    // Phone tilt wind-up streams in as the right trigger (see modeBridge).
    if (e.t === 'trigger' && e.side === 'R') {
      S.charge = e.value;
      return;
    }
    // A press is the release: keyboard Space, touch SHOOT, or a phone flick all
    // arrive here identically because they all normalise to FelInput.
    // HOOPS-10PHASE-2 phase 1: through the latch — one press EDGE acts once, however many times the delivery layer
    // repeats it; the latch re-arms on the release edge alone.
    if (e.t === 'button' && (e.btn === 'A' || e.btn === 'B' || e.btn === 'X')) {   // X too: SQUARE shoots in the 2K map every other hoops mode plays by
      // HOOPS-10PHASE-2 phase 2: hold-release grades on the button-up (or the meter running out, in update()) —
      // this fires BEFORE the latch's own release edge so the latch's bookkeeping below is untouched.
      if (!e.pressed && shotInputMode === 'hold-release' && holding) releaseHold(ctx);
      if (!e.pressed) { shotLatch.release(); return; }
      if (!shotLatch.press()) return;   // a duplicate delivery of a press already spent — not a shot, not a refusal
      // MECHANICS PASS (2026-09-15): 43 % of SHOOT presses were silent — pressed while the ball was in the air or the next
      // one was still coming off the rack. Answered now, with where the ball is.
      if (S.phase === 'shoot' && S.fired) refuse(ctx, "BALL'S IN THE AIR");
      else if (S.phase !== 'shoot') refuse(ctx, 'NEXT BALL…');
      else if (shotInputMode === 'hold-release') pressHold(ctx);
      else fire(ctx, S.charge > 0.02 ? S.charge : undefined);
    }
  },

  update(ctx: ModeContext, dt: number): void {
    if (setBatchOn() && ctx.scene.getFrameId() % 60 === 0) trySetBatch(ctx.scene);   // phase1-finish: the lamps and boats, once landed
    meter3d?.update(dt);
    rimFx?.update(dt);   // vis-hoops-dunk
    dressing?.update(dressState());   // vis-hoops-dunk: the board reads what the HUD reads
    if (rimFx && flights.every((f) => f.state === 'idle')) rimFx.streak(S.streak, FIRE_STREAK);   // nothing in the air: the rim's fire follows the streak (a new run, a cold spell); landings set it below
    micTick(ctx);   // THE MIC: its clock runs on every frame (the board's calls, the caption's expiry)
    if (S.phase === 'done' || !player || !ball || !flights.length) return;
    if (!S.optsRead) readRunOptions(ctx);   // IMPROVE (2026-10-06) #5 #6: the READY screen's picks, on the run's first frame
    if (holdForIntro(ctx.camDirector, player.root.position, RIM)) { updateFadeLeaves(ctx, dt); pushHud(ctx); return; }   // the intro on screen: the clock and the run wait
    stepFlights(ctx, dt);   // IMPROVE (2026-10-06) #1: every ball in the air lands on its own, in every phase
    if (pick) {   // POLISH: the pick off the rack — eased from the rack to the hand, then attached
      pick.t = Math.min(1, pick.t + dt / PICK_SEC); const k = pick.t * pick.t * (3 - 2 * pick.t);
      // HOOPS MOTION phase 3: to the PALM of the hand drawn on his right (the rack ball flew to the wrist of rig RightHand — the left on
      // screen — and the live ball then appeared 0.15 m away, in the palm)
      // IMPROVE (2026-10-06) #14: the hand bone looked up once a pick, the target and the lerp into kept vectors (pickTarget)
      Vector3.LerpToRef(pick.from, pickTarget(), k, pick.mesh.position);
      if (pick.t >= 1) finishPick();   // S2: the catch is the set
    }

    // IMPROVE (2026-10-06) #2: how long this board has been up (a press skips it only after SKIP_ARM_SEC)
    S.boardAge = S.phase === 'standings' ? S.boardAge + dt : 0;
    // Standings: the staged reveal runs first (one card every 0.75s); the
    // readable hold starts only when the last number has landed.
    if (S.phase === 'standings') {
      sidelinePark(false);   // IMPROVE (2026-10-06) #13: the field watches the board (and answers its numbers)
      if (S.revealQueue.length) {
        S.revealT += dt;
        if (S.revealT >= 0.75) {
          S.revealT = 0;
          revealNext(ctx);   // the next number lands (IMPROVE #2: the same card a skip lands)
        }
        return;
      }
      S.standingsT += dt;
      // HOOPS-10 phase 2 (V:3pt N5 — "the hero stands frozen for 4 s or more"): the standings window answers the
      // HERO's posted score the way the reveal answers each rival's — a big one celebrates, a poor one flinches
      // (the same threshold the reveal uses), then the body settles into the watch idle instead of standing
      // statue-still for the hold. React once, on the first readable frame; the beat settles itself (BeatOwner
      // plays the base loop on its natural end), so there is nothing to tick here.
      if (beats && !S.heroReacted) {
        S.heroReacted = true;
        beats.beat(S.pts >= 16 ? SPORT_CLIP.scoreCelebrate : 'bball_contact_react', { fadeSec: 0.15 });
        beats.loop(WATCH_IDLE);
      }
      if (S.standingsT >= STANDINGS_SEC) {
        if (S.finalistsPosting) {
          // the field has posted; the player runs the final at the number
          S.finalistsPosting = false;
          resetRun();
          sidelinePark(true);   // IMPROVE (2026-10-06) #13: the run starts — the field stands still until the next board
          pushHud(ctx, 'FINAL ROUND — YOUR RUN');
          // THE MIC: the clock starts (it runs from this frame) — over whatever is left of the setup; a fresh run's counts
          missRun = 0; micClinched = false; micLanding = null;
          mic?.say({ moment: 'three.go', priority: 3, crowd: { moment: 'crowd.hype', n: 2 } });
        } else {
          afterStandings(ctx);
        }
      }
      return;
    }

    sidelinePark(true);   // IMPROVE (2026-10-06) #13: a run is on — the sideline bodies' clips are paused until the next board
    const clockWas = S.clock;
    if (S.round !== 'practice') S.clock -= dt;   // IMPROVE (2026-10-06) #6: the practice rack has no clock
    // THE MIC: ten seconds left, once per run (the host turns the clock red on the same second)
    // The warning waits for the booth (then): said over a shot call it outranked, it cut "Docked!" after 0.15 s (mic probe)
    if (clockWas > 10 && S.clock <= 10 && S.clock > 0) mic?.then({ moment: 'three.clock', priority: 2, crowd: { moment: 'crowd.hype', n: 1 } });
    if (S.clock <= 0) { endRun(ctx); return; }

    if (S.phase === 'move') {
      S.moveT = Math.min(1, S.moveT + dt / MOVE_SEC);
      const target = RACK_POS[Math.min(S.rack, RACKS - 1)];
      // Ease so the jog into the rack reads as deliberate rather than a snap.
      const k = S.moveT * S.moveT * (3 - 2 * S.moveT);
      Vector3.LerpToRef(S.from, target, k, player.root.position);   // IMPROVE (2026-10-06) #14: in place (a new vector a frame before)
      // HOOPS MOTION phase 3d: the jog's loop, and a beat still in flight (the last make's celebrate, the absorb) is cut to it — the feet move
      beats?.loop(k < 1 ? 'run' : WATCH_IDLE); beats?.settle();
      // BIOMECH-HOOPS-WAVE1 G1: the jog faces its travel (the body ran sideways / backwards to the next rack), slewed
      const travel = yawOfVel({ x: target.x - S.from.x, z: target.z - S.from.z }, 0.05);
      if (k < 1 && travel !== null) player.root.rotation.y = slewYaw(player.root.rotation.y, travel, FACE_RATE, dt);
      if (S.moveT >= 1) {
        stampCourt(ctx.scene, landMarks(player.root.position, player.root.rotation.y, 0.35));   // vis-hoops-dunk: the jog's stop scuffs the court
        S.phase = 'shoot';
        S.fired = false;
        beginShootPhase();   // in range from this frame (see advanceBall)
        dressBall();
        setFeet();   // S2: the first ball of a rack is already in hand — the arrival at the rack is its catch
        pushHud(ctx, `RACK ${S.rack + 1}`);
        // THE MIC: the next rack (the first one is the run's opening: the welcome or the go has it); the last gets its own call
        // the last rack lands on the ten-second mark at a typical pace (50–55 s): both wait for the booth, so they follow
        // each other instead of one dropping the other (mic probe run 1: rack 5 at 50.85 s, 0.76 s into the clock call, lost)
        if (S.rack === RACKS - 1) mic?.then({ moment: 'three.lastrack', priority: 2, crowd: { moment: 'crowd.hype', n: 1 } });
        else if (S.rack > 0) mic?.say({ moment: 'three.rack', priority: 1 });
      }
    } else if (S.phase === 'shoot') {
      bodyTick(ctx);   // HOOPS BODY
      if (shotInputMode === 'tap-timing') {
        // Sawtooth sweep 0→1, then wraps back to 0 — linear, so the bar crosses the sweet spot at one steady speed (a
        // sine would linger at the extremes and make the sweet spot easier at the top of the arc than the bottom).
        shotMeter.t = (shotMeter.t + dt / shotMeter.durationSec) % 1;
      } else if (holding) {
        shotMeter.update(dt);
        // held past the top of the jump — auto-release, same grade a timeout earns on 1v1's meter (HOOPS BODY: not while the body's
        // shot is still up — its release is told late; bodyTick gives it up after BODY_SHOT_MAX_MS)
        if (shotMeter.t >= 1 && !(bodyShotAt >= 0 && bodyShot.pending)) releaseHold(ctx);
      }
      if (!S.fired) meter3d?.set(shotMeter.t, tmpMeter.set(0, 1.72, 0).addInPlace(player.root.position));   // IMPROVE (2026-10-06) #14: a kept vector
      // Face the rim while loaded — slewed onto it (BIOMECH-HOOPS-WAVE1 G1/G3: a lookAt snap before), the ball in the hand.
      player.root.rotation.y = slewYaw(player.root.rotation.y, yawTo(player.root.position, RIM), FACE_RIM_RATE, dt);
    } else if (S.phase === 'flight') {
      player.root.rotation.y = slewYaw(player.root.rotation.y, yawTo(player.root.position, RIM), FACE_RIM_RATE, dt);
      if (releaseIn >= 0) {
        // BIOMECH-HOOPS-WAVE1 G6: the ball rides the hand up to the jumpshot's release frame and leaves it from where the
        // hand IS (the arc used to start from a point 1.9 m over the root on the press, arms still at the hips)
        releaseIn -= dt;
        if (releaseIn < 0) {
          launchFlight(); shotWin = 'release'; shotSec = 0; releaseIn = -1;   // IMPROVE (2026-10-06) #1: the ball flies as its own flight
          // HOOPS-DEPTH S4: the follow-through comes down on an ABSORB (knees, torso, arms), then the idle — it faded arms-overhead straight into idle_stand
          // HOOPS-DEPTH S6: outside the good band the body shows the miss before the rim does: short = the early short arm, long = the late push
          const ftClip = followThroughFor(Math.abs(shotErr) < shotMeter.greenHalfWidth01 ? 'good' : shotErr < 0 ? 'early' : 'late');
          console.info(`[3PT-SHOT] follow-through ${ftClip} (err ${shotErr.toFixed(3)})`);
          beats?.beat(ftClip, { fadeSec: 0.08, onSettle: () => beats?.beat('bball_land_absorb', { fadeSec: 0.1 }) });   // from the release frame: arms overhead → the wrist snap → down the front; the absorb, then the loop
        }
      } else if (nextUpIn >= 0) {
        // IMPROVE (2026-10-06) #1: the next ball comes off the rack NEXT_UP_SEC after the release, the last one still flying
        nextUpIn -= dt;
        if (nextUpIn < 0) advanceBall(ctx);
      }
      // (the run's last ball: no next one — its flight's landing brings up the board, finishFlight → advanceBall)
    }
    // BIOMECH-HOOPS-WAVE1: the carry weight (the jog only), the shot's posture clock, this frame's window for the layer
    carry?.setHold(S.phase === 'move' && S.moveT < 1 ? 1 : 0);   // HOOPS MOTION phase 3: the jog's chest hold, on the shared carry
    carry?.update(dt, 0, false);
    if (shotWin === 'release') { shotSec += dt; if (shotSec >= RELEASE_SEC) shotWin = 'follow'; }
    Object.assign(bio, {
      role: 'offense', hasBall: S.phase === 'move' || S.phase === 'shoot' || releaseIn >= 0, speed01: S.phase === 'move' && S.moveT < 1 ? 0.5 : 0,   // the jog is a carry (the dribble stance), not a drive
      shot: S.phase === 'shoot' || (S.phase === 'flight' && releaseIn >= 0) ? 'load' : S.phase === 'flight' ? shotWin : 'none',
    } satisfies Partial<HoopsPostureInput>);

    // Camera follows the shooter, framed against the rim (the 'hoops' preset
    // fits both). Velocity is derived rather than tracked so the lookAhead term
    // leads the jog between racks.
    if (dt > 0) {
      S.vel.copyFrom(player.root.position).subtractInPlace(S.prevPos).scaleInPlace(1 / dt);
      S.prevPos.copyFrom(player.root.position);
    }
    ctx.camDirector.look(S.lookX, S.lookY, dt);
    ctx.camDirector.update(player.root.position, S.vel, RIM);
    updateFadeLeaves(ctx, dt);   // CAM-FIXES: after the camera has moved, so this frame's line is the one drawn

    pushHud(ctx);
  },

  dispose(): void {
    disposeCount += 1;
    // A newer instance has already loaded — this teardown belongs to an older
    // one and must not touch the live objects.
    // IMPROVE (2026-10-06) #9: the venue and the camera box too — they are module state, so by now they are the NEWER load's,
    // and a StrictMode / Fast Refresh remount's stale teardown used to dispose the live court and the camera's roaming box.
    if (disposeCount < loadCount) return;
    modeVenue?.dispose?.(); modeVenue = null;
    palmWatch?.remove(); palmWatch = null;   // trim-threepoint
    if (ball) for (const t of TP_SET_TAGS) unmountThinLod(ball.getScene(), t);   // phase1-finish: the set batches go with the venue
    fadeLeaves = []; fadeFrames = 0;   // the trees go with the venue
    camBoundsMesh?.dispose(); camBoundsMesh = null;
    mic?.dispose(); mic = null; micLanding = null;   // THE MIC stops with the mode
    hoopJuice?.dispose(); hoopJuice = null;   // A+ P0: restores any hoop material the punch swapped
    rimFx?.dispose(); rimFx = null;   // vis-hoops-dunk
    stands?.dispose(); stands = null;   // w3-crowds
    evening?.dispose(); evening = null; eveningAt = null;
    halos?.dispose(); halos = null;
    hotHalos?.dispose(); hotHalos = null; phoneFx = false;   // FX-PHONE
    dressing?.dispose(); dressing = null;
    meter3d?.dispose(); meter3d = null;
    posture?.dispose(); posture = null;        // BIOMECH-HOOPS-WAVE1
    carry?.dispose(); carry = null;   // HOOPS MOTION phase 3
    polish?.dispose(); polish = null;   // lane/anim-polish
    layers?.dispose(); layers = null;   // HOOPS MOTION phase 3c
    ring?.dispose(); ring = null;
    player?.dispose(); player = null; beats = null;
    for (const b of rivalBodies) b?.dispose(); rivalBodies = []; rivalBeats = []; sidelineParked = false;
    trail?.dispose(); trail = null; trailLevel = 'off';
    ball?.dispose(); ball = null;
    ballMat?.dispose(); ballMat = null;
    ballSkin = []; for (const m of moneyMats.values()) m.dispose(); moneyMats.clear();
    for (const [b, m] of hotMats) if (m !== b) m.dispose(); hotMats.clear();   // FX-PHONE (a leather kept in a clone's place is not ours)
    pick = null;
    for (const m of rackMeshes) m.dispose();
    rackMeshes = []; rackBalls = []; rackHome = [];
    rackSkin?.dispose(); rackSkin = null;          // IMPROVE (2026-10-06) #11: the instanced leather's templates
    rackMat?.dispose(); rackMat = null;            // IMPROVE (2026-10-06) #12
    for (const f of flights) f.mesh.dispose();     // IMPROVE (2026-10-06) #1
    flights = []; nextUpIn = -1;
  },
};
