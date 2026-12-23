// VELOCITY KART — the karting mode (2026-09-12).
//
// Owner: "karting? maps? gameplay?". Velocity Kart had NEVER existed here — "retired by decision, do not
// resurrect" (docs/ASSESSMENT-2026-09-04.md:42, MASTER_MODE_LIST.md:77). Built, not revived.
//
// Same three-layer split as Aero Aces, and for the same reason: KartModel owns the handling (grip, slip, the
// drift that banks boost, the understeer tax that makes drifting the fast line), RaceCourse owns the map and
// the loop (checkpoints in order, laps, the clock, the medal, and the ROAD — the road is the polyline through
// the checkpoints, so the track and the gates can never disagree about where the course goes). This file is
// only the face.
//
// The kart is primitives, like the aircraft and for the same reason: there is no kart in public/models/meshy,
// and the no-placeholder rule here is about BODIES, not vehicles.

import { stepSpeedFov } from '../core/SpeedFov';
import { GhostRecorder, deltaLabel, deltaMs, ghostAtTime, loadGhost, saveIfFaster, type Ghost } from '../racing/ghost';
import { cupForCourse, cupProgress, loadResults, recordResult } from '../racing/championship';
import { BoostKit } from '../core/BoostKit';          // FINISH-RELEASE: the shared boost (drift fills it, RB/Shift burns it)
import { BoostFx } from '../premium/BoostFx';
import { BoostPads } from '../visual/BoostPads';
import { Onlookers } from '../visual/Onlookers';
import { mountModeCrowd, type ModeCrowd } from '../visual/crowd/modeCrowd';   // w3-crowds (A9.9)
import { kartCrowdVenue } from '../visual/crowd/crowdVenues';
import { Color3, DynamicTexture, Mesh,
  MeshBuilder, PBRMaterial, Texture, TransformNode, Vector3, Vector4 } from '@babylonjs/core';
import { CharacterLibrary, type SpawnedCharacter } from '../core/CharacterLibrary';
import { DEFAULT_HERO_URL } from '../core/athleteRoster';
import { buildPoseClip, REF_HIPS_Y } from '../anim/poseClip';
import { seatedKeys, driverLean, WHEEL_RADIUS, STEER_LOCK_RAD } from '../anim/authored/seated';
import { mountSteerGrip, type SteerGripHandle } from '../anim/SteerGrip';
import type { AnimationGroup } from '@babylonjs/core';
import { VenueKit } from '../visual/VenueKit';
import { SoundKit } from '../audio/SoundKit';
import { EffectsKit } from '../visual/EffectsKit';
import type { ModeContext, ModeDefinition, HudValue } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import {
  KART_STARTER, MAX_SLIP, spawnKart, stepKart, travelOf, driftQuality, wallSlide, kartRespawn, steerAuthority,
  type KartInput, type KartState, type KartSpec,
} from '../core/KartModel';
import {
  KART_COURSES, readCourse, startRace, stepRace, toNextGate, trackReturnCue, medalFor, onTrack, TRACK_HALF_WIDTH, courseLength,
  type Course, type RaceProgress,
} from '../core/RaceCourse';
import { buildCourseVenue, buildWorldGround, worldHeightFn } from '../racing/venueForCourse';
import { kartCircuitById, kartCircuitVariant, readKartVariant, variantKey, shortcutAt, clearOfShortcuts, surfaceFromFix, type KartCircuit, type KartRamp } from '../racing/kartCircuits';
import { locateNear, newLineFix, type LineFix } from '../racing/lineWindow';   // IMPROVE (2026-10-06) #13: one windowed fix per body per frame
// IMPROVE (2026-10-06): the owner-picked pieces — Aero Aces' tested ones reused (banner, rival place, shell warning, map,
// HUD gate), the kart's own in kartRules
import { BannerSlot, BANNER_PRIO, racerPlace, incomingThreat, mapFrame, mapPath, mapDots, toMap, hudDue, type BannerPrio, type MapFrame, type Threat } from './aeroAcesRules';
import { kartScore, HOP, newHop, tryHop, stepHop, hopClear, kartThreatWords, hopNow, looseSlip, kartGhostKey, ghostYaw, spinDrive } from './kartRules';
import { locate, pointAlong, cornerRadiusAt, holdableSpeed } from '../racing/racingLine';
import { onGrid } from '../racing/itemGrid';
import { edgeLimit, edgeReturn } from '../racing/courseEdge';   // the outside of the course: off-road is a cost, not a door out
import { steerLane, resolveContact, nearMisses, personalityFor, CONTACT } from '../racing/RaceContact';   // RACE CONTACT (2026-09-18): rivals with intent, bumps and punts
import { collectBalloon, balloonsHit, stepBalloons, useItem, stepMissiles, stepMines, ITEM_KINDS, ITEM_LABEL, weightedItemKind, type Balloon, type HeldItem, type Missile, type Mine, type ItemKind, type Target } from '../racing/AeroItems';   // the kart's items are the flyers' items on the road
import { AeroPickups } from '../racing/aeroPickups';
import {
  buildKerbs, buildObstacles, obstacleContact, placeObstacles, stillTouching,
  type PlacedObstacle, buildChevrons, buildGantry, kartSceneryFor, kartSettingFor, buildForest, buildEdgeLights, edgeLightsFor, buildShortcuts, SHORTCUT_CLEAR } from '../racing/kartDressing';
import { buildCloudDeck, type CloudDeckHandle } from '../visual/CloudDeck';
import { mountVenueProps, type VenuePropsHandle } from '../visual/VenueProps';
import { mountPlayPhoneSet } from './playPhoneSet';   // play-fixes: the still course merged on a phone (perf.playPhoneSet)
import { mountPlayPhoneFx } from './playPhoneFx';
import { VENUE_PROP_SETS } from '../visual/venuePropSets';
import { refuse } from '../core/Refusal';
import { stepDraft, noDraft, DRAFT, type DraftState } from '../racing/Slipstream';   // racing pass phase 7
import { stepMini, noMini, MINI_ZIP_SEC, MINI_LABEL, MINI_COLOR, type MiniState } from '../racing/MiniTurbo';   // racing pass phase 8
import { newStart, stepStart, beatLabel, ROCKET_ZIP_SEC, BURNOUT_SEC, BURNOUT_THROTTLE, type StartState, type StartOutcome } from '../racing/RaceStart';   // racing pass phase 4
import {
  boostEarnFor, crossedLip, idleAir, launch, startTrick, stepAir, type KartAirState,
} from '../core/KartAir';
import { buildTrackside, type TracksideHandle } from '../racing/trackside';   // the world that follows the racing line
import { readProfile, profileFor, DEFAULT_TIER } from '../core/Difficulty';
import { taperedPlank, taperedSection, roadWheel } from '../racing/shapes';
import {
  buildRaceLine, makeField, stepRival, rivalPace, rivalPlacement, playerPosition, ordinal, fieldLeaderDone, stepFinishGrace, fieldFor, aroundCall, gapLine, raceLineFromPoints, lapProgress,
  type RaceLine, type Rival,
} from '../racing/RaceField';
import { readKart } from '../racing/garage';
import { KART_TUNE } from '../racing/kartTune';   // 10-phase pass, phase 3: the mode's speed feel in one config
import { spawnKartDrive, stepKartDrive, type KartDrive } from '../racing/RivalDriver';   // 10-phase pass, phase 5: the field drives the same model
import { dressVehicle, kartCockpit, type KartCockpit } from '../racing/vehicleBody';   // models pass phase 5: the Meshy kart bodies over the primitives
import { fitVehicleLight, vehicleEnvFor, VEHICLE_ENV_BASE, type VehicleLightHandle } from '../racing/vehicleLight';   // 10-phase pass, phase 7
import { SpeedLines, DustEmitter, SparkEmitter } from '../racing/speedFx';   // 10-phase pass, phase 8 (+ IMPROVE #15: the sparks)
import { ExhaustPuffs, bobAmp, bobFreq, frontWheelAngle, rivalSteer, wheelAngle, wrapPi } from '../racing/vehicleMotion';   // 10-phase pass, phase 9
import { kartHudWords, RideHudSwitch, setRingGlyph } from './rideHud';   // GC-13 / 10-phase pass, phase 10: the HUD says the rider's words
import { resolveRaceIdentity } from '../racing/raceLook';   // PR #138: a minor's look is the device's, and never uploaded
// VIS-RACE (visual wave 2): the broadcast intro over the grid, the start lights that count it down, tyre marks (the shared
// ground decals), the big-overtake replay, and the finish's confetti. Presentation only: none of it touches the model, the clock,
// the field or the play camera.
import { OVERTAKE, OvertakeWatch, TyreTrail, rearAxle } from '../racing/raceMoments';
import { stampDecal } from '../racing/raceStamp';
import { buildStartLights, GREEN_HOLD_SEC, type StartLightsHandle } from '../racing/startLights';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
// w3-atmos: the road's asphalt grain and its wet gloss; rain / storm / fog on ?weather= (visual only: the kart reads none of the weather's gameplay modifiers)
import { asphaltRoad, markWetGloss } from '../racing/roadSurface';
import { WeatherKit } from '../core/WeatherKit';
import { readKartWeather } from '../nexus/weather';
import { addStripSource } from '../scene/FixtureLights';
import { hazeColor } from '../scene/Atmosphere';
import { mountWeatherFx, type WeatherFxHandle } from '../premium/WeatherFx';

/** A kart is small; a full-size body swamps it. */
const DRIVER_SCALE = 0.92;

/** WA-16: leader-done grace was 15 s — a clean lap is ~56 s, so lap 1/2 at 121 s was a DNF on the clock. 45 s fits a recovery lap. */
const KART_FINISH_GRACE_SEC = 45;
/** The camera preset's resting fov, captured on the first frame after load and restored to by SpeedFov. */
let baseFov: number | null = null;
/** Last frame's finishing place, so an OVERTAKE can be detected as a change rather than a state. */
let lastPlace = 0;
let driftCallT = 0;
let offRoadTick = 0;
let offRoadSaid = false;

export function makeVelocityKartMode(): ModeDefinition {
let kart: TransformNode | null = null;
let marks: Mesh[] = [];
let road: Mesh[] = [];
let course: Course = KART_COURSES[0];
/** The circuit the course was derived from: its road width, ramps, obstacles and kerbs. */
let circuit: KartCircuit | null = kartCircuitById(KART_COURSES[0].id);
let state: KartState | null = null;
let driver: SpawnedCharacter | null = null;
let seated: AnimationGroup | null = null;
let steerWheel: Mesh | null = null;
/** KART FACING (2026-10-08): the hands' grip, and the dressed body's cockpit once it has arrived (fitCockpit seats the driver in it). */
let steerGrip: SteerGripHandle | null = null;
let bodyCockpit: KartCockpit | null = null;
let venueRoot: TransformNode | null = null;
let phoneSet: ReturnType<typeof mountPlayPhoneSet> = null, phoneFx: ReturnType<typeof mountPlayPhoneFx> = null;
let worldGround: Mesh | null = null;
let trackside: TracksideHandle | null = null;
let crowd: Onlookers | null = null;
let stands: ModeCrowd | null = null;   // w3-crowds (A9.9): the grandstands' crowd
let roadTex: DynamicTexture | null = null;
// THE FIELD (2026-09-13). This mode shipped as a time trial: a clock does not overtake you on the last
// corner, and Phase 0 recorded it as the one racing mode with no opponent of any kind. The rivals are
// PACERS, not drivers — they advance along the racing line at a believable pace rather than running the
// handling model, which means they can never spin, wall themselves or drive the wrong way, and from a chase
// camera the difference is invisible. See racing/RaceField.ts for why that is the honest trade.
let line: RaceLine | null = null;
let rivals: Rival[] = [];
let rivalKarts: TransformNode[] = [];
/** THE FIELD DRIVES (10-phase pass, phase 5): each rival's own KartState, stepped through the player's
 *  model by a pure-pursuit driver. Empty only where a course has no circuit to drive (the pacer fallback). */
let rivalDrive: KartDrive[] = [];
// RACE CONTACT + ITEMS (2026-09-18). A rival's home lane (its personality steers off it), its spin, the per-pair bump
// cooldown, the near-miss latch, and its item kit — the same kit the Aero Aces field carries.
let rivalHome: number[] = [];
let rivalStun: number[] = [];
let rivalCool: number[] = [];
/** Which rivals the player is still touching — a grind along a rival is ONE bump, not one a frame. */
let rivalTouch: boolean[] = [];
/** Throttles the "back to the track" nudge's sound and shake while the ground is pulling the kart in. */
let edgeCool = 0;
let rivalAlongside: boolean[] = [];
interface RivalKit { item: HeldItem | null; itemAt: number; shieldT: number; zipT: number; nextRow: number; lap: number }
let rivalKits: RivalKit[] = [];
let balloons: Balloon[] = [];
let missiles: Missile[] = [];
let mines: Mine[] = [];
let rowDists: number[] = [];
let pickups: AeroPickups | null = null;
const PLAYER_ID = 0;
/** The kart's items sit lower and smaller than the flyers': a balloon is 1.4 m across, not 3.4. */
const KART_PICKUP_SCALE = 0.42;
/** The player's own distance along the racing line — what the standings are computed against. */
let playerDist = 0;
// VISUAL WEIGHT TRANSFER (10-phase pass, 2026-10-02): the chassis rolls out of the corner and dives/squats
// with the pedal. Eased here, from the model's own numbers, so the body can never disagree with the tyres.
let bodyRoll = 0;
let bodyPitch = 0;
let lastSpeed = 0;

// THE GHOST (2026-09-19 depth pass). The mode had a clock and medals and no memory: once the gold was gone there was
// nothing left on the course to chase. The recorder runs every frame, the best lap per course is kept on the device,
// and the HUD carries the delta AT THE CURRENT DISTANCE — the only comparison that means anything (racing/ghost).
let ghostRec: GhostRecorder | null = null;
let bestGhost: Ghost | null = null;
let ghostDelta: number | null = null;
let kartId = '';
// THE CUP (2026-09-20). Seven courses that had never heard of each other: every race was an island with a medal on
// it. The season was built and tested and nothing rendered it, which is the same gap this pass has been closing
// everywhere else — so the kart records its round at the flag and carries the standings into the next one.
let cupLine = '';
let tier = profileFor(DEFAULT_TIER);
/** The picked kart's handling. Defaults to the starter, so a mode with no pick is byte-identical to before. */
let kartSpec: KartSpec = KART_STARTER;
/** The edge of the world the kart can drive to — inside the world ground and outside every course. */
const WORLD_WALL = 400;
/** How far above the tier's edge the kart field is paced (racing pass phase 6, measured — see the field's build). */
const KART_FIELD_EDGE = 0.15;
/** The world ground's relief under (x, z), for the courses that have any — what the kart rides off the road. */
let worldHeight: ((x: number, z: number) => number) | null = null;
let race: RaceProgress = startRace();
const prevPos = new Vector3();

const S = {
  input: { steer: 0, throttle: 0, brake: 0, drift: false, fire: false } as KartInput,
  done: false,
  bestDrift: 0,
  offRoadSec: 0,
  lookX: 0, lookY: 0,
  boostHeld: false,
  /** The left stick's y, kept because a trick is a stick DIRECTION and steer only carries x. */
  stickY: 0,
  /** Air off a ramp: the launch, the trick, the landing. Grounded most of the time. */
  air: idleAir() as KartAirState,
  /** Distance along the racing line last frame, for spotting a ramp lip being crossed. */
  lastDist: null as number | null,
  /** The solid we are currently resting against, so one clip is not sixty scrubs a second. */
  touching: null as PlacedObstacle | null,
  /** THE FINISH CLOCK (MECHANICS PASS): seconds left to the line once the field's leader is home; null = not running. */
  graceLeft: null as number | null,
  // ITEMS + CONTACT (2026-09-18)
  held: null as HeldItem | null, shieldT: 0, zipT: 0, spinT: 0, spinKept: 1,   // spinKept: the share of the held gas a hit leaves (kartRules.spinDrive)
  events: { bumps: 0, punts: 0, punted: 0, nearMisses: 0, fired: 0, hits: 0, picked: 0, slingshots: 0, minis: 0 },
  /** SLIPSTREAM (phase 7): the wake's charge behind the rival ahead, and whether this tow has been called. */
  draft: noDraft() as DraftState, draftSaid: false,
  /** MINI-TURBO (phase 8): the slide's clean seconds and the spark tier they have reached. */
  mini: noMini() as MiniState,
  // THE START (racing pass phase 4): the countdown, and the burnout's seconds of lost drive after a too-early throttle
  start: newStart() as StartState, burnT: 0,
  /** Seconds the nose has pointed back down the line (racing pass phase 5: WRONG WAY, as the plane already had). */
  wrongT: 0,
  /** Seconds the kart has been beached — throttle held, wheels down, barely moving (10-phase pass, phase 4). */
  stuckT: 0,
};
let boost = new BoostKit();
// VIS-RACE: the start lights, the tyre streak, the overtake watch and the clock since GO (null until the lights go green)
let startLights: StartLightsHandle | null = null;
const tyreTrail = new TyreTrail();
const overtake = new OvertakeWatch();
let goAge: number | null = null;
let replayDue = false;
let boostFx: BoostFx | null = null;
let boostPads: BoostPads | null = null;
let ramps: Mesh[] = [];
let kerbRoot: TransformNode | null = null;
let detailRoot: TransformNode | null = null; let scenery: VenuePropsHandle | null = null; let sceneryGone = false;   // DETAIL PASS
let clouds: CloudDeckHandle | null = null;   // 10-phase pass, phase 6: the sky over the course
let stripOff: (() => void) | null = null;   // w3-atmos: the night course's edge lights as a fixture strip
let weather: WeatherKit | null = null; let weatherFx: WeatherFxHandle | null = null;   // w3-atmos: ?weather= rain / storm / fog, looks only
let vehicleLight: VehicleLightHandle | null = null;   // 10-phase pass, phase 7: the vehicles' own light
let speedLines: SpeedLines | null = null;   // 10-phase pass, phase 8: streaks past ~80% of top speed
let dustFx: DustEmitter | null = null;      // 10-phase pass, phase 8: the rear wheels' continuous dust
// 10-phase pass, phase 9: the machines move like machines — the wheels (spin + steer + planted bob), the
// exhaust puffs, and the accumulators that drive them
interface WheelRef { mesh: Mesh; front: boolean; radius: number; baseY: number }
let kartWheels: WheelRef[] = [];
let rivalWheelSets: WheelRef[][] = [];
let exhaustFx: ExhaustPuffs | null = null;
let wheelDist = 0;                    // the player's odometer — the spin is distance / radius
let rivalWheelDist: number[] = [];
let rivalLastHeading: number[] = [];  // the legacy path has no steerAt; the turn rate stands in
let rivalSteerSm: number[] = [];
let bobT = 0;
/** GC-13 / phase 10: whose words the HUD says, and when the ring's puck needs re-asserting. */
const hudSwitch = new RideHudSwitch();
let obstacleRoot: TransformNode | null = null;
let placedObstacles: PlacedObstacle[] = [];

// ── IMPROVE (2026-10-06): the owner-picked pass (docs/IMPROVEMENTS-2026-10-05.md § velocitykart) ─────────────────────
/** #13 #14 #1: the player's ONE fix on the racing line per frame (lineWindow), taken after the kart moves; on-road, the
 *  standings, the field, the edge pull and the HUD all read it. Was 3–4 full scans a frame plus two distToTrack walks. */
const playerFix: LineFix = newLineFix();
/** #1 #14: on the painted road (the circuit's own half-width, not the default 9 m) or on a shortcut's path. */
let onRoad = true;
/** #7: the drift-start hop. */
const hop = newHop();
let hopY = 0;
/** #6: the shell coming for the player, if any. */
let threat: Threat | null = null;
/** #8: on a shortcut's sand this frame; the callout fires once per run along it. */
let onShortcut = false;
let shortcutSaid = false;
let shortcutRoot: TransformNode | null = null;
/** #3: the best race drawn as a see-through kart, and where it was last frame (for a ghost recorded without yaw). */
let ghostMesh: Mesh | null = null;
let ghostPrev: { x: number; z: number } | null = null;
let ghostKey = '';
/** #12: the variant this race runs ('' standard, 'gp', 'm', 'gp-m'). */
let vKey = '';
/** #9: the course map's frame; its outline is sent with every forced push. */
let frame: MapFrame | null = null;
let mapOutline = '';
let mapCut = '';
/** #17: the HUD gate — a discrete change goes at once, the rest at 10 Hz. */
let hudKey: string | null = null;
let hudSince = 0;
/** #15: the mini-turbo's sparks as one emitter. */
let sparks: SparkEmitter | null = null;
/** #18: the field's tyre and rim paint, shared by every rival (each kept two of its own). */
let rivalShared: { dark: PBRMaterial; rim: PBRMaterial } | null = null;
/** #13: a fix per live shell (they ride the road's height), and one for the chase camera's ground query. */
let shellFix = new WeakMap<Missile, LineFix>();
const camFix: LineFix = newLineFix();
/** #16: per-frame lists, reused. */
type Lane = { dist: number; lateral: number; speed: number };
let laneBuf: Lane[] = [];
let laneEx: Lane[] = [];
let draftBuf: { name: string; dist: number; lane: number }[] = [];
let gapBuf: { name: string; gap: number }[] = [];
let targetBuf: Target[] = [];

/** The player's fix, taken now (after a move, a shove or a teleport). */
function fixPlayer(): LineFix | null {
  if (!circuit || !state) return null;
  return locateNear(circuit.line, state.pos.x, state.pos.z, playerFix);
}
/** #1/#14: on the road by the fix — the distance to the nearest point of the line against the PAINTED half-width (the
 *  same quantity distToTrack measured, without walking the whole path twice a frame). */
function onRoadByFix(f: LineFix, x: number, z: number): boolean {
  return !!circuit && Math.hypot(x - f.point.x, z - f.point.z) <= circuit.halfWidth;
}
/** Drop meshes from the sun's caster list (phone pass): flat or tiny things whose shadow is a hairline. LightRig lists a
 *  new mesh when the scene announces it, and Babylon announces a mesh on the NEXT tick (scene.addMesh → SetImmediate), so
 *  a removal made at build time is undone a tick later: the meshes are remembered and taken off again as they are
 *  announced (castWatch, added after LightRig's own observer, so it runs after it). */
const uncast = new WeakSet<object>();
let castWatch: { remove(): void } | null = null;
function castersOf(ctx: ModeContext): { removeShadowCaster?: (m: Mesh, children?: boolean) => unknown } | undefined {
  return ctx.lights?.shadows as { removeShadowCaster?: (m: Mesh, children?: boolean) => unknown } | undefined;
}
function noCast(ctx: ModeContext, meshes: readonly Mesh[]): void {
  if (!castWatch) {
    const o = ctx.scene.onNewMeshAddedObservable.add((m) => { if (uncast.has(m)) castersOf(ctx)?.removeShadowCaster?.(m as Mesh, false); });
    castWatch = { remove: () => ctx.scene.onNewMeshAddedObservable.remove(o) };
  }
  for (const m of meshes) { uncast.add(m); castersOf(ctx)?.removeShadowCaster?.(m, false); }
}

// IMPROVE (2026-10-06) #11: ONE RANKED BANNER (aeroAcesRules.BannerSlot). The single slot let "CHECKPOINT" and "BUMPED"
// overwrite "FIRED — SWERVE" and "FINAL LAP". info < event < threat < final: a lower message never covers a higher one.
const banner = new BannerSlot();
const say = (t: string, sec = 1.0, prio: BannerPrio = BANNER_PRIO.info): void => { banner.say(t, sec, prio); };

/**
 * The ramps, placed by distance along the racing line — so a ramp is always ON the road, at the road's own height
 * and angle, without anybody placing it by hand per course.
 *
 * A ramp's mesh IS its physics: the box is `run` long and pitched by the same `pitch` KartAir launches with, so the
 * take-off you see is the take-off you get. A 'gap' ramp has nothing beyond the lip, which is what makes the two
 * rooftop gaps a commitment rather than a bump.
 */
function buildRamps(ctx: ModeContext): Mesh[] {
  if (!circuit) return [];
  const half = circuit.halfWidth;
  const mat = VenueKit.paint(ctx.scene, 'kart_ramp', '#3b4150', 0.06, 0.78);
  return circuit.ramps.map((r: KartRamp, i: number) => {
    const at = pointOn(r.dist);
    const pitch = (r.pitch * Math.PI) / 180;
    const m = MeshBuilder.CreateBox(`kart_ramp_${i}`, { width: half * 2, height: 0.22, depth: r.run }, ctx.scene);
    // sit the low end on the road and let the lip rise, so the wedge reads as a launch and not a speed bump
    m.position.set(at.pos.x, at.pos.y + Math.sin(pitch) * r.run * 0.5 + 0.11, at.pos.z);
    m.rotation.set(-pitch, Math.atan2(at.tangent.x, at.tangent.z), 0);
    m.material = mat;
    m.receiveShadows = true;
    return m;
  });
}

/** A point on the racing line by distance along it, falling back to the start before a circuit is picked. */
function pointOn(dist: number): { pos: Vector3; tangent: Vector3 } {
  if (!circuit) return { pos: course.start.at, tangent: new Vector3(0, 0, 1) };
  const line = circuit.line;
  const d = ((dist % line.length) + line.length) % line.length;
  let lo = 0, hi = line.pts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (line.cum[mid] <= d) lo = mid; else hi = mid - 1; }
  const a = line.pts[lo], b = line.pts[(lo + 1) % line.pts.length];
  const seg = (lo + 1 < line.cum.length ? line.cum[lo + 1] : line.length) - line.cum[lo];
  const t = seg > 1e-6 ? (d - line.cum[lo]) / seg : 0;
  const tangent = new Vector3(b.x - a.x, 0, b.z - a.z);
  return {
    pos: new Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t),
    tangent: tangent.length() > 1e-6 ? tangent.normalize() : new Vector3(0, 0, 1),
  };
}

// THE COCKPIT (2026-09-13). The kart was one 1.3×0.5×2.2 box with a second box on top of it called
// `kart_seat`, and the driver had to be perched on the lid of that — which is exactly how it read on screen:
// a body riding on the bodywork. A kart has no lid. It is a flat floor pan a hand's width off the tarmac,
// pods either side of the driver, a nose out front with the pedals on it, and a wheel up at chest height.
// Build that, and the body has somewhere to BE.
//
// Every number below is in the kart's own space, where the tyres put the road at y = −0.36 (KART_GROUND_Y).
const KART_GROUND_Y = -0.36;
/** Root height that puts KART_GROUND_Y on the road slab's top face (0.04 centre + 0.04 half-height). */
const KART_RIDE_Y = 0.08 - KART_GROUND_Y;
/** VIS-RACE: the road slab's top above the line's height (buildRoad: a 0.08 m slab centred 0.04 above it) — where a tyre mark lies. */
const ROAD_TOP = 0.08;
/** Where the driver's hip joint lands: reclined into the pan, 0.28 m off the tarmac, behind the wheel. */
const KART_HIPS = { y: -0.08, z: -0.30 };
/** The wheel, at the height and reach the posed hands MEASURED out to on the live rig. */
const KART_WHEEL = { y: 0.28, z: -0.02, tiltDeg: 22 };

/**
 * KART FACING (2026-10-08, owner: "the model doesn't drive with his hands"): seat the driver in the DRESSED body's cockpit.
 *
 * The pose and the grip were built around the primitive kart's wheel (KART_WHEEL), and that wheel is hidden the moment the Meshy body
 * arrives — the body's own wheel is ~22 cm further forward, taller, and leans the other way (vehicleBody KART_COCKPIT). So the hands
 * held a ring nobody could see. Once the body is on (and the driver seated, in either order): the hidden steering hub moves onto the
 * body's wheel, the driver slides into the bucket far enough for the arms to reach it, and the grip is re-recorded ON that rim. The
 * wheel keeps turning under the hands exactly as before (the hub's child is the same ring), so the steer damping is unchanged.
 */
function fitCockpit(): void {
  const c = bodyCockpit, wheel = steerWheel, hub = steerWheel?.parent as TransformNode | null | undefined;
  if (!c || !wheel || !hub || !driver || !steerGrip) return;
  hub.position.set(0, KART_GROUND_Y + c.wheel.y, c.wheel.z);
  hub.rotation.x = (90 - c.wheel.tiltDeg) * Math.PI / 180;
  driver.root.position.z = c.hipsZ;
  steerGrip.regrip({ radius: c.wheel.radius, clockDeg: c.gripClockDeg });
}

function buildKart(ctx: ModeContext): TransformNode {
  const rig = new TransformNode('kart', ctx.scene);

  // PBR with the environment reined in — these venues light for PBR and a vehicle the camera sits three
  // metres behind takes the sky straight across its flanks otherwise. That is what made it render PINK.
  // #f25f5c is a salmon and it PHOTOGRAPHED as one even on PBR with the IBL down — under this much light a
  // mid-tone red lands pink. A deeper base pigment is what actually reads as a red kart on screen.
  const paint = VenueKit.paint(ctx.scene, 'kart_paint', '#b8302c', 0.08, 0.32);
  // phase 7: the env intensities are the signed-off bases scaled by the mood (vehicleLight), not bare numbers
  paint.environmentIntensity = vehicleEnvFor(VEHICLE_ENV_BASE.paint, course.mood); paint.specularIntensity = 0.8; paint.metallic = 0.2;
  const dark = VenueKit.paint(ctx.scene, 'kart_tyre', '#15181f', 0.05, 0.88);
  dark.environmentIntensity = vehicleEnvFor(VEHICLE_ENV_BASE.dark, course.mood);
  const chrome = VenueKit.paint(ctx.scene, 'kart_chrome', '#b9c0cc', 0.06, 0.22);
  chrome.environmentIntensity = vehicleEnvFor(VEHICLE_ENV_BASE.chrome, course.mood); chrome.metallic = 0.85;

  const box = (name: string, w: number, h: number, d: number, at: [number, number, number], mat = paint): Mesh => {
    const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, ctx.scene);
    m.position.set(at[0], at[1], at[2]);
    m.material = mat;
    m.parent = rig;
    return m;
  };

  // the floor pan IS the kart — a slab you sit ON, not a block you sit on top of
  box('kart_body', 1.02, 0.12, 1.95, [0, KART_GROUND_Y + 0.13, 0]);

  // SIDE PODS, tapered rather than square: a kart's bodywork narrows toward the nose, and that taper is most
  // of what separates a kart silhouette from a shoebox on wheels
  for (const side of [-1, 1]) {
    const pod = taperedPlank(ctx.scene, `kart_pod_${side > 0 ? 'r' : 'l'}`, 1.15, 0.40, 0.22, 0.34);
    pod.rotation.y = Math.PI / 2;                 // run it along Z
    // pods sit ALONGSIDE the driver, centred on the wheelbase — at z −0.72 they bunched at the back axle
    pod.position.set(side * 0.58, KART_GROUND_Y + 0.28, -0.55);
    pod.material = paint;
    pod.parent = rig;
  }

  // NOSE CONE, tapered to a point — the old one was a slab that ended in a wall
  // Kept LOW and SMALL. The first pass used a 0.78 x 0.95 cone standing proud of the pan and it dominated
  // the whole vehicle — a kart's nose is a shin-high wedge, not a prow.
  const nose = taperedSection(ctx.scene, 'kart_nose', 0.72, 0.46, 0.16, 4);
  nose.rotation.z = Math.PI / 4;                  // a diamond section reads as a moulded cone
  nose.scaling.y = 0.30;
  nose.position.set(0, KART_GROUND_Y + 0.14, 1.02);
  nose.material = paint;
  nose.parent = rig;
  // NO SPLITTER. Two attempts at one (a plank, then a lip) both photographed as a white slab floating in
  // front of the kart — at this scale anything ahead of the nose separates from it visually, and a bright
  // trim colour is the first thing the eye goes to. The nose wedge alone reads better than the nose wedge
  // plus a distraction, which is the whole argument for cutting a detail rather than tuning it a third time.

  // PEDALS where the feet MEASURED out to (z 0.44, y −0.28), not where a nose cone happens to be
  for (const side of [-1, 1]) {
    const pedal = box(`kart_pedal_${side > 0 ? 'r' : 'l'}`, 0.16, 0.05, 0.20, [side * 0.20, KART_GROUND_Y + 0.10, 0.46], dark);
    pedal.rotation.x = -18 * Math.PI / 180;
  }

  // a BUCKET seat: a back and two sides, rather than one flat panel behind the driver
  const back = box('kart_seat', 0.56, 0.50, 0.10, [0, KART_HIPS.y + 0.22, KART_HIPS.z - 0.32]);
  back.rotation.x = -14 * Math.PI / 180;
  for (const side of [-1, 1]) {
    const wall = box(`kart_seat_${side > 0 ? 'r' : 'l'}`, 0.09, 0.34, 0.42, [side * 0.28, KART_HIPS.y + 0.12, KART_HIPS.z - 0.14]);
    wall.rotation.z = side * 0.12;
  }

  // the engine on the right hip, with a real exhaust rather than a bare block
  box('kart_engine', 0.32, 0.38, 0.44, [0.52, KART_GROUND_Y + 0.32, -0.86], dark);
  const pipe = MeshBuilder.CreateCylinder('kart_exhaust', { diameter: 0.09, height: 0.72, tessellation: 10 }, ctx.scene);
  pipe.rotation.set(Math.PI / 2, 0.25, 0);
  pipe.position.set(0.6, KART_GROUND_Y + 0.46, -1.12);
  pipe.material = chrome;
  pipe.parent = rig;

  // a ROLL HOOP behind the seat: the tallest thing on the kart and the part that reads at distance
  const hoop = MeshBuilder.CreateTorus('kart_hoop', { diameter: 0.56, thickness: 0.05, tessellation: 14 }, ctx.scene);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.set(0, KART_HIPS.y + 0.34, KART_HIPS.z - 0.46);
  hoop.material = chrome;
  hoop.parent = rig;

  // the wheel, and the column running down from it to the pan
  const col = MeshBuilder.CreateCylinder('kart_column', { diameter: 0.055, height: 0.46, tessellation: 8 }, ctx.scene);
  col.position.set(0, KART_WHEEL.y - 0.20, KART_WHEEL.z + 0.10);
  col.rotation.x = KART_WHEEL.tiltDeg * Math.PI / 180;
  col.material = chrome;
  col.parent = rig;
  // the tilt lives on a HUB and the ring is its child, so the ring's own rotation.y spins it about the column
  // rather than about world up — Babylon composes Y·X·Z, so a y on the tilted mesh itself would not
  const hub = new TransformNode('kart_wheel_hub', ctx.scene);
  hub.position.set(0, KART_WHEEL.y, KART_WHEEL.z);
  hub.rotation.x = (90 - KART_WHEEL.tiltDeg) * Math.PI / 180;
  hub.parent = rig;
  const wheel = MeshBuilder.CreateTorus('kart_wheel_steer', { diameter: WHEEL_RADIUS * 2, thickness: 0.042, tessellation: 18 }, ctx.scene);
  wheel.material = dark;
  wheel.parent = hub;
  steerWheel = wheel;

  // tyres: fronts narrow, rears fat, all four ON the road — and each with a RIM, because a bare cylinder
  // reads as a disc and a disc at speed reads as nothing at all. Phase 9 keeps a handle on each: they spin
  // at road speed, the fronts yaw with the applied steer, and their y counters the body's suspension bob.
  kartWheels = [];
  for (const [i, [x, z, dia, wide]] of ([
    [-0.60, 0.74, 0.56, 0.20], [0.60, 0.74, 0.56, 0.20],
    [-0.66, -0.74, 0.64, 0.30], [0.66, -0.74, 0.64, 0.30],
  ] as const).entries()) {
    const w = roadWheel(ctx.scene, `kart_wheel_${i}`, dia, wide, dark, chrome);
    w.position.set(x, KART_GROUND_Y + dia / 2, z);
    w.parent = rig;
    kartWheels.push({ mesh: w, front: z > 0, radius: dia / 2, baseY: KART_GROUND_Y + dia / 2 });
  }
  return rig;
}

/**
 * IMPROVE (2026-10-06) #3: THE GHOST KART — your best race on this course, as a see-through kart on the road beside you.
 * One merged mesh in the rival's silhouette (pan, pods, nose, seat, four tyres), named '__' so it never casts, never
 * picked, and only drawn while the best race was still running at this clock time.
 */
function buildGhostKart(ctx: ModeContext): Mesh {
  const parts: Mesh[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number): void => {
    const b = MeshBuilder.CreateBox('__kart_ghost_part', { width: w, height: h, depth: d }, ctx.scene);
    b.position.set(x, y, z); parts.push(b);
  };
  box(1.08, 0.14, 2.0, 0, KART_GROUND_Y + 0.13, 0);
  box(0.2, 0.34, 1.15, -0.62, KART_GROUND_Y + 0.30, -0.18);
  box(0.2, 0.34, 1.15, 0.62, KART_GROUND_Y + 0.30, -0.18);
  box(0.8, 0.18, 0.66, 0, KART_GROUND_Y + 0.20, 0.92);
  box(0.6, 0.52, 0.12, 0, KART_HIPS.y + 0.22, KART_HIPS.z - 0.32);
  for (const [x, z, dia, wide] of [[-0.60, 0.74, 0.56, 0.20], [0.60, 0.74, 0.56, 0.20], [-0.66, -0.74, 0.64, 0.30], [0.66, -0.74, 0.64, 0.30]] as const) {
    const t = MeshBuilder.CreateCylinder('__kart_ghost_part', { diameter: dia, height: wide, tessellation: 12 }, ctx.scene);
    t.rotation.z = Math.PI / 2; t.position.set(x, KART_GROUND_Y + dia / 2, z); parts.push(t);
  }
  const m = Mesh.MergeMeshes(parts, true, true) ?? parts[0];
  m.name = '__kart_ghost';
  const mat = VenueKit.paint(ctx.scene, 'kart_ghost_mat', '#7dd3fc', 0.7, 0.5);
  mat.alpha = 0.32;
  m.material = mat; m.isPickable = false; m.setEnabled(false);
  return m;
}

/**
 * A rival's kart: the player's silhouette, simplified and tinted.
 *
 * Deliberately the SAME shape rather than a different one — a field of visibly cheaper cars reads as
 * placeholder art, and the pan/pods/wheels are six boxes either way. What it does not get is a driver: five
 * more skinned humanoids on screen is the frame budget spent on bodies nobody looks at, and the rule the
 * owner set is that every body MOVES WELL, which a second-tier rig would not.
 */
function buildRivalKart(ctx: ModeContext, name: string, tint: string): TransformNode {
  const rig = new TransformNode(`rival_${name}`, ctx.scene);
  const paint = VenueKit.paint(ctx.scene, `rival_paint_${name}`, tint, 0.1, 0.45);
  paint.environmentIntensity = vehicleEnvFor(VEHICLE_ENV_BASE.paint, course.mood);
  // IMPROVE (2026-10-06) #18: the tyre and rim paint are untinted, so the whole field shares one of each (it built two
  // per rival); only the body colour is the rival's own
  if (!rivalShared) {
    const dark = VenueKit.paint(ctx.scene, 'rival_tyre', '#15181f', 0.05, 0.92);
    dark.environmentIntensity = vehicleEnvFor(VEHICLE_ENV_BASE.dark, course.mood);
    // phase 9: rims too — the wheels spin now, and a bare drum would spin invisibly
    const rim = VenueKit.paint(ctx.scene, 'rival_rim', '#8b93a1', 0.06, 0.3);
    rim.environmentIntensity = vehicleEnvFor(VEHICLE_ENV_BASE.chrome, course.mood); rim.metallic = 0.7;
    rivalShared = { dark, rim };
  }
  const { dark, rim: rimM } = rivalShared;
  const box = (n: string, w: number, h: number, d: number, at: [number, number, number], m = paint): void => {
    const b = MeshBuilder.CreateBox(`${n}_${name}`, { width: w, height: h, depth: d }, ctx.scene);
    b.position.set(at[0], at[1], at[2]);
    b.material = m;
    b.parent = rig;
  };
  box('rv_pan', 1.08, 0.14, 2.0, [0, KART_GROUND_Y + 0.13, 0]);
  box('rv_pod_l', 0.2, 0.34, 1.15, [-0.62, KART_GROUND_Y + 0.30, -0.18]);
  box('rv_pod_r', 0.2, 0.34, 1.15, [0.62, KART_GROUND_Y + 0.30, -0.18]);
  box('rv_nose', 0.8, 0.18, 0.66, [0, KART_GROUND_Y + 0.20, 0.92]);
  box('rv_seat', 0.6, 0.52, 0.12, [0, KART_HIPS.y + 0.22, KART_HIPS.z - 0.32]);
  // the same wheels as the player's (phase 9): they spin at the rival's road speed and the fronts steer
  const set: WheelRef[] = [];
  for (const [i, [x, z, dia, wide]] of ([
    [-0.60, 0.74, 0.56, 0.20], [0.60, 0.74, 0.56, 0.20],
    [-0.66, -0.74, 0.64, 0.30], [0.66, -0.74, 0.64, 0.30],
  ] as const).entries()) {
    const w = roadWheel(ctx.scene, `rv_wheel_${i}_${name}`, dia, wide, dark, rimM);
    w.position.set(x, KART_GROUND_Y + dia / 2, z);
    w.parent = rig;
    set.push({ mesh: w, front: z > 0, radius: dia / 2, baseY: KART_GROUND_Y + dia / 2 });
  }
  rivalWheelSets.push(set);
  return rig;
}

/**
 * THE TARMAC, painted rather than tinted (2026-09-13).
 *
 * A flat albedo cannot survive these venues. Measured on the live stadium map: no fog, ACES tone mapping,
 * exposure 1.15 — and a hemispheric at 0.55 in PALE BLUE (#9fb7ff) under a directional at 2.20, about 3.6x of
 * light landing on a 0.16-luminance surface. The venue's own ground gets away with the same lighting because
 * it is a PHOTO with dark pixels in it; a single mid-dark colour has nothing to hold the value down, so the
 * road came out the pale blue-lavender of the sky and the whole course read as a sheet of plastic. Switching
 * StandardMaterial to PBR fixed the kart's paint and did nothing for this, which is how I know it is the flat
 * fill and not the material model.
 *
 * So the road gets a real surface: dark asphalt with tonal variation, a dashed centre line, and — the part
 * that is gameplay and not decoration — SOLID WHITE EDGE LINES at the track boundary. `onTrack()` is what
 * decides whether you keep your grip and your top speed, and until now the line it tests was invisible: you
 * found the edge by losing the car. The texture's u runs across the full 2 x TRACK_HALF_WIDTH, so the painted
 * edge IS the tested edge, the same way the road polyline is the gate polyline.
 */
const ROAD_TEX_PX = 512;

function paintTarmac(scene: ModeContext['scene']): DynamicTexture {
  const tex = new DynamicTexture('kart_tarmac_tex', { width: ROAD_TEX_PX, height: ROAD_TEX_PX }, scene, true);
  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  const S = ROAD_TEX_PX;
  let seed = 7;
  const rnd = (): number => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

  g.fillStyle = '#14171c';                                  // dark, because 3.6x of light is coming
  g.fillRect(0, 0, S, S);
  // aggregate: broad patches first, then speckle. Patches are what stop a surface reading as noise-over-flat.
  for (let i = 0; i < 260; i++) {
    const r = 6 + rnd() * 34;
    g.fillStyle = `rgba(${rnd() < 0.5 ? '44,48,56' : '10,12,15'},${0.10 + rnd() * 0.16})`;
    g.beginPath(); g.arc(rnd() * S, rnd() * S, r, 0, Math.PI * 2); g.fill();
  }
  // speckle in ONE buffer pass: 28k fillRects painted per-frame is what killed an earlier floor (DUNK-VISUAL-POLISH)
  const img = g.getImageData(0, 0, S, S);
  const px = img.data;
  for (let i = 0; i < px.length; i += 4) {
    const n = (rnd() - 0.5) * 26;
    px[i] = Math.max(0, Math.min(255, px[i] + n));
    px[i + 1] = Math.max(0, Math.min(255, px[i + 1] + n));
    px[i + 2] = Math.max(0, Math.min(255, px[i + 2] + n));
  }
  g.putImageData(img, 0, 0);

  // EDGE LINES at the track boundary — u = 0 and u = 1 are the two edges onTrack() tests.
  // phase 7 (contrast against the verge): 0.035 → 0.05 of the width and 0.88 → 0.95 alpha — on the snow
  // and the night grass the 3.5 % line read as a hair; the tested edge must be the first thing the eye finds.
  const edge = Math.round(S * 0.05);
  g.fillStyle = 'rgba(232,236,242,0.95)';
  g.fillRect(0, 0, edge, S);
  g.fillRect(S - edge, 0, edge, S);
  // and the dashed centre line, which is what gives the road SPEED at 26 m/s
  g.fillStyle = 'rgba(226,214,150,0.72)';
  const dash = Math.round(S * 0.17), gap = Math.round(S * 0.13), w = Math.round(S * 0.018);
  for (let y = 0; y < S; y += dash + gap) g.fillRect(S / 2 - w / 2, y, w, dash);

  tex.update(false);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;    // across the road: one span, never tiled, or the edge lines repeat
  tex.wrapV = Texture.WRAP_ADDRESSMODE;     // along the road: tiles with the segment's length
  tex.anisotropicFilteringLevel = 8;
  return tex;
}

/**
 * The road: slabs along the RACING LINE, so what you SEE is still exactly what onTrack() tests.
 *
 * It used to be a slab per gate-to-gate leg, which was the same thing when the gates WERE the shape. On a derived
 * course they are lap logic ~110 m apart, and a polyline through them cuts the inside of every corner — the road
 * would have been painted across the apex of the pier hairpin while onTrack() measured the curve, so the tested
 * edge and the painted edge would have disagreed by metres. That disagreement is the one thing this function's
 * previous comment promised would never happen, so the road now walks `course.path`.
 *
 * SEGMENT LENGTH is a draw-call trade, and it is settled by merging: ~14 m chords give a corner enough facets to
 * read as a curve, which is ~75 slabs a lap against the old ~10, and MergeMeshes folds them into a single mesh
 * afterwards so the geometry is exact and the scene still sees one road.
 */
const ROAD_SEG_M = 14;

function roadPath(): Vector3[] {
  const path = course.path;
  if (path && path.length > 1) return [...path];
  return [course.start.at, ...course.gates.map((g) => g.at)];
}

function buildRoad(ctx: ModeContext): Mesh[] {
  roadTex = paintTarmac(ctx.scene);
  const tarmac = new PBRMaterial('kart_tarmac', ctx.scene);
  tarmac.albedoTexture = roadTex;
  tarmac.albedoColor = Color3.White();
  tarmac.metallic = 0;
  tarmac.roughness = 0.92;
  // the venue's IBL is tuned for its own props; a road is 300 m of it, and at full strength the sky's colour
  // is exactly what was washing the tarmac out
  tarmac.environmentIntensity = 0.35;
  tarmac.specularIntensity = 0.22;

  const half = circuit?.halfWidth ?? TRACK_HALF_WIDTH;
  const path = roadPath();
  const n = path.length;

  // walk the line, emitting a slab every ~ROAD_SEG_M of it
  const slabs: Mesh[] = [];
  const last = course.loop ? n : n - 1;
  let i = 0;
  while (i < last) {
    const a = path[i % n];
    let j = i + 1, run = 0;
    while (j <= last && run < ROAD_SEG_M) {
      const p0 = path[(j - 1) % n], p1 = path[j % n];
      run += Math.hypot(p1.x - p0.x, p1.z - p0.z);
      if (run >= ROAD_SEG_M) break;
      j++;
    }
    const b = path[Math.min(j, last) % n];
    const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y;
    const flat = Math.hypot(dx, dz);
    if (flat < 0.4) { i = j; continue; }
    const len = Math.hypot(flat, dy);

    // the tiling is baked into each slab's UVs at creation, so a long chord and a short one carry the same SIZE
    // of dash rather than the same NUMBER of them. Scaling the shared texture would make every slab agree, which
    // is the wrong thing to agree about.
    const tiles = Math.max(1, Math.round(len / (half * 2)));
    const faceUV = Array.from({ length: 6 }, () => new Vector4(0, 0, 1, tiles));
    // '__' (phone pass): the slabs are merged into one mesh below; named so, they never enter the caster list (they were
    // ~65 stale entries a course), and the merged road below takes the '__' name of its first slab — a road casts nothing
    const slab = MeshBuilder.CreateBox(`__kart_road_${i}`, {
      width: half * 2, height: 0.08, depth: len, faceUV, wrap: true,
    }, ctx.scene);
    slab.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.04, (a.z + b.z) / 2);
    // yaw along the chord, then pitch onto the slope — Babylon applies rotation as YXZ, which is the order a road
    // needs. Without the pitch, ALPINE DESCENT's 96 m drop would be a staircase of level slabs.
    slab.rotation.set(-Math.atan2(dy, flat), Math.atan2(dx, dz), 0);
    slab.material = tarmac;
    slabs.push(slab);
    i = j;
  }

  const merged = slabs.length > 1 ? Mesh.MergeMeshes(slabs, true, true, undefined, false, true) : slabs[0] ?? null;
  if (!merged) return [];
  merged.name = 'kart_road';
  merged.material = tarmac;
  merged.receiveShadows = true;
  merged.isPickable = false;
  asphaltRoad(ctx.scene, merged, half);   // w3-atmos: the aggregate's relief and roughness over the paint
  markWetGloss(tarmac);                    // w3-atmos: a soaked road reflects (WeatherFx lifts these with the wetness)
  return [merged];
}

/** A bright slab across the road at each checkpoint, dim once taken. */
function buildMarks(ctx: ModeContext): Mesh[] {
  return course.gates.map((gate, i) => {
    const m = MeshBuilder.CreateBox(`kart_mark_${i}`, { width: (circuit?.halfWidth ?? TRACK_HALF_WIDTH) * 2, height: 0.12, depth: 0.7 }, ctx.scene);
    m.position.set(gate.at.x, gate.at.y + 0.1, gate.at.z);
    m.rotation.y = Math.atan2(gate.through.x, gate.through.z);
    m.material = VenueKit.paint(ctx.scene, `kart_markMat_${i}`, '#2a2f38', 0.05, 0.8);
    return m;
  });
}

function tintMarks(): void {
  marks.forEach((m, i) => {
    const mat = m.material as PBRMaterial | null;
    if (!mat) return;
    const next = i === race.next;
    // the NEXT gate glows and the rest go dark — on PBR that is albedo plus a real emissive lift, which is
    // what makes "which gate am I chasing" readable down a 150 m straight
    mat.albedoColor = Color3.FromHexString(next ? '#ffd75e' : '#3a4150');
    mat.emissiveColor = Color3.FromHexString(next ? '#ffd75e' : '#000000').scale(next ? 0.55 : 0);
  });
}

/** The nearest racer AHEAD of `dist` within range, for a homing shell. */
function targetAhead(owner: number, dist: number): number | null {
  let best: number | null = null, bestGap = Infinity;
  const consider = (id: number, d: number) => { const gap = d - dist; if (id !== owner && gap > 2 && gap < 160 && gap < bestGap) { best = id; bestGap = gap; } };
  consider(PLAYER_ID, playerDist);
  rivals.forEach((r, i) => consider(i + 1, r.dist));
  return best;
}
function racerPos(id: number): Vector3 | null {
  if (id === PLAYER_ID) return state ? state.pos.add(new Vector3(0, 0.6, 0)) : null;
  const k = rivalKarts[id - 1];
  return k ? k.position.add(new Vector3(0, 0.4, 0)) : null;
}
function fireItem(ctx: ModeContext): void {
  if (!state || S.done) return;
  if (!S.held) { refuse(ctx, 'NO ITEM — DRIVE THROUGH A BALLOON'); return; }
  if (S.spinT > 0) { refuse(ctx, 'SPINNING'); return; }
  const fwd = new Vector3(Math.sin(state.heading), 0, Math.cos(state.heading));
  const out = useItem(S.held, PLAYER_ID, state.pos.add(new Vector3(0, 0.6, 0)), fwd, fwd.scale(-1), targetAhead(PLAYER_ID, playerDist));
  missiles.push(...out.missiles); mines.push(...out.mines);
  if (out.boostSec) { S.zipT = Math.max(S.zipT, out.boostSec); SoundKit.play('whoosh', { pitch: 1.2, volume: 0.6 }); ctx.feel.impact(0.3); say('ZIP!', 0.6); }
  if (out.shieldSec) { S.shieldT = out.shieldSec; SoundKit.play('powerUp', { pitch: 1.1, volume: 0.5 }); say('SHIELD UP', 0.7); }
  if (out.missiles.length) { SoundKit.play('whoosh', { pitch: 0.8, volume: 0.6 }); say(out.missiles.length > 1 ? 'TRIPLE SHELL' : out.missiles[0].homing ? 'HOMING SHELL' : 'SHELL', 0.6); }
  if (out.mines.length) { SoundKit.play('uiTick', { pitch: 0.7, volume: 0.5 }); say(out.mines.length > 1 ? 'MINES DROPPED' : 'MINE DROPPED', 0.6); }
  S.events.fired++; console.info(`[RACE] fired ${S.held.kind} L${S.held.level}`);
  S.held = null;
}
function hitPlayer(ctx: ModeContext, what: string): void {
  if (!state) return;
  S.spinT = CONTACT.puntSpinSec; state.speed *= 0.4; state.slip = Math.min(MAX_SLIP, state.slip + 0.5);
  S.events.hits++;
  SoundKit.play('impact', { pitch: 0.8, volume: 0.6 }); ctx.juice.shake(0.35, 380); ctx.feel.impact(0.6);
  EffectsKit.burst(ctx.scene, state.pos.clone(), 'sparks', 2);
  ctx.momentum.report({ kind: 'blunder', weight: -12 });
  say(`HIT BY A ${what}`, 1.1, BANNER_PRIO.event); console.info(`[RACE] hit by ${what}`);
}
function hitRival(ctx: ModeContext, i: number, what: string, byPlayer: boolean): void {
  const k = rivalKits[i]; if (!k) return;
  rivalStun[i] = CONTACT.puntSpinSec; rivals[i].speed *= CONTACT.puntedKeep;
  const pos = rivalKarts[i]?.position;
  if (pos) EffectsKit.burst(ctx.scene, pos.clone(), 'sparks', 2);
  if (byPlayer) {
    SoundKit.play('crowdCheer', { volume: 0.4 }); ctx.feel.impact(0.35);
    ctx.momentum.report({ kind: 'big_make', weight: 10 }); boost.earn('trickSmall');
    say(`${what} — ${rivals[i].name}`, 1);
  }
  console.info(`[RACE] ${rivals[i].name} ${what.toLowerCase()}${byPlayer ? ' by you' : ''}`);
}
/** One frame of the field: intent, pace, stun, items, placement, then contact with the player. */
/** The speed the road lets the kart hold at a distance along it (racing pass phase 6: the field's physics cap). The rival
 *  line is built through the circuit's own points, so a rival's distance IS a circuit distance. */
function holdAtRoad(dist: number): number {
  if (!circuit) return Infinity;
  const L = circuit.line.length;
  return holdableSpeed(cornerRadiusAt(circuit.line, ((dist % L) + L) % L), kartSpec.grip);
}

function tickField(ctx: ModeContext, dt: number): void {
  if (!state || !line || !kart) return;
  const lapLen = line.lapLength;
  // IMPROVE #13: the player's fix of this frame (update() took it after the kart moved), not a fresh full scan
  const pLat = circuit ? playerFix.lateral : 0;
  const halfW = circuit ? circuit.halfWidth : TRACK_HALF_WIDTH;
  const player = { dist: playerDist, lateral: pLat, speed: state.speed };
  // IMPROVE #16: the field's lanes in one reused list (it was rebuilt every frame, and filtered again per rival)
  const others = fillLanes();
  for (const [i, r] of rivals.entries()) {
    const k = rivalKits[i];
    const before = r.dist;
    k.shieldT = Math.max(0, k.shieldT - dt); k.zipT = Math.max(0, k.zipT - dt);
    // INTENT: the lane the personality wants (a blocker crosses in front of you, a bumper leans on you, a clean one steps round a slower car)
    if (rivalStun[i] <= 0) r.lane = steerLane({ lane: r.lane, dist: r.dist, speed: r.speed, personality: personalityFor(i), home: rivalHome[i] }, player, lanesExcept(others, i), halfW, lapLen, dt);
    const drv = rivalDrive[i];
    if (circuit && drv) {
      // THE FIELD DRIVES (10-phase pass, phase 5): the pace brain (rivalPace — the same maths stepRival
      // always ran) sets the TARGET; the pursuit driver steers the player's own stepKart to it, and the
      // distance is measured back off the road. A stunned rival LIMPS (a fifth of its pace) instead of
      // the pacer's dist-damping, which a driven kart cannot fake.
      const want = rivalPace(r, line, playerDist, { topSpeed: kartSpec.vMax * (k.zipT > 0 ? 1.3 : 1), holdAt: holdAtRoad }, race.time);
      if (rivalStun[i] > 0) rivalStun[i] = Math.max(0, rivalStun[i] - dt);
      stepKartDrive(drv, r, circuit.line, rivalStun[i] > 0 ? want * 0.2 : want, dt, kartSpec, circuit.halfWidth);
    } else {
      stepRival(r, line, dt, playerDist, { topSpeed: kartSpec.vMax * (k.zipT > 0 ? 1.3 : 1), holdAt: holdAtRoad }, race.time);
      if (rivalStun[i] > 0) { rivalStun[i] = Math.max(0, rivalStun[i] - dt); r.dist = before + (r.dist - before) * 0.25; r.speed *= 0.97; }
    }
    // a rival crossing an item row picks up an item, and uses it when it makes sense
    const inLap = ((r.dist % lapLen) + lapLen) % lapLen;
    const lap = Math.floor(r.dist / lapLen);
    if (lap !== k.lap) { k.lap = lap; k.nextRow = 0; }
    if (k.nextRow < rowDists.length && inLap >= rowDists[k.nextRow]) {
      k.nextRow++;
      // IMPROVE #5: a rival's balloon is drawn by ITS place, the way the player's is (it was uniform: a leading rival
      // was as likely to draw a shell as the one in last)
      if (!k.item && Math.random() < 0.6) { k.item = { kind: weightedItemKind(racerPlace(r.dist, playerDist, rivals, i), rivals.length + 1, Math.random) as ItemKind, level: Math.random() < 0.3 ? 2 : 1 }; k.itemAt = race.time; }
    }
    const rk = rivalKarts[i];
    if (k.item && rk && race.time - k.itemAt > 1.2 && rivalStun[i] <= 0) {
      const gapToPlayer = playerDist - r.dist;
      const heading = rk.rotation.y;
      const aim = new Vector3(Math.sin(heading), 0, Math.cos(heading));
      let use = false;
      if (k.item.kind === 'missile') use = gapToPlayer > 8 && gapToPlayer < 120 && Math.random() < dt * 0.6 * tier.edge * 2;
      else if (k.item.kind === 'mine') use = gapToPlayer < -6 && gapToPlayer > -80 && Math.random() < dt * 0.5;
      else use = Math.random() < dt * 0.35;
      if (use) {
        const out = useItem(k.item, i + 1, rk.position.add(new Vector3(0, 0.6, 0)), aim, aim.scale(-1), targetAhead(i + 1, r.dist));
        missiles.push(...out.missiles); mines.push(...out.mines);
        if (out.boostSec) k.zipT = out.boostSec;
        if (out.shieldSec) k.shieldT = out.shieldSec;
        if (out.missiles.length && gapToPlayer > 0 && gapToPlayer < 120) say(`${r.name} FIRED — HOP OR SWERVE`, 0.9, BANNER_PRIO.threat);
        k.item = null;
      }
    }
    if (rk) {
      if (circuit && drv) {
        // the pose comes from the STATE: the nose is the model's heading, so a rival's drift is real
        const st = drv.state;
        // IMPROVE #13: the road height off the driver's own fix of this frame, not a third full scan
        rk.position.set(st.pos.x, (drv.fix ? surfaceFromFix(drv.fix, circuit.halfWidth) : circuit.surfaceAt(st.pos.x, st.pos.z)) + KART_RIDE_Y, st.pos.z);
        rk.rotation.y = st.heading + (rivalStun[i] > 0 ? rivalStun[i] * 11 : 0);
      } else {
        const at = rivalPlacement(r, line);
        rk.position.set(at.pos.x, at.pos.y + KART_RIDE_Y, at.pos.z);
        rk.rotation.y = at.heading + (rivalStun[i] > 0 ? rivalStun[i] * 11 : 0);
      }
      pickups?.shield(i + 1, rk, k.shieldT > 0);
      // phase 9: the rivals' wheels do what the player's do — spin at their own road speed, fronts
      // steering. A driven rival's steer comes off its KartState; the legacy path reads its turn rate.
      // IMPROVE #19: a rival whose body has arrived has no primitive wheels left (#18 disposed them) — nothing to turn
      const ws = rivalWheelSets[i];
      if (ws && ws.length) {
        rivalWheelDist[i] += (drv ? drv.state.speed : r.speed) * dt;
        let steer = 0;
        if (drv) steer = drv.state.steerAt;
        else {
          const turn = dt > 0 ? wrapPi(rk.rotation.y - rivalLastHeading[i]) / dt : 0;
          rivalSteerSm[i] += (rivalSteer(turn) - rivalSteerSm[i]) * Math.min(1, 6 * dt);
          steer = rivalSteerSm[i];
        }
        rivalLastHeading[i] = rk.rotation.y;
        for (const w of ws) {
          w.mesh.rotation.x = wheelAngle(rivalWheelDist[i], w.radius);
          if (w.front) w.mesh.rotation.y = frontWheelAngle(steer);
        }
      }
    }
  }
  // CONTACT: a side bump shoves both; closing fast (or with the boost lit) punts the car in front
  const rposes = fillLanes();   // IMPROVE #16: refreshed after the field moved, same buffer
  if (!S.air.airborne && race.time > 3 && state.speed > 4) {   // not off the grid: the field launches through the player's spot in the first seconds
    const right = new Vector3(Math.cos(state.heading), 0, -Math.sin(state.heading));
    for (const ev of resolveContact({ ...player, boosting: boost.k > 0.35 || S.zipT > 0 }, rposes, lapLen, rivalCool, dt, rivalTouch)) {
      const r = rivals[ev.i];
      const rdrv = rivalDrive[ev.i];
      state.pos.addInPlace(right.scale(ev.playerShove)); r.lane += ev.rivalShove;
      // a bump is physical for a DRIVEN rival too: shove the kart itself (the lane intent moves with it, so it
      // does not steer back into the hit), and the speed cost lands on the model, not a number it overwrites
      if (rdrv) { rdrv.state.pos.addInPlace(right.scale(ev.rivalShove)); }
      const cutRival = (keep: number) => { r.speed *= keep; if (rdrv) rdrv.state.speed *= keep; };
      if (ev.kind === 'punt') { state.speed *= ev.playerKeep; hitRival(ctx, ev.i, 'PUNTED', true); S.events.punts++; ctx.juice.scorePop(kart.position.add(new Vector3(0, 1.6, 0)), 'PUNT!', '#fbbf24'); }
      else if (ev.kind === 'punted') { cutRival(ev.rivalKeep); if (S.shieldT > 0) { say('SHIELD HELD', 0.5, BANNER_PRIO.event); } else { hitPlayer(ctx, `${r.name} PUNT`); S.events.punted++; } }
      else { state.speed *= ev.playerKeep; cutRival(ev.rivalKeep); S.events.bumps++; SoundKit.play('thud', { pitch: 1.1, volume: 0.45 }); ctx.juice.shake(0.08, 110); ctx.feel.impact(0.2); EffectsKit.burst(ctx.scene, state.pos.add(right.scale(-ev.playerShove)), 'sparks'); say(`BUMPED ${r.name}`, 0.5); console.info(`[RACE] bump ${r.name}`); }
    }
    for (const i of nearMisses(player, rposes, lapLen, rivalAlongside)) { S.events.nearMisses++; boost.earn('nearMiss'); ctx.juice.callout('CLOSE PASS', '#86efac', 420); SoundKit.play('swish', { pitch: 1.4, volume: 0.35 }); console.info(`[RACE] near miss ${rivals[i].name}`); }
    // SLIPSTREAM (racing pass phase 7, racing/Slipstream): tuck in behind a rival, in its lane, and the wake charges; hold it
    // ~1 s and you are slung past. The rival AHEAD becomes a resource, not only an obstacle — Mario Kart's draft.
    for (let j = 0; j < rivals.length; j++) { const d = draftBuf[j] ??= { name: '', dist: 0, lane: 0 }; d.name = rivals[j].name; d.dist = rivals[j].dist; d.lane = rivals[j].lane; }
    draftBuf.length = rivals.length;
    const tow = stepDraft(S.draft, { dist: playerDist, lane: player.lateral, speed: state.speed }, draftBuf, lapLen, dt);
    if (tow.towing && !S.draftSaid && tow.state.charge > 0.35) { S.draftSaid = true; ctx.juice.callout('SLIPSTREAM', '#a5f3fc', 500); SoundKit.play('whoosh', { pitch: 0.8, volume: 0.25 }); }
    if (!tow.towing) S.draftSaid = false;
    if (tow.event === 'slingshot') {
      S.zipT = Math.max(S.zipT, DRAFT.burstSec); S.events.slingshots++; S.draftSaid = false;
      say(`SLINGSHOT — PAST ${tow.from}`, 0.9, BANNER_PRIO.event); SoundKit.play('whoosh', { pitch: 1.5, volume: 0.55 }); ctx.juice.flash('#22d3ee', 50);
      console.info(`[RACE] slingshot ${tow.from}`);
    }
    S.draft = tow.state;
  }
  // ITEMS: balloons taken, shells and mines on the road
  stepBalloons(balloons, dt);
  for (const b of balloonsHit(balloons, prevPos, state.pos, 2.4)) {
    b.respawn = 3;
    const before = S.held;
    // ITEM WEIGHTING BY PLACE (gap 12): the kind is drawn at collection, weighted by where you sit — the
    // leader meets shield/mine, the back meets missile/boost. The balloon's grid colour is gone.
    const kind = weightedItemKind(playerPosition(playerDist, rivals), rivals.length + 1, Math.random);
    S.held = collectBalloon(S.held, kind); S.events.picked++;
    SoundKit.play('powerUp', { pitch: 1 + S.held.level * 0.12, volume: 0.55 });
    EffectsKit.burst(ctx.scene, b.pos.clone(), 'confetti'); ctx.feel.impact(0.15);
    say(before && before.kind === kind ? `${ITEM_LABEL[kind] === 'MISSILE' ? 'SHELL' : ITEM_LABEL[kind]} LEVEL ${S.held.level}` : (ITEM_LABEL[kind] === 'MISSILE' ? 'SHELL' : ITEM_LABEL[kind]), 0.8);
    console.info(`[RACE] picked ${kind}`);
  }
  // IMPROVE #16: the targets are one reused list whose positions are written in place (it was a fresh array, a fresh
  // Vector3 per racer and a spread of every shell and mine per target, every frame)
  const targets = fillTargets();
  // whose projectile is about to land: the items core reports hits by target only, so read the owners before the step
  const ownedNear = (list: readonly { owner: number; pos: Vector3 }[], p: Vector3): boolean => { for (const m of list) if (m.owner === PLAYER_ID && Vector3.Distance(m.pos, p) < 9) return true; return false; };
  const byPlayer = new Map<number, boolean>(); for (const t of targets) byPlayer.set(t.id, ownedNear(missiles, t.pos) || ownedNear(mines, t.pos));
  const mres = stepMissiles(missiles, targets, dt);
  // a shell runs on the road, not into the sky: pin it to the surface after the step (IMPROVE #13: off its own windowed
  // fix — this was a full scan of the lap per shell per frame)
  for (const m of missiles) {
    m.dir.y = 0;
    if (!circuit) continue;
    let f = shellFix.get(m); if (!f) { f = newLineFix(); shellFix.set(m, f); }
    m.pos.y = surfaceFromFix(locateNear(circuit.line, m.pos.x, m.pos.z, f), circuit.halfWidth) + 0.6;
  }
  const nres = stepMines(mines, targets, dt);
  for (const id of [...mres.hit, ...nres.hit]) {
    if (id === PLAYER_ID) hitPlayer(ctx, mres.hit.includes(id) ? 'SHELL' : 'MINE');
    else hitRival(ctx, id - 1, mres.hit.includes(id) ? 'SHELLED' : 'MINED', byPlayer.get(id) ?? false);
  }
  for (const id of [...mres.absorbed, ...nres.absorbed]) {
    const p = racerPos(id); if (p) EffectsKit.burst(ctx.scene, p.clone(), 'glitch');
    if (id === PLAYER_ID) { SoundKit.play('clang', { volume: 0.5 }); say('SHIELD BLOCKED IT', 0.8, BANNER_PRIO.event); }
  }
  for (const m of mres.spent) if (m.life <= 0) EffectsKit.burst(ctx.scene, m.pos.clone(), 'sparks');
  pickups?.update(dt, balloons, [], missiles, mines);
  pickups?.shield(PLAYER_ID, kart, S.shieldT > 0);
  // IMPROVE #6: the shell coming for the player — homing on them, or a straight one whose line passes close — for the
  // HUD's warning (aeroAcesRules.incomingThreat: the same maths the plane's missile warning runs)
  threat = S.done ? null : incomingThreat(missiles, PLAYER_ID, state.pos, state.heading, state.speed);
}

/** IMPROVE #16: every rival's (dist, lane, speed) in the reused list. */
function fillLanes(): Lane[] {
  for (let j = 0; j < rivals.length; j++) { const o = laneBuf[j] ??= { dist: 0, lateral: 0, speed: 0 }; o.dist = rivals[j].dist; o.lateral = rivals[j].lane; o.speed = rivals[j].speed; }
  laneBuf.length = rivals.length;
  return laneBuf;
}
/** The field without rival `i`, in a second reused list (steerLane reads the others, never itself). */
function lanesExcept(all: readonly Lane[], i: number): Lane[] {
  laneEx.length = 0;
  for (let j = 0; j < all.length; j++) if (j !== i) laneEx.push(all[j]);
  return laneEx;
}
/** The item targets, written in place. A HOPPING player's hit point is lifted clear (#7): a shell or a mine under the
 *  wheels passes under them. */
function fillTargets(): Target[] {
  const n = rivals.length + 1;
  for (let j = 0; j < n; j++) targetBuf[j] ??= { id: j, pos: new Vector3(), protected: false };
  targetBuf.length = n;
  const me = targetBuf[0];
  me.id = PLAYER_ID; me.protected = S.shieldT > 0;
  if (state) me.pos.set(state.pos.x, state.pos.y + 0.6 + (hopClear(hop) ? HOP.clearLift : 0), state.pos.z);
  for (let i = 0; i < rivals.length; i++) {
    const t = targetBuf[i + 1], k = rivalKarts[i];
    t.id = i + 1; t.protected = rivalKits[i].shieldT > 0;
    if (k) t.pos.set(k.position.x, k.position.y + 0.4, k.position.z); else t.pos.set(0, -999, 0);
  }
  return targetBuf;
}
/** The boost pill's discrete states — the meter's level rides the 10 Hz tick. */
function boostKey(): string { const h = boost.hud(); return `${h.boosting}${h.boostFull}${h.boostDenied}`; }
function pushHud(ctx: ModeContext, dt = 0, force = false): void {
  if (!state) return;
  const place = rivals.length ? playerPosition(playerDist, rivals) : 0;
  const item = S.held ? `${S.held.kind === 'missile' ? 'SHELL' : ITEM_LABEL[S.held.kind]}${S.held.level > 1 ? ` L${S.held.level}` : ''}` : '';
  const start = S.start.go ? '' : beatLabel(S.start.beat);
  const off = !(S.air.airborne || onRoad);
  const threatWords = kartThreatWords(threat);
  // IMPROVE #17: everything a player reads as an EVENT is in the key and goes the frame it changes; the clock, speed,
  // gaps, drift %, draft, the delta and the map ride a 10 Hz tick (pushHud ran every frame: a React setState per frame)
  const key = `${race.lap}|${place}|${item}|${banner.text}|${start}|${off}|${state.drifting}|${S.mini.tier}|${threat?.side ?? ''}${hopNow(threat)}|${S.shieldT > 0}|${boostKey()}|${hudSwitch.isBody}`;
  hudSince += dt;
  if (!force && !hudDue(hudKey, key, hudSince)) return;
  hudKey = key; hudSince = 0;
  const { gate, dist } = toNextGate(race, course, state.pos);
  for (let j = 0; j < rivals.length; j++) { const g = gapBuf[j] ??= { name: '', gap: 0 }; g.name = rivals[j].name; g.gap = rivals[j].dist - playerDist; }
  gapBuf.length = rivals.length;
  const hud: Record<string, HudValue> = {
    speed: Math.round(state.speed * 3.6),                 // km/h reads better than m/s on a kart
    ...boost.hud(),
    lap: `${Math.min(race.lap, course.laps)}/${course.laps}`,
    time: race.time.toFixed(1),
    draft: Math.round(S.draft.charge * 100),   // SLIPSTREAM (phase 7): the wake's charge, 0–100
    mini: S.mini.tier,   // MINI-TURBO (phase 8): the spark tier the slide has reached, 0–3
    start,   // THE START: the beat on screen (QA drivers time the rocket off it)
    // THE GAP under the place (phase 5): seconds to the kart ahead, or the lead
    gap: rivals.length ? gapLine(gapBuf, state.speed) : '',
    toGate: Math.round(dist),
    trackCue: off ? trackReturnCue(state.pos, course, race, state.heading) : '',
    drift: state.drifting ? Math.round(driftQuality(state) * 100) : 0,
    pos: rivals.length ? `${ordinal(place)} / ${rivals.length + 1}` : '',
    item,
    itemKind: S.held?.kind ?? '',
    banner: banner.text,
    // only shown once there is a lap to measure against — a delta with no reference is a number pretending to mean something
    delta: bestGhost ? deltaLabel(ghostDelta) : '',
    chasing: bestGhost ? `PB ${(bestGhost.timeMs / 1000).toFixed(1)}s` : '',
    cup: cupLine,
    // IMPROVE #6: the shell coming for you — seconds out and which side, then HOP NOW
    threat: threatWords, threatSide: threat?.side ?? '', threatHop: hopNow(threat),
    shield: S.shieldT > 0 ? Math.ceil(S.shieldT) : 0,
    // GC-13 / phase 10: the words are whoever is riding (rideHud) — a body's on the body, the pad's unchanged
    ...kartHudWords(hudSwitch.isBody, S.start.go),
  };
  // IMPROVE #9: THE MAP — you (with your heading), the field and the next gate on the outline sent at load
  if (frame) {
    const [mx, my] = toMap(frame, state.pos.x, state.pos.z);
    hud.mapMe = `${mx},${my},${Math.round((state.heading * 180) / Math.PI)}`;
    hud.mapField = mapDots(frame, rivalKarts.map((k) => k.position));
    if (gate) { const [gx, gy] = toMap(frame, gate.at.x, gate.at.z); hud.mapRing = `${gx},${gy}`; }
  }
  ctx.setHud(hud);
}

/** GO, and what the start was worth: a ROCKET is a zip of full boost, a BURNOUT a beat of lost drive, NORMAL nothing. */
function startBeat(ctx: ModeContext, outcome: StartOutcome): void {
  SoundKit.play('whistle');
  if (outcome === 'rocket') {
    S.zipT = Math.max(S.zipT, ROCKET_ZIP_SEC); say('ROCKET START!', 1.1, BANNER_PRIO.event);
    SoundKit.play('whoosh', { pitch: 1.4, volume: 0.6 }); ctx.juice.flash('#38bdf8', 80); ctx.feel.impact(0.35);
    if (state) EffectsKit.burst(ctx.scene, state.pos.clone(), 'sparks', 2);
  } else if (outcome === 'burnout') {
    S.burnT = BURNOUT_SEC; say('BURNOUT — TOO EARLY', 1.1, BANNER_PRIO.event);
    SoundKit.play('squeak', { pitch: 0.7, volume: 0.5 }); ctx.juice.shake(0.05, 120);
    if (state) EffectsKit.burst(ctx.scene, state.pos.clone(), 'dust', 2);
    if (state) { const r = rearAxle(state.pos.x, state.pos.z, state.heading, 0.76); stampDecal(ctx.scene, 'tyre', r.x, r.z, state.heading, 1, state.pos.y + ROAD_TOP); }   // VIS-RACE: the rears' burnout, on the grid
  } else say('GO!', 0.8, BANNER_PRIO.event);
  console.info(`[RACE] start ${outcome}`);
}

function finish(ctx: ModeContext): void {
  if (S.done) return;
  S.done = true;
  ctx.camDirector.rearView = false;   // the end card is never framed backwards
  const medal = medalFor(course, race.time, race.finished);
  const place = rivals.length ? playerPosition(playerDist, rivals) : 1;
  // RECORD THE ROUND. Only a finished race counts toward a cup — a DNF is not a result, and letting one score zero
  // would be indistinguishable from never having raced it.
  // IMPROVE #12 (assumption): a GP or a mirrored race is not a round of the season — the cup's table is the standard race,
  // so a variant shows the standings and records nothing
  const cup = cupForCourse(course.id);
  if (cup && race.finished && !vKey) {
    const rows = recordResult({
      courseId: course.id, racerId: 'me', place, finished: true, timeMs: Math.round(race.time * 1000),
    });
    const prog = cupProgress(cup, rows, 'me');
    cupLine = prog.headline;
  } else if (cup) {
    cupLine = cupProgress(cup, loadResults(), 'me').headline;
  }

  // KEEP THE LAP IF IT WAS FASTER. Only a finished race counts: a DNF is not a lap, and a half-recorded ghost would
  // strand a future chase halfway round the course with nothing to compare against.
  const hadGhost = bestGhost;
  if (race.finished && ghostRec) {
    const run = ghostRec.finish(ghostKey, race.time * 1000, kartId);   // IMPROVE #12: per variant (kartGhostKey)
    bestGhost = saveIfFaster(run) ?? bestGhost;
  }
  const beatIt = race.finished && hadGhost != null && bestGhost != null && bestGhost.timeMs < hadGhost.timeMs;
  SoundKit.play(medal === 'none' ? 'miss' : 'score');
  ctx.juice.hitStop(90);
  // VIS-RACE: the flag — confetti over the kart for a podium finish (a win throws two bursts)
  if (race.finished && place <= 3 && kart && !motionPolicy().reduced) {
    const over = kart.position.add(new Vector3(0, 2.4, 0));
    EffectsKit.burst(ctx.scene, over, 'confetti', place === 1 ? 2 : 1.3);
    if (place === 1) EffectsKit.burst(ctx.scene, over.add(new Vector3(0, 0.6, 0)), 'sparks', 1.4, '#fde68a');
  }
  // the result says WHERE you placed as well as the clock's medal, and a race you did not finish says so
  const placeTag = rivals.length ? `${ordinal(place)} · ` : '';
  // A NEW PERSONAL BEST OUTRANKS THE MEDAL on a course you have already golded — the medal stopped being news
  // three laps ago and the record is the reason you went round again.
  say(beatIt ? `NEW BEST — ${race.time.toFixed(1)}s` : !race.finished ? `OUT OF TIME — ${placeTag}DNF` : medal === 'none' ? `${placeTag}FINISHED ${race.time.toFixed(1)}s` : `${placeTag}${medal.toUpperCase()} — ${race.time.toFixed(1)}s`, 2.4, BANNER_PRIO.final);
  ghostMesh?.setEnabled(false);
  pushHud(ctx, 0, true);
  // IMPROVE #4: the score pays the PLACE as well as the clock (kartRules.kartScore) — 1st and 8th on the same time
  // scored the same. The clock's part is unchanged; a DNF still scores nothing.
  const sc = kartScore({ finished: race.finished, place, timeSec: race.time, goldSec: course.gold });
  // RACING PASS phase 9: the outcome is the RACE — 'win' for first over the line, 'complete' for any other finish, 'dnf'
  // when the clock called it. It was `COMPLETE_<MEDAL>` / 'OUT': the host looked for 'win' and so never reported a kart
  // win, a 4th-of-4 finish read as GOLD (the medal is the clock's), and a DNF was headlined "RACE COMPLETE".
  // …and a DNF scores nothing: the score is the clock's (twice gold minus your time), so a kart that never left the grid
  // was paid 1274 when the race was called — within 4 % of a raced DNF (measured, phase 10). Score from nowhere.
  ctx.end(race.finished ? (place === 1 ? 'win' : 'complete') : 'dnf',
    sc.total, {
      seconds: Number(race.time.toFixed(2)), gates: race.passed, place, field: rivals.length + 1, laps: race.lap, medal: ['none', 'bronze', 'silver', 'gold'].indexOf(medal),   // details are numbers: 0 none … 3 gold
      bestDrift: Math.round(S.bestDrift * 100), offRoad: Number(S.offRoadSec.toFixed(1)),
      clockPts: sc.clockPts, placePts: sc.placePts, lapsRaced: course.laps, mirror: circuit?.variant.mirror ? 1 : 0,
    });
}

return {
  modeId: 'velocitykart',
  // A GETTER, read at mount after the course has been picked: a plain value would be evaluated when the mode
  // definition is built, which is before anybody has chosen a map, and every track would be lit for Venice.
  get mood(): ModeDefinition['mood'] { return readCourse('kart').mood; },
  camPreset: 'runner',
  // GC-7. After mood/camPreset, not before: pickerReach's modesById() only recognises a modeId whose next
  // property is mood or camPreset, and flag-first here made the mode invisible to that guard.
  hideRingInPlay: true,
  // VIS-RACE (visual wave 2): the broadcast intro over the grid (it overlaps the 3-2-1, which keeps its clock and its rocket window;
  // a throttle press skips it), and a replay of a BIG overtake — the lead taken, or two places in four seconds — at most twice a
  // race, never in the last stretch. replayBodies: the player's kart first (the shot's subject), then the field.
  intro: 'walkIn',
  replay: true,
  replayBodies: () => (kart ? [kart, ...rivalKarts] : []),

  async load(ctx: ModeContext): Promise<void> {
    // module-scope state outlives a mount: a remount must re-read the preset's fov, not the last run's.
    baseFov = null;
    hudSwitch.reset();   // GC-13: a remount starts on the pad's words until a body plays
    S.done = false; banner.clear(); S.bestDrift = 0; S.offRoadSec = 0; S.graceLeft = null;
    S.input = { steer: 0, throttle: 0, brake: 0, drift: false, fire: false, boostK: 0 };
    S.boostHeld = false; boost = new BoostKit();
    S.held = null; S.shieldT = 0; S.zipT = 0; S.spinT = 0; S.spinKept = 1; S.events = { bumps: 0, punts: 0, punted: 0, nearMisses: 0, fired: 0, hits: 0, picked: 0, slingshots: 0, minis: 0 };
    S.draft = noDraft(); S.draftSaid = false; S.mini = noMini();
    S.start = newStart(); S.burnT = 0; S.wrongT = 0; S.stuckT = 0;
    tyreTrail.reset(); overtake.reset(); goAge = null; replayDue = false;   // VIS-RACE
    missiles = []; mines = []; for (const b of balloons) b.respawn = 0;
    lastPlace = 0; driftCallT = 0; offRoadTick = 0; offRoadSaid = false;   // a remount must not inherit last race's place (it would read as an overtake on frame one)
    // IMPROVE (2026-10-06): the pass's own state starts clean on every mount
    playerFix.i = -1; camFix.i = -1; shellFix = new WeakMap(); onRoad = true; hop.t = 0; hop.cool = 0; hopY = 0; threat = null;
    onShortcut = false; shortcutSaid = false; hudKey = null; hudSince = 0; ghostPrev = null; frame = null; mapOutline = ''; mapCut = '';
    laneBuf = []; laneEx = []; draftBuf = []; gapBuf = []; targetBuf = [];

    // THE MAP AND THE KART ARE BOTH PICKS (2026-09-13). Read once, here, at mount — the world is built from
    // the course and the handling comes from the vehicle, and neither can be swapped under a running scene.
    course = readCourse('kart');
    // IMPROVE #12: a GP (three laps) or a mirrored course is the picked course built as that variant — same venue, same
    // light; its own ghost (kartGhostKey). The splash writes the pick and reloads, like the map.
    const variant = readKartVariant();
    vKey = variantKey(variant);
    circuit = kartCircuitVariant(course.id, variant) ?? kartCircuitById(course.id);
    if (circuit) course = circuit.course; else vKey = '';
    ghostKey = kartGhostKey(course.id, vKey);
    const chosenKart = readKart();
    kartSpec = chosenKart.spec;
    kartId = chosenKart.id;
    race = startRace();

    let dressed: Promise<unknown> | null = null;
    phoneSet?.dispose(); phoneSet = null;   // before the pieces it holds go
    venueRoot = buildCourseVenue(ctx.scene, course);
    worldGround?.dispose(); worldGround = buildWorldGround(ctx.scene, course, WORLD_WALL + 2);   // no void past the road (see buildWorldGround)
    // THE VENUE IS COURT-SIZED AND THE COURSE IS HUNDREDS OF METRES, so the world was a small island near
    // the start and the rest of the lap ran off into nothing (step-0 audit: this mode was one of the two
    // worst frames in the project). Trackside dresses the PATH instead, at whatever scale the course is.
    trackside?.dispose();
    // IMPROVE #8: nothing stands on a shortcut's sand path
    { const c = circuit; trackside = buildTrackside(ctx.scene, course, c && c.shortcuts.length ? (x, z) => clearOfShortcuts(c, x, z, SHORTCUT_CLEAR) : undefined); }
    // THE SKY OVER THE COURSE (phase 6): low-poly puffs in the mood's tint, riding the camera like the dome does
    clouds?.dispose();
    clouds = buildCloudDeck(ctx.scene, {
      span: 1100, yLo: 95, yHi: 170, count: 24, drift: 1.8,
      tint: course.mood === 'nightGame' ? '#39415e' : course.mood === 'goldenHour' ? '#ffe3c2' : course.mood === 'overcast' ? '#dde5ee' : '#f6faff',
    });
    ramps = buildRamps(ctx);
    if (circuit) {
      placedObstacles = placeObstacles(circuit);
      kerbRoot = buildKerbs(ctx.scene, circuit);
      obstacleRoot = buildObstacles(ctx.scene, placedObstacles, circuit.course.id);
      // DETAIL PASS (2026-09-18): chevron boards on the outside of every corner, the start / finish gantry, and the
      // racing kit round the circuit (grandstands, tents, banner towers, flags, barrier walls, light posts)
      detailRoot?.dispose(); detailRoot = new TransformNode(`kart_detail_${circuit.course.id}`, ctx.scene);
      buildChevrons(ctx.scene, circuit).parent = detailRoot; buildGantry(ctx.scene, circuit).parent = detailRoot;
      startLights?.dispose(); startLights = buildStartLights(ctx.scene, circuit.line, circuit.halfWidth, detailRoot);   // VIS-RACE: the countdown's three lamps
      // THE SETTING (owner, 2026-09-18): the mountain courses stand in a real forest on the relief; the night courses
      // read their road by edge lights (the orbit station was a black frame to the render watchdog without them)
      if (course.venue === 'slope') buildForest(ctx.scene, circuit, worldHeightFn(course), course.mood === 'alpine' ? '#2f5a3e' : '#3b6a4a').parent = detailRoot;
      if (course.mood === 'nightGame') {
        buildEdgeLights(ctx.scene, circuit).parent = detailRoot;
        // w3-atmos: the edge strip is a fixture: a pool of clustered lights that follows the kart along it (scene/FixtureLights strips; desktop/high)
        stripOff?.(); const tint = Color3.FromHexString(circuit.course.tint);
        stripOff = addStripSource(ctx.scene, { points: edgeLightsFor(circuit).map(([x, y, z]) => [x, y, z] as const), color: { r: tint.r, g: tint.g, b: tint.b }, follow: () => (state ? state.pos : null) });
      }
      // phase 6: the event (racing kit) PLUS the place it stands in (the venue family's own nature/city band)
      shortcutRoot?.dispose(); shortcutRoot = buildShortcuts(ctx.scene, circuit);   // IMPROVE #8: the sand path(s)
      const key = `kart-${circuit.course.id}${vKey ? `-${vKey}` : ''}`; VENUE_PROP_SETS[key] = [...kartSceneryFor(circuit), ...kartSettingFor(circuit)];
      sceneryGone = false; scenery?.dispose(); scenery = null;
      dressed = mountVenueProps(ctx.scene, key, detailRoot, { snapToGround: true }).then((h) => { if (sceneryGone) h?.dispose(); else scenery = h; });
      // w3-crowds (A9.9): people in the circuit's own grandstands; they hear the overtakes (ctx.momentum) and the finish
      stands?.dispose(); stands = mountModeCrowd(ctx, 'velocitykart', { venue: kartCrowdVenue(kartSceneryFor(circuit), worldHeightFn(course), [course.start.at.x, 3, course.start.at.z]) });
    }
    console.info(`[RACE-VENUE] ${course.id}: ${trackside.count} trackside instances`);
    // RACING WAS THE LAST FAMILY WITH NOBODY WATCHING. The board modes have had Onlookers since it landed;
    // both racing modes had an empty circuit, which reads as a test track rather than an event. The spots
    // come from the course's own geometry (start line + tightest corner) rather than being spread evenly —
    // nobody stands at uniform intervals around a racetrack.
    crowd?.dispose?.();
    crowd = trackside.crowdSpots.length
      ? new Onlookers(ctx.scene, trackside.crowdSpots, course.tint, course.start.at)
      : null;
    if (crowd) console.info(`[RACE-VENUE] ${crowd.count} trackside spectators`);
    road = buildRoad(ctx);
    // w3-atmos: rain, storm or fog from the URL, else the start screen's Rain chip (w3-followups); the weather's wet pass finds the road by name (premium/WeatherFx GROUND_RE)
    { const wx = readKartWeather(); weatherFx?.dispose(); weather = wx ? WeatherKit.fromPick(wx, 'links', 7) : null; weatherFx = weather ? mountWeatherFx(ctx.scene, ctx.lights, weather, { tier: ctx.lights.tier, keepSky: true, fogHex: hazeColor(course.mood) }) : null; }
    marks = buildMarks(ctx);
    noCast(ctx, marks);   // phone pass: a 12 cm slab across the road throws no shadow worth a draw per cascade
    kart = buildKart(ctx);
    // models pass phase 5: the garage pick's Meshy body mounts under the root; the primitives hide when it arrives (and stay if it never does)
    // phase 7: the arriving body joins the vehicle light (receiveShadows + the flat-mood fill) with the primitives
    // IMPROVE #18 #19: once the body is on, the hidden primitives are DISPOSED (they stayed as hidden casters and the
    // wheel loop kept turning them) — all but the steering wheel, which the driver's hands are mounted on
    { const k = kart; const prims = k.getChildMeshes(); void dressVehicle(ctx.scene, k, 'kart', kartId, { hide: prims, y: KART_GROUND_Y }).then((h) => {
      if (!h) return;
      vehicleLight?.include(h.root.getChildMeshes());
      for (const m of prims) if (m !== steerWheel && !m.isDisposed()) m.dispose();
      kartWheels = [];
      bodyCockpit = kartCockpit(kartId); fitCockpit();   // KART FACING: the hands go to the wheel you can see
    }); }

    state = spawnKart(course.start.at, course.start.heading);
    bodyRoll = 0; bodyPitch = 0; lastSpeed = 0;
    if (circuit) state.pos.y = circuit.surfaceAt(state.pos.x, state.pos.z);
    prevPos.copyFrom(state.pos);
    kart.position.copyFrom(state.pos);
    kart.position.y = state.pos.y + KART_RIDE_Y;

    // THE DRIVER (2026-09-13). This mode shipped with a kart and NOBODY IN IT — a visible vehicle driving
    // itself, which is both the most unfinished thing a racing mode can show and a straight breach of the
    // rule that every body in a scene is a humanoid that moves well.
    //
    // Parented to the kart, so the seat carries the body: the kart already sets its own position and
    // heading every frame, and a driver parented to it inherits both without a second copy of that maths
    // that could drift by a frame. Posed with an authored seated stance (anim/authored/seated.ts) because
    // no sitting clip exists — keyed as BONE EULERS through the bind frame, which is the channel that means
    // the same thing at any yaw.
    // PR #138: a minor's (or unknown-age) hero wears the look the PHONE holds — resolved and seated here,
    // read-only over the wire, before the spawn asks for the session identity
    await resolveRaceIdentity();
    driver = await CharacterLibrary.spawn(ctx.scene, DEFAULT_HERO_URL, {
      position: new Vector3(0, 0, 0), yawRad: 0, startClip: 'idle_stand',
    });
    // PARK the animator, do not `stopAll` it: stopAll fades to idle_stand, which would be a second owner
    // overwriting the seated pose (it was, and the arms hung at the driver's sides). No clip ever plays on
    // this body — an authored stance is the only thing that drives it — so neverBindPose has nothing to
    // guard and is deliberately not applied here.
    driver.animator.park();
    driver.root.parent = kart;
    // A character's root is at its FEET, and a seated pose does not move the root — the hip joint stays
    // REF_HIPS_Y (0.96) above it whatever the legs do. So the root goes wherever puts the hips in the pan:
    // subtract that scaled offset instead of eyeballing a height, which is how the first attempt ended up
    // sitting the driver on the bodywork.
    driver.root.scaling.setAll(DRIVER_SCALE);         // a kart is small; a full-size body swamps it
    driver.root.position.set(0, KART_HIPS.y - REF_HIPS_Y * DRIVER_SCALE, KART_HIPS.z);
    const seatClip = buildPoseClip(ctx.scene, driver.skeleton, 'kart_seated', 0.5, seatedKeys());
    if (seatClip) {
      seatClip.start(true, 1, 0, 0.5, false); seated = seatClip;
      // MOVEMENT POLISH (2026-10-06): the hands turn with the rim (anim/SteerGrip).
      // INTEGRATION (2026-10-06): inside the seated branch. The one-line hook had split `if (seatClip)` from its `else`,
      // so the warning fired on a missing wheel instead of a missing seat, and a STANDING driver (no seat clip) had his
      // arms reached to the wheel. The grip records the seated pose's hands, so it only means anything once seated.
      if (steerWheel) steerGrip = mountSteerGrip(ctx.scene, driver.skeleton, steerWheel);
      fitCockpit();   // KART FACING: the body may have arrived before the driver did
    }
    else console.warn('[FEL-KART] seated pose could not be built — the driver stands');

    // the field: one simplified kart per rival, tinted so they are telling apart at speed
    // THE FIELD RACES THE ROAD (racing pass phase 6). It raced `buildRaceLine(course)` — straight chords between the
    // gates, off the tarmac on 13–50 % of every lap (29 m out on the summit's switchbacks) and 2–7 % shorter than the
    // road, so the rivals cut every corner across the grass. The circuit's own line is the road.
    line = circuit ? raceLineFromPoints(circuit.line.pts, course.loop) : buildRaceLine(course);
    // THE TIER drives the field's pace. `fieldFor` still decides how MANY rivals a course can hold (a tight
    // circuit cannot take eight karts whatever the difficulty), but how fast they run is the player's pick.
    const shape = fieldFor(course, kartSpec.vMax, kartSpec.grip);
    tier = readProfile();
    // +KART_FIELD_EDGE (racing pass phase 6): on the road — no longer cutting corners across the grass — a PRO field at the
    // tier's own edge let a clean driver at top speed pull 200 m clear in 50 s on STADIUM OVAL. One notch up: rookie runs
    // where the kart's fixed 0.5 used to, legend at the ceiling.
    rivals = makeField(shape.count, kartSpec.vMax, Math.min(1, tier.edge + KART_FIELD_EDGE));
    rivalWheelSets = []; rivalWheelDist = rivals.map(() => 0); rivalLastHeading = rivals.map(() => 0); rivalSteerSm = rivals.map(() => 0);
    rivalShared = null;
    rivalKarts = rivals.map((r) => buildRivalKart(ctx, r.name, r.tint));
    // the field's own karts, on the grid it was dealt (10-phase pass, phase 5)
    const driveLine = circuit?.line ?? null;
    rivalDrive = driveLine ? rivals.map((r) => spawnKartDrive(driveLine, r)) : [];
    // phase 5: the field wears the fifth body. IMPROVE #20: as ONE instanced body (the first a clone, the rest hardware
    // instances of it — vehicleBody `instance`) from the 1024² LOD file (`lod`: ~1.5 MB and ~16 MB of GPU maps against
    // ~3.6 MB / ~64 MB). #18 #19: then each rival's primitives and its own paint are disposed, and its wheels stop turning.
    rivalKarts.forEach((rk, i) => {
      const prims = rk.getChildMeshes();
      void dressVehicle(ctx.scene, rk, 'kart', 'rival', { hide: prims, y: KART_GROUND_Y, lod: true, instance: true }).then((h) => {
        if (!h) return;
        vehicleLight?.include(h.root.getChildMeshes());
        const paint = prims.find((m) => m.name.startsWith('rv_pan_'))?.material ?? null;
        for (const m of prims) if (!m.isDisposed()) m.dispose();
        if (paint && paint !== rivalShared?.dark && paint !== rivalShared?.rim) paint.dispose();
        rivalWheelSets[i] = [];
      });
    });
    // phase 7: one vehicle light for the whole field — every kart RECEIVES the venue's shadows (they fell
    // through the primitives before), and a flat mood gets a weak fill sun that lights only the karts.
    vehicleLight?.dispose();
    vehicleLight = fitVehicleLight(ctx.scene, course.mood, [kart, ...rivalKarts], 'kart');
    // phase 8: speed you can see — streaks riding the camera, and the rear wheels' dust as one emitter
    speedLines?.dispose(); speedLines = new SpeedLines(ctx.scene, ctx.camera);
    dustFx?.dispose(); dustFx = new DustEmitter(ctx.scene, kart, 'kart');
    sparks?.dispose(); sparks = new SparkEmitter(ctx.scene, kart, 'kart', MINI_COLOR);   // IMPROVE #15
    // phase 9: the exhaust putters at the pipe tip, its rate following the throttle
    exhaustFx?.dispose(); exhaustFx = new ExhaustPuffs(ctx.scene, kart, 'kart', new Vector3(0.62, KART_GROUND_Y + 0.5, -1.35));
    playerDist = 0;
    // a fresh recorder per race, and whatever the device remembers for THIS course as the thing to chase
    ghostRec = new GhostRecorder();
    bestGhost = loadGhost(ghostKey);
    ghostDelta = null;
    // IMPROVE #3: THE GHOST KART — the best race here, driven beside you as a see-through kart (the samples always
    // carried x, y, z "for drawing" and nothing drew them). '__' keeps it off the caster list.
    ghostMesh?.material?.dispose(); ghostMesh?.dispose(); ghostMesh = bestGhost ? buildGhostKart(ctx) : null;
    // IMPROVE #9: THE MAP — the outline (and any shortcut, dashed) is sent once; the dots ride the HUD's tick
    if (circuit) {
      frame = mapFrame(circuit.line.pts);
      mapOutline = mapPath(circuit.line, frame);
      mapCut = circuit.shortcuts.map((sc) => { const [ax, ay] = toMap(frame!, sc.a.x, sc.a.z), [bx, by] = toMap(frame!, sc.b.x, sc.b.z); return `M${ax} ${ay} L${bx} ${by}`; }).join(' ');
      ctx.setHud({ mapPath: mapOutline, mapCut });
    }
    // the standings you are carrying INTO this round — the reason a third race matters
    const cupAtStart = cupForCourse(course.id);
    cupLine = cupAtStart ? cupProgress(cupAtStart, loadResults(), 'me').headline : '';
    rivalHome = rivals.map((r) => r.lane); rivalStun = rivals.map(() => 0); rivalCool = rivals.map(() => 0); rivalTouch = rivals.map(() => false); edgeCool = 0; rivalAlongside = rivals.map(() => false);
    rivalKits = rivals.map(() => ({ item: null, itemAt: 0, shieldT: 0, zipT: 0, nextRow: 0, lap: 0 }));
    // ITEM ROWS: three balloons across the road on every leg, 62% of the way along it (the boost pads sit at 40% of every
    // other leg), the kinds cycling so a row always offers a choice
    pickups?.dispose(); pickups = new AeroPickups(ctx.scene, KART_PICKUP_SCALE);
    balloons = [];
    if (circuit) {
      const pts = [course.start.at, ...course.gates.map((gt) => gt.at)];
      let id = 0;
      // ASSET-POLISH (2026-10-05): no row on the grid. The last legs end at the start, so their rows fell on it: measured on the
      // default circuit, one row 5–6 m behind the player's kart (2 m in front of the chase camera, a white blob over the
      // start of every race) and one 7–8 m ahead (taken by the whole field at the gun).
      const L = circuit.line.length, startDist = locate(circuit.line, course.start.at.x, course.start.at.z).dist;
      for (let i = 1; i <= pts.length; i++) {
        const a = pts[i - 1], b = pts[i % pts.length];
        const mid = a.add(b.subtract(a).scale(0.62));
        const at = locate(circuit.line, mid.x, mid.z);
        if (onGrid(at.dist, startDist, L)) continue;
        const right = new Vector3(at.tangent.z, 0, -at.tangent.x);
        for (const [k, lat] of [-3.2, 0, 3.2].entries()) {
          const kind = ITEM_KINDS[(i + k) % ITEM_KINDS.length];
          balloons.push({ id: id++, kind, pos: at.point.add(right.scale(lat)).add(new Vector3(0, 1.3, 0)), respawn: 0, mystery: lat === 0 });
        }
      }
    }
    rowDists = [...new Set(balloons.map((b) => circuit ? Math.round(locate(circuit.line, b.pos.x, b.pos.z).dist) : 0))].sort((p, q) => p - q);
    pickups.setBalloons(balloons); pickups.setBananas([]);
    missiles = []; mines = [];

    // BOOST (FINISH-RELEASE): the trail streams off the kart; a pad sits on the straight into every other gate, 40% of
    // the way from the gate before, pointing along the line — a pad is a racing-line choice, not a scatter.
    boostFx?.dispose(); boostFx = new BoostFx(ctx.scene, ctx.camera, { trailFrom: kart, trailWidth: 0.9, color: '#ff8a1f' });
    boostPads?.dispose();
    {
      const pts = [course.start.at, ...course.gates.map((gt) => gt.at)];
      const spots = [];
      for (let i = 1; i < pts.length; i += 2) {
        const a = pts[i - 1], b = pts[i];
        const at = a.add(b.subtract(a).scale(0.4)); at.y = 0;
        spots.push({ pos: at, yaw: Math.atan2(b.x - a.x, b.z - a.z), kind: 'pad' as const, radius: 3 });
      }
      boostPads = new BoostPads(ctx.scene, spots);   // SHARD-PICKUP: one colour for the mechanic
    }

    phoneSet?.dispose(); phoneSet = mountPlayPhoneSet(ctx.scene, 'velocitykart', dressed); phoneFx?.dispose(); phoneFx = mountPlayPhoneFx(ctx.scene, 'velocitykart');
    ctx.heroRef.current = kart;
    ctx.objectiveRef.current = null;
    // THE CAMERA'S BOX IS THE PLAY BOX (SCORECARD VISUALS, 2026-09-15). With no explicit bounds the director derived them
    // from the venue's shell meshes — the court-sized park at the start — and clamped the chase camera inside it while the
    // kart drove 200 m away: the rc10 late frame was the kart as a speck from the park. The course's wall is ±260 m.
    // …and over the ground: the road where there is road, the relief-following world ground everywhere else
    const groundHeight = worldHeightFn(course); const circ = circuit; worldHeight = groundHeight;
    ctx.camDirector.setBounds({
      minX: -402, maxX: 402, minZ: -402, maxZ: 402, minY: -0.1,
      // IMPROVE #13: the chase camera's road height off its own windowed fix (it was a full scan of the lap every frame)
      groundAt: circ ? (x, z) => Math.max(surfaceFromFix(locateNear(circ.line, x, z, camFix), circ.halfWidth), groundHeight ? groundHeight(x, z) : -0.03) : undefined,
    });
    ctx.camDirector.tuneFollow(KART_TUNE.cam);   // the mode's own chase numbers (10-phase pass, phase 3)
    ctx.camDirector.snapTo(state.pos, null);
    tintMarks();
    say(`${course.name} — ${course.sub}`, 2.2, BANNER_PRIO.event);
    // THE PROBE SEAM (dev): where the kart is on the line, the field around it, what happened.
    (ctx.scene.metadata ??= {}).kart = {
      state: () => {
        const at = state && circuit ? locate(circuit.line, state.pos.x, state.pos.z) : null;
        return {
          // The race loop itself, so a probe can tell a race that FINISHED from one that merely stopped reporting.
          lap: race.lap, laps: course.laps, next: race.next, time: +race.time.toFixed(2), finished: race.finished, done: S.done,
          start: S.start.go ? S.start.outcome : `count ${S.start.beat}`,
          // THE LINE AHEAD (racing pass phase 6, dev seam): the yaw to a point a speed-scaled look-ahead down the line,
          // and the speed the corner coming up can be held at — what a driver who reads the road knows
          ...(() => {
            if (!state || !circuit || !at) return {};
            const v = Math.max(8, state.speed), p = pointAlong(circuit.line, at.dist + Math.max(10, v * 0.75)).pos;
            const r = cornerRadiusAt(circuit.line, at.dist + v * 1.1);
            return { aheadYaw: +Math.atan2(p.x - state.pos.x, p.z - state.pos.z).toFixed(3), cornerR: Math.round(r), holdV: +holdableSpeed(r, kartSpec.grip).toFixed(1), halfWidth: circuit.halfWidth };
          })(),
          along: +playerDist.toFixed(1), lateral: at ? +at.lateral.toFixed(2) : 0, speed: state ? +state.speed.toFixed(1) : 0,
          heading: state ? +state.heading.toFixed(3) : 0, tangentYaw: at ? +Math.atan2(at.tangent.x, at.tangent.z).toFixed(3) : 0, onRoad,
          shortcut: onShortcut, hopping: hopClear(hop), threat: threat ? { side: threat.side, tti: +threat.tti.toFixed(2) } : null, variant: vKey || 'standard',
          place: rivals.length ? playerPosition(playerDist, rivals) : 1, item: S.held, events: { ...S.events }, banner: { text: banner.text, prio: banner.prio },
          rivals: rivals.map((r, i) => ({ name: r.name, gap: +(r.dist - playerDist).toFixed(1), lateral: +r.lane.toFixed(2), stun: +rivalStun[i].toFixed(2), personality: personalityFor(i) })),
        };
      },
    };
    pushHud(ctx, 0, true);
  },

  onInput(ctx: ModeContext, e: FelInput): void {
    if (e.t === 'stick' && e.side === 'R') { S.lookX = e.x; S.lookY = e.y; return; }
    // RACING PASS phase 3 — the stick clicks. L3 held = LOOK BACK (handled before the done gate so a release on the end
    // card still lets go); R3 = who is around you, in seconds.
    if (e.t === 'button' && e.btn === 'LS') { ctx.camDirector.rearView = e.pressed && !S.done; return; }
    if (S.done) return;
    if (e.t === 'button' && e.btn === 'RS') {
      if (e.pressed) { ctx.juice.callout(aroundCall(rivals.map((r) => ({ name: r.name, gap: r.dist - playerDist })), state?.speed ?? 0), '#e2e8f0', 1400); SoundKit.play('uiTick', { pitch: 1.1, volume: 0.35 }); }
      return;
    }
    if (e.t === 'stick' && e.side === 'L') { S.input.steer = e.x; S.stickY = e.y; return; }
    // SCORECARD CONTROLS (2026-09-15): gas, brake and drift changed a number and nothing a player hears (76 % of presses
    // silent). A kart answers the pedal: the engine revs as the throttle goes down, the tyres squeal on the brake, the
    // drift hisses as it hooks up.
    if (e.t === 'trigger' && e.side === 'R') { if (S.input.throttle < 0.5 && e.value >= 0.5) SoundKit.play('whoosh', { pitch: 0.55, volume: 0.32 }); S.input.throttle = e.value; S.spinKept = 1; }
    if (e.t === 'trigger' && e.side === 'L') { if (S.input.brake < 0.5 && e.value >= 0.5) SoundKit.play('squeak', { pitch: 0.9, volume: 0.35 }); S.input.brake = e.value; }
    if (e.t === 'button' && e.btn === 'X') {
      if (e.pressed && !S.input.drift) {
        SoundKit.play('swish', { pitch: 0.7, volume: 0.4 });
        // IMPROVE #7: the drift starts with a HOP — wheels up for a third of a second, and a shell or a mine passes
        // under them (kartRules.HOP). One per press, with a cooldown, so it is timing and not a held immunity.
        if (S.start.go && state && tryHop(hop, !S.air.airborne, state.speed)) SoundKit.play('thud', { pitch: 1.6, volume: 0.25 });
      }
      S.input.drift = e.pressed;
    }
    // BOOST is the shared held R1 (RB · Shift · the BOOST pill); A no longer dumps the meter.
    if (e.t === 'button' && e.btn === 'R1') S.boostHeld = e.pressed;
    if (e.t === 'button' && e.pressed && e.btn === 'A') { fireItem(ctx); return; }   // ITEMS: A fires what the last balloon gave you
    // TRICKS, only in the air. B and Y with a stick direction, the same binding the board modes use, so the
    // BUTTONS map on the start screen reads them without a special case. A press that cannot act is answered:
    // asking for a FULL SPIN off a kicker says so by name rather than quietly handing over something smaller.
    if (e.t === 'button' && e.pressed && (e.btn === 'B' || e.btn === 'Y')) {
      if (!S.air.airborne) { refuse(ctx, 'NOT IN THE AIR'); return; }
      const next = startTrick(S.air, S.input.steer, S.stickY, e.btn);
      S.air = next;
      if (next.refusal) refuse(ctx, next.refusal);
      else if (next.trick) { say(next.trick.label, 0.7); SoundKit.play('swish', { pitch: 1.15, volume: 0.42 }); }
    }
  },

  update(ctx: ModeContext, dt: number): void {
    crowd?.update(dt);   // they idle and bob whether or not the race is running
    clouds?.update(dt, ctx.scene.activeCamera);
    weather?.update(dt); weatherFx?.update(dt);   // w3-atmos
    if (!state || !kart || S.done) return;
    // GC-13 / phase 10: the HUD's words and the ring's gamepad puck follow whoever is riding — a body gets
    // a body's words and no puck (the exact call rideHud.test.ts pins); the puck is re-asserted once a
    // second while a body rides, because the harness can mount the ring after the switch
    const sw = hudSwitch.next(!!(ctx.body?.() ?? null));
    if (sw !== null) { ctx.setHud({ ...kartHudWords(!!(ctx.body?.() ?? null), S.start.go) }); setRingGlyph(ctx.scene.meshes, !sw); }
    else if (hudSwitch.isBody && hudSwitch.glyphDue(dt)) setRingGlyph(ctx.scene.meshes, false);

    // ── THE START (racing pass phase 4, racing/RaceStart) ─────────────────────────────────────────────────────────
    // The field launched on frame one while the course name was still on screen. Now nobody moves until GO, the clock
    // does not run, and the throttle's timing against the beats is the first skill of the race.
    if (!S.start.go) {
      const st = stepStart(S.start, dt, S.input.throttle >= 0.5);
      S.start = st.state;
      if (st.beatChanged && S.start.beat > 0) { say(beatLabel(S.start.beat), 0.9, BANNER_PRIO.event); SoundKit.play('uiTick', { pitch: 0.85, volume: 0.55 }); ctx.juice.shake(0.02, 80); }
      if (!st.wentGo) {
        // revving on the grid: the rear-wheel dust emitter at its drift rate (IMPROVE #15 — it was ~8 fresh dust bursts a
        // second, each its own ParticleSystem)
        dustFx?.update(S.input.throttle >= 0.5 ? 'drift' : 'off');
        startLights?.set(S.start.beat, null);   // VIS-RACE: one red lamp a beat
        banner.tick(dt);
        ctx.camDirector.look(S.lookX, S.lookY, dt);
        ctx.camDirector.update(kart.position, Vector3.Zero(), null);
        pushHud(ctx, dt);
        return;
      }
      startBeat(ctx, S.start.outcome ?? 'normal');
      goAge = 0;   // VIS-RACE: green
    }
    if (goAge !== null) { goAge += dt; startLights?.set(0, goAge); if (goAge > GREEN_HOLD_SEC + 0.2) goAge = null; }

    prevPos.copyFrom(state.pos);
    // AIRBORNE COUNTS AS ON-ROAD. Off-track costs grip and top speed, and a kart over a rooftop gap is off the
    // polyline by definition — taxing a jump for leaving the road is the opposite of the intent.
    // IMPROVE (2026-10-06) #1 #14: "on the road" is measured off the frame's windowed fix against the circuit's PAINTED
    // half-width (10 / 8 / 8.5 m — onTrack() tested the default 9, so the oval's outer metre of tarmac counted as grass
    // and the rooftop's verge counted as road), and a shortcut's sand path is road too (#8).
    const f0 = fixPlayer();
    const cut0 = circuit && !S.air.airborne ? shortcutAt(circuit, state.pos.x, state.pos.z) : null;
    onRoad = circuit && f0 ? onRoadByFix(f0, state.pos.x, state.pos.z) || !!cut0 : onTrack(state.pos, course);
    const on = S.air.airborne || onRoad;
    const nextGate = toNextGate(race, course, state.pos).gate;
    if (!on) {
      S.offRoadSec += dt;
      if (nextGate) ctx.objectiveRef.current = nextGate.at.clone();
      // SCORECARD FEEL (2026-09-15): OFF THE ROAD was a number on the HUD and nothing else — the grass is a penalty you
      // should feel and hear, and it is most of what a driver who leaves the line experiences
      offRoadTick -= dt;
      // phase 8: the dust itself is the continuous rear-wheel emitter (driven below); the tick keeps the feel and the rattle
      if (offRoadTick <= 0) { offRoadTick = 0.45; ctx.feel.impact(0.12); SoundKit.play('rattle', { pitch: 0.8, volume: 0.22 }); }
      if (!offRoadSaid) { offRoadSaid = true; ctx.juice.callout('OFF THE ROAD', '#fca5a5', 600); }
    } else { offRoadTick = 0; offRoadSaid = false; ctx.objectiveRef.current = null; }
    const bev = boost.update(dt, S.boostHeld, true);
    ctx.stamina?.(boost.meter);   // PLAYER RING: the ring's arc is the boost tank
    S.input.boostK = boost.k;
    // ITEMS: a boost balloon's ZIP rides the same ramp the meter does; the shield and a spin count down
    if (S.zipT > 0) { S.zipT = Math.max(0, S.zipT - dt); S.input.boostK = Math.max(S.input.boostK, 1); }
    S.shieldT = Math.max(0, S.shieldT - dt); S.spinT = Math.max(0, S.spinT - dt);
    // play-fixes (2026-12-23): a hit cuts the DRIVE, never the held trigger, so a held gas pulls again the frame the spin ends
    S.spinKept = spinDrive(S.spinKept, S.spinT > 0);
    const gas = S.input.throttle * S.spinKept;
    // a BURNOUT (throttle down on "3") is a beat of lost drive after GO — on a copy, so a held trigger is never rewritten
    if (S.burnT > 0) S.burnT = Math.max(0, S.burnT - dt);
    stepKart(state, S.burnT > 0 || S.spinT > 0 ? { ...S.input, throttle: S.burnT > 0 ? Math.min(gas, BURNOUT_THROTTLE) : gas } : S.input, dt, on, kartSpec);
    // IMPROVE #7: the hop's height this frame (visual; the handling never leaves the road). A ramp's air takes over.
    if (S.air.airborne) { hop.t = 0; hopY = 0; } else hopY = stepHop(hop, dt);

    // ── THE ROAD HAS HEIGHT NOW, so something has to put the kart on it ──────────────────────────────────
    //
    // stepKart moves x and z and leaves y alone, which was right while every kart course sat flat. On ALPINE
    // DESCENT's 96 m drop the kart would have held its starting height and flown, then sunk through the road on
    // the way back up. The line is the road, so the line's height is the kart's height.
    if (circuit) {
      let at = fixPlayer()!;   // IMPROVE #13: windowed round the last fix
      // WRONG WAY (racing pass phase 5): the nose pointed back down the line, moving, for over a second — the plane
      // had this and the kart did not (a spin-out's own turn is exempt)
      if (S.spinT <= 0 && state.speed > 3 && Math.sin(state.heading) * at.tangent.x + Math.cos(state.heading) * at.tangent.z < -0.35) S.wrongT += dt; else S.wrongT = 0;
      if (S.wrongT > 1.2 && (banner.idle || banner.prio < BANNER_PRIO.threat)) { say('WRONG WAY', 0.8, BANNER_PRIO.threat); SoundKit.play('miss', { volume: 0.35 }); }

      // STUCK → RESPAWN (10-phase pass, phase 4): throttle held, wheels down, barely moving for two seconds —
      // beached on the scenery past the verge or nose-first into the world wall. Back onto the line at the
      // distance already earned, from a standstill: the cost is the time already lost, never the race. A spin
      // or a start-line burnout sorts itself out, so neither counts as stuck.
      const beached = S.start.go && !S.done && !S.air.airborne && S.spinT <= 0 && S.burnT <= 0
        && S.input.throttle > 0.5 && state.speed < 0.8;
      S.stuckT = beached ? S.stuckT + dt : 0;
      if (S.stuckT > 2) {
        S.stuckT = 0;
        kartRespawn(state, at.point.clone(), at.tangent.clone());
        playerFix.i = -1; at = fixPlayer()!;   // the teleport invalidates everything below (and the window: a full scan)
        ctx.camDirector.snapTo(state.pos, null);   // a teleport, not a drive: cut, don't whip pan
        say('BACK ON TRACK', 1.0, BANNER_PRIO.event);
        SoundKit.play('whoosh', { pitch: 0.9, volume: 0.4 });
        ctx.juice.flash('#ffffff', 40);
        console.info('[RACE] respawn — kart beached, back on the line');
      }

      // ── THE OUTSIDE OF THE COURSE ───────────────────────────────────────────────────────────────────────
      // Measured by steering off with the throttle pinned: the kart reached 76 m from the line, still making
      // race distance at the on-road rate, with nothing to stop it. Past the verge the ground pulls it back —
      // harder the further out it is, settling a few metres over rather than pinning it. Not a wall, not a
      // respawn: leaving the line still costs time and grip, it just no longer leads out of the world.
      // IMPROVE #8: no pull back while the kart is on (or just beside) a shortcut's path — that ground is the course
      const cut = shortcutAt(circuit, state.pos.x, state.pos.z, 3);
      const pull = cut ? 0 : edgeReturn(at.lateral, edgeLimit(circuit.halfWidth), dt);
      if (pull !== 0) {
        state.pos.subtractInPlace(new Vector3(at.tangent.z, 0, -at.tangent.x).scale(pull));
        at = fixPlayer()!;   // the height below is read off the corrected place
        edgeCool -= dt;
        if (edgeCool <= 0) {
          edgeCool = 0.8;
          SoundKit.play('rattle', { pitch: 0.7, volume: 0.3 });
          ctx.juice.shake(0.06, 110);
          ctx.juice.callout('BACK TO THE TRACK', '#fca5a5', 600);
        }
      } else edgeCool = 0;
      // IMPROVE #8: ON THE SAND PATH the kart rides the path's own height, and the sand slides it when it turns (loose
      // grip) — the risk the shorter line is paid for with. Off its edge is the grass, like any road's.
      const onCut = !S.air.airborne && cut && Math.abs(cut.lateral) <= cut.sc.halfWidth ? cut : null;
      if (onCut) {
        state.slip = Math.min(MAX_SLIP, state.slip + looseSlip(state.steerAt, dt));
        if (!shortcutSaid) { shortcutSaid = true; ctx.juice.callout(`SHORTCUT — ${Math.round(onCut.sc.saved)} m`, '#fcd34d', 700); SoundKit.play('swish', { pitch: 0.9, volume: 0.3 }); console.info('[RACE] shortcut'); }
      } else if (!cut) shortcutSaid = false;
      onShortcut = !!onCut;
      const roadY = onCut ? onCut.y : at.point.y;
      const lineLen = circuit.line.length;

      // A LIP CROSSED IS A LAUNCH. Measured by distance along the line rather than by touching a mesh: the ramp
      // mesh is cosmetic and a physics contact would miss at 26 m/s between frames.
      if (!S.air.airborne && S.lastDist !== null && Math.abs(at.lateral) < circuit.halfWidth) {
        const prev = S.lastDist, now = at.dist;
        for (const r of circuit.ramps) {
          const lip = r.dist + r.run * 0.5;
          if (crossedLip(prev, now, lip, lineLen) && state.speed > 6) {
            S.air = launch(S.air, { speed: state.speed, pitchDeg: r.pitch, boosting: boost.k > 0.2 });
            const hint = S.air.airSec >= 0.46 ? 'TRICK!' : 'AIR';
            say(hint, 0.6);
            SoundKit.play('whoosh', { pitch: 1.25, volume: 0.5 });
            break;
          }
        }
      }

      if (S.air.airborne) {
        const tangentDeg = (Math.atan2(at.tangent.x, at.tangent.z) * 180) / Math.PI;
        const headingDeg = (state.heading * 180) / Math.PI;
        let yawErr = ((headingDeg - tangentDeg + 540) % 360) - 180;
        const next = stepAir(S.air, dt, {
          groundClearance: S.air.height > 0.02 || S.air.t < dt * 1.5 ? 1 : -1,
          yawErrorDeg: yawErr,
        });
        S.air = next;

        if (next.landed) {
          const L = next.landed;
          const earn = boostEarnFor(L);
          if (earn) boost.earn(earn.what, earn.scale);
          if (L.trick && L.bailed) {
            say(`BAILED — ${L.trick.label}`, 1.1, BANNER_PRIO.event);
            SoundKit.play('squeak', { pitch: 0.7, volume: 0.5 });
          } else if (L.trick) {
            say(`${L.trick.label} +${L.pts}`, 1.2);
            ctx.juice.scorePop(kart.position.add(new Vector3(0, 1.8, 0)), `${L.trick.label} +${L.pts}`, '#fbbf24');
            ctx.momentum.report({ kind: 'chain', weight: 10 + L.pts * 0.2 });
            SoundKit.play('swish', { pitch: 1.5, volume: 0.55 });
          } else if (L.clean01 > 0.7 && L.airSec > 0.4) {
            SoundKit.play('thud', { pitch: 1.0, volume: 0.35 });
          }
        }
      }

      // ── OBSTACLES, only while the wheels are down ────────────────────────────────────────────────────
      if (!S.air.airborne && placedObstacles.length) {
        if (!stillTouching(S.touching, state.pos)) S.touching = null;
        const contact = obstacleContact(placedObstacles, state.pos, 1.1, S.touching);
        if (contact.hit) {
          // the cost is the TIME you lose, not a respawn: a race that stops for a cone is not a race
          state.speed *= contact.impact;
          state.slip = Math.min(MAX_SLIP, state.slip + (1 - contact.impact) * 0.8);
          S.touching = contact.hit;
          say(contact.hit.kind.toUpperCase(), 0.6);
          SoundKit.play('thud', { pitch: 0.8, volume: 0.45 });
          ctx.juice.shake?.(0.18 * (1 - contact.impact) * 4);
          ctx.momentum.report({ kind: 'blunder', weight: 6 * (1 - contact.impact) });
        }
        // a surface patch does not hit you, it just stops the road holding you — a corner taken through gravel
        // slides whether you asked for it or not, which is the one place the grip floor is meant to give
        if (contact.grip < 1) {
          state.slip = Math.min(MAX_SLIP, state.slip + (1 - contact.grip) * dt * 2.2);
          if (S.offRoadSec === 0) say(contact.grip < 0.5 ? 'GRAVEL' : 'WET', 0.5);
        }
      }

      // OFF THE ROAD THE KART RIDES THE MOUNTAIN, not the line's height: between two switchback legs the world ground
      // climbs toward the upper leg while the nearest line point is still the lower one, and the kart tunnelled 7 m
      // under the snow (measured on the summit's first hairpin) with the camera chasing it down there
      const groundY = worldHeight ? worldHeight(state.pos.x, state.pos.z) + 0.12 : -Infinity;
      state.pos.y = Math.max(roadY, groundY) + S.air.height;
      S.lastDist = at.dist;
    }

    // THE KART RIDES THE ROAD'S HEIGHT (2026-09-18). This was pinned to the flat ride height "because the track is
    // flat" — the rooftops, the mountain loops and the station platforms are not, so the kart drove at y 0 under a road
    // 56 m up with the chase camera under the terrain. state.pos.y is the road (or the air over it) every frame.
    // phase 9: the body bobs on its suspension — a hum on tarmac, a bounce on the rough — while the
    // wheels stay planted (their y counters the bob below)
    const speed01 = Math.min(1, state.speed / Math.max(1, kartSpec.vMax));
    bobT += dt * bobFreq(speed01);
    const bob = Math.sin(bobT * Math.PI * 2) * bobAmp(speed01, !on);
    kart.position.set(state.pos.x, state.pos.y + KART_RIDE_Y + bob + hopY, state.pos.z);

    // THE FIELD MOVES. playerDist is PROGRESS ALONG THE ROAD (racing pass phase 6), laps plus where the kart projects
    // onto the circuit line — the axis the rivals now run. It was distance TRAVELLED, which counted every weave and
    // every metre on the grass: measured on SUMMIT CLIMB, the HUD read 1st to the end of a race the kart never
    // finished (a missed checkpoint, called OUT while "leading"). Cutting a corner still earns nothing the gates
    // do not allow. Aero Aces measures its pilot the same way.
    // Both seams at the line are RaceField.lapProgress's (tested): the grid, and the frame the kart wraps past zero
    // before the finish gate counts the lap — unhandled, a race led from the front ended "4th / 4" on six courses.
    if (circuit) playerDist = lapProgress(playerFix.dist, circuit.line.length, race.lap, race.next, course.gates.length);   // IMPROVE #13: this frame's fix
    else playerDist += state.speed * dt;
    // THE GHOST RIDES THE SAME DISTANCE AXIS as the standings: progress is travelled distance over the whole race,
    // so the delta and the placing can never disagree about where the player is.
    if (ghostRec && state) {
      const full = Math.max(1, (circuit ? circuit.line.length : courseLength(course)) * course.laps);
      const progress = Math.min(1, playerDist / full);
      // IMPROVE #3: the heading is stored now, so the drawn ghost faces the way it drove (and the floats are rounded —
      // a two-lap race at 20 Hz is ~2,400 samples kept on the device)
      ghostRec.sample({ progress: Math.round(progress * 1e5) / 1e5, t: Math.round(race.time * 1000), x: Math.round(state.pos.x * 100) / 100, y: Math.round(state.pos.y * 100) / 100, z: Math.round(state.pos.z * 100) / 100, yaw: Math.round(state.heading * 100) / 100 });
      ghostDelta = deltaMs(bestGhost, progress, race.time * 1000);
    }
    // IMPROVE #3: drive the ghost kart where the best race was at this clock time (shown only while that race ran)
    if (ghostMesh) {
      const gs = ghostAtTime(bestGhost, race.time * 1000);
      const show = !!gs && race.time * 1000 <= (bestGhost?.timeMs ?? 0);
      if (ghostMesh.isEnabled() !== show) ghostMesh.setEnabled(show);
      if (gs && show) {
        ghostMesh.position.set(gs.x, gs.y + KART_RIDE_Y, gs.z);
        ghostMesh.rotation.y = gs.yaw ?? ghostYaw(ghostPrev, gs, ghostMesh.rotation.y);
        (ghostPrev ??= { x: 0, z: 0 }).x = gs.x; ghostPrev.z = gs.z;
      }
    }
    // AN OVERTAKE IS THE HIGHLIGHT OF A RACE, and neither racing mode could see one happen -- both reported
    // nothing into the Game-Breaker layer, so the crowd was as loud in last as in first. `playerPosition`
    // already exists and the HUD already prints it; this only remembers last frame's. Improving a place
    // sings; losing one is quiet, because falling back is punishment enough and a jeer on every trade of
    // places during a scrap would be constant.
    if (rivals.length) {
      const place = playerPosition(playerDist, rivals);
      // SCORECARD FEEL (2026-09-15): an overtake, a lost place and a checkpoint moved a HUD number and a banner — the race
      // counted 0 juice beats a minute. The race is told in beats now: a pass pops over the kart, a lost place is called.
      if (lastPlace > 0 && place < lastPlace) { ctx.momentum.report({ kind: 'overtake', weight: 13 * (lastPlace - place) }); boost.earn('nearMiss', lastPlace - place); ctx.juice.scorePop(kart.position.add(new Vector3(0, 1.6, 0)), `P${place}`, '#86efac'); SoundKit.play('swish', { pitch: 1.3, volume: 0.4 }); }
      else if (lastPlace > 0 && place > lastPlace) ctx.juice.callout(`DOWN TO P${place}`, '#fca5a5', 600);
      lastPlace = place;
      // VIS-RACE: a BIG overtake (the lead, or two places in four seconds) is replayed — asked for here, played at the end of this frame
      if (overtake.step(place, race.time, line ? Math.min(1, playerDist / Math.max(1, line.lapLength * course.laps)) : 0, motionPolicy().reduced)) replayDue = true;
    }
    if (line) tickField(ctx, dt);   // RACE CONTACT + ITEMS: the rivals steer, bump, spin, pick up and fire
    // the BODY points where the nose does while the kart travels at the slip angle — that difference is the
    // drift, and showing it is the whole read
    // WEIGHT TRANSFER ON THE CHASSIS (10-phase pass): roll OUT of the corner with the lateral load, dive
    // under braking, squat under gas. The driver still leans IN below — the two together are the read.
    // Capped small: this is a rigid kart, not a boat.
    const dV = dt > 0 ? (state.speed - lastSpeed) / dt : 0;
    lastSpeed = state.speed;
    const lat = state.steerAt * kartSpec.steerRate * steerAuthority(state.speed, kartSpec) * state.speed;
    const rollWant = Math.max(-0.09, Math.min(0.09, lat * kartSpec.rollGain));
    const pitchWant = Math.max(-0.05, Math.min(0.06, -dV * kartSpec.pitchGain));
    bodyRoll += (rollWant - bodyRoll) * Math.min(1, 9 * dt);
    bodyPitch += (pitchWant - bodyPitch) * Math.min(1, 7 * dt);
    kart.rotation.set(bodyPitch, state.heading + (S.spinT > 0 ? S.spinT * 11 : 0), bodyRoll);   // a shell or a punt spins the body; the travel carries on
    // VIS-RACE: a slide, a burnout or a spin-out lays rubber behind the rear axle, along the way the kart is GOING (the travel, not the nose)
    {
      const ra = rearAxle(state.pos.x, state.pos.z, state.heading, 0.76), tv = travelOf(state);
      for (const t of tyreTrail.step(ra.x, ra.z, tv.x, tv.z, onRoad && !S.air.airborne && state.speed > 2 && (state.drifting || S.burnT > 0 || S.spinT > 0))) stampDecal(ctx.scene, 'tyre', t.x, t.z, t.yaw, 1, state.pos.y + ROAD_TOP);
    }
    // phase 9: the wheels. Spin is the odometer over each tyre's own radius (the fat rears turn slower);
    // the fronts yaw with the APPLIED steer — what the tyres are doing, not what the thumbs asked; and
    // the wheel y counters the body's bob so the tyres stay on the road. On a wheel mesh Babylon composes
    // Y·X·Z over the tyre's fixed z-tilt, so x is the roll and y the steer.
    wheelDist += state.speed * dt;
    for (const w of kartWheels) {
      w.mesh.rotation.x = wheelAngle(wheelDist, w.radius);
      if (w.front) w.mesh.rotation.y = frontWheelAngle(state.steerAt);
      w.mesh.position.y = w.baseY - bob;
    }
    // the driver leans into the corner — shoulders following the turn, not a board rider's whole-body bank:
    // a seated body is belted in and cannot lean like that (8° at full lock against the boards' 22°)
    if (driver) {
      const want = driverLean(S.input.steer, Math.min(1, state.speed / Math.max(1, kartSpec.vMax)));
      driver.root.rotation.z += (want - driver.root.rotation.z) * Math.min(1, 8 * dt);
    }
    // and the wheel turns under the hands, on the same damping, so the two never disagree about the corner
    if (steerWheel) {
      const want = -S.input.steer * STEER_LOCK_RAD;
      steerWheel.rotation.y += (want - steerWheel.rotation.y) * Math.min(1, 8 * dt);
    }

    if (state.drifting) {
      S.bestDrift = Math.max(S.bestDrift, driftQuality(state));
      boost.earnOver('drift', dt, driftQuality(state));   // a CLEAN slide fills the shared meter (the kart's own bank is retired)
      // phase 8: the slide's dust streams from the rear-wheel emitter now — no more per-frame burst dice
      // SCORECARD FEEL (2026-09-15): a slide that HOOKS UP is the kart's best moment and it was silent past the dust —
      // it calls itself while it holds (the race measured 1.5 juice beats a minute)
      driftCallT -= dt;
      if (driftQuality(state) > 0.55 && driftCallT <= 0) { driftCallT = 0.9; ctx.juice.callout('DRIFT', '#fbbf24', 420); SoundKit.play('squeak', { pitch: 1.1, volume: 0.25 }); }
    } else driftCallT = 0;
    // MINI-TURBO (racing pass phase 8, racing/MiniTurbo): the clean slide's sparks climb blue → orange → purple at the rear
    // wheels, and letting go fires a zip sized by the colour reached. The drift still fills the shared BOOST meter; this
    // is the MOMENT-TO-MOMENT pay, and the sparks are how you know what the release is worth before you let go.
    const mt = stepMini(S.mini, state.drifting, driftQuality(state), dt, S.input.drift);
    S.mini = mt.state;
    sparks?.update(S.mini.tier);   // IMPROVE #15: one emitter at the rear axle (was ~14 fresh ParticleSystems a second)
    if (mt.tierUp) SoundKit.play('uiTick', { pitch: 0.9 + 0.3 * mt.tierUp, volume: 0.4 });
    if (mt.released) {
      S.zipT = Math.max(S.zipT, MINI_ZIP_SEC[mt.released]); S.events.minis++;
      say(MINI_LABEL[mt.released], 0.8); SoundKit.play('whoosh', { pitch: 1.1 + 0.15 * mt.released, volume: 0.5 }); ctx.juice.flash(MINI_COLOR[mt.released], 50);
      console.info(`[RACE] mini-turbo ${mt.released}`);
    }
    if (boostPads && boostPads.update(dt, state.pos, boost) > 0) { say('BOOST PAD', 0.5); ctx.juice.scorePop(kart.position.add(new Vector3(0, 1.4, 0)), 'BOOST PAD', '#38bdf8'); }
    boostFx?.update(dt, boost, bev);
    // phase 8: speed you can see — streaks past ~80% of top, the rear-wheel dust by drive state,
    // and the burn gets the engine's exhaust note under the whoosh
    speedLines?.update(S.done ? 0 : state.speed / Math.max(1, kartSpec.vMax));
    dustFx?.update(!on ? 'offRoad' : state.drifting ? 'drift' : 'off');
    exhaustFx?.update(S.done ? 0 : S.input.throttle * S.spinKept);   // phase 9: the pipe putters with the throttle
    if (bev.started) { ctx.feel.impact(0.3); say('BOOST!', 0.6); SoundKit.play('exhaust', { volume: 0.8 }); }
    if (bev.full) say('BOOST READY', 0.8);
    // RACING PASS phase 3: an empty press already ticks and flags the HUD pill; it now also SAYS what fills the tank
    if (bev.denied) ctx.juice.callout('BOOST EMPTY — DRIFT (X) TO FILL IT', '#94a3b8', 900);

    // the edge of the world: a wall you hit rather than an invisible stop. ±400 (was 260: the stadium oval runs to z 382 and the boardwalk pier
    // runs out to z 332, so the wall stood ACROSS the road there; the world ground is sized off the same number).
    // 10-phase pass (phase 4): the wall SLIDES now — a glancing hit scrubs the into-wall speed and runs along the
    // barrier instead of the blunt 75% stop that pinned the kart nose-first until the driver backed out.
    if (Math.abs(state.pos.x) > WORLD_WALL || Math.abs(state.pos.z) > WORLD_WALL) {
      const nx = state.pos.x > WORLD_WALL ? -1 : state.pos.x < -WORLD_WALL ? 1 : 0;
      const nz = state.pos.z > WORLD_WALL ? -1 : state.pos.z < -WORLD_WALL ? 1 : 0;
      state.pos.x = Math.max(-WORLD_WALL, Math.min(WORLD_WALL, state.pos.x));
      state.pos.z = Math.max(-WORLD_WALL, Math.min(WORLD_WALL, state.pos.z));
      const lost = wallSlide(state, nx, nz);
      if (lost > 3) {
        SoundKit.play('impact', { pitch: 0.8, volume: 0.5 });
        ctx.juice.shake(0.1, 140);
        say('WALL', 0.6);
      }
    }

    // THE RACE ENDS FOR EVERYONE — see RaceField.stepFinishGrace. Checked before the player's own gates so a player
    // crossing the line on the clock's last frame still finishes rather than being called out.
    if (line && rivals.length) {
      const leader = S.graceLeft === null ? fieldLeaderDone(rivals, line, course.laps) : null;
      const g = stepFinishGrace(S.graceLeft, dt, !!leader, KART_FINISH_GRACE_SEC);
      S.graceLeft = g.left;
      if (g.started && leader) { SoundKit.play('whistle'); say(`${leader.name} FINISHED — ${Math.ceil(g.left ?? 0)}s TO THE LINE`, 1.8, BANNER_PRIO.event); }
      else if (g.tick !== null && g.tick > 0 && g.tick <= 5) { SoundKit.play('uiTick', { pitch: 1 + (5 - g.tick) * 0.08 }); say(`FINISH IN ${g.tick}`, 0.9, BANNER_PRIO.event); }
    }
    const res = stepRace(race, course, prevPos, state.pos, dt);
    if (res.gate) {
      SoundKit.play('score', { pitch: res.lap ? 1.2 : 1 });
      ctx.feel.impact(0.22);
      // FINAL LAP is its own sting (phase 5): the lap that decides the race is announced as that, not as a number
      const finalLap = res.lap && !res.finished && race.lap === course.laps;
      say(finalLap ? 'FINAL LAP!' : res.lap ? `LAP ${Math.min(race.lap, course.laps)}` : 'CHECKPOINT', finalLap ? 1.2 : 0.7, res.lap ? BANNER_PRIO.event : BANNER_PRIO.info);
      if (finalLap) { SoundKit.play('whistle', { pitch: 1.3 }); ctx.juice.callout('FINAL LAP', '#fde047', 900); }
      if (res.lap) { ctx.juice.flash('#fde68a', 90); ctx.juice.shake(0.04, 110); } else ctx.juice.scorePop(kart.position.add(new Vector3(0, 1.6, 0)), 'CHECKPOINT', '#7dd3fc');
      tintMarks();
    }
    if (res.finished || S.graceLeft === 0) { finish(ctx); return; }

    banner.tick(dt);

    ctx.camDirector.look(S.lookX, S.lookY, dt);
    ctx.camDirector.update(kart.position, travelOf(state).scale(state.speed), null);
    // SPEED YOU CANNOT SEE IS NOT SPEED. The lens widens toward top speed and eases back, normalised
    // against THIS mode's ceiling so flat-out feels the same in every discipline. Frame-independent:
    // see SpeedFov (a per-frame lerp settles 2.4x faster at 144 fps than at 60).
    baseFov ??= ctx.camera.fov;
    ctx.camera.fov = stepSpeedFov(ctx.camera.fov, baseFov * (boostFx?.fovMult(boost) ?? 1), state.speed, kartSpec.vMax, dt, KART_TUNE.fov);
    // SPEED-VIGNETTE (racing HUD pass): report the fraction of top speed; the harness closes the frame above
    // the owner-approved window (≥0.85), composed with the impact pulse. Opt-in, harness-owned.
    ctx.feel.speedVignette01(state.speed / kartSpec.vMax);
    pushHud(ctx, dt);
    // VIS-RACE: the replay goes LAST — the harness holds update() from here and puts the frame back exactly as this call left it. The
    // continuous emitters are told to stop first (the mode is held, so they would stream at the replay's cameras for its whole length)
    if (replayDue) {
      replayDue = false;
      speedLines?.update(0); dustFx?.update('off'); sparks?.update(0);
      void ctx.highlight?.({ lastSeconds: OVERTAKE.replayLastSec, angles: ['low', 'side', 'high'] });
    }
  },

  dispose(): void {
    phoneSet?.dispose(); phoneSet = null; phoneFx?.dispose(); phoneFx = null;
    boostFx?.dispose(); boostFx = null; boostPads?.dispose(); boostPads = null;
    weatherFx?.dispose(); weatherFx = null; weather = null; stripOff?.(); stripOff = null;   // w3-atmos
    startLights?.dispose(); startLights = null; replayDue = false; goAge = null;   // VIS-RACE
    crowd?.dispose?.(); crowd = null;
    stands?.dispose(); stands = null;   // w3-crowds
    kart?.dispose(); kart = null;
    for (const m of marks) m.dispose();
    for (const r of road) r.dispose();
    marks = []; road = [];
    // the driver is parented to the kart, so the kart's dispose takes the body with it — but the pose clip
    // is a scene-level AnimationGroup and has to be stopped and released on its own
    seated?.stop(); seated?.dispose(); seated = null;
    driver?.dispose(); driver = null;
    steerWheel = null; steerGrip?.dispose(); steerGrip = null; bodyCockpit = null;
    venueRoot?.dispose(); venueRoot = null; worldGround?.dispose(); worldGround = null; trackside?.dispose(); trackside = null; clouds?.dispose(); clouds = null;
    vehicleLight?.dispose(); vehicleLight = null;
    speedLines?.dispose(); speedLines = null; dustFx?.dispose(); dustFx = null;
    exhaustFx?.dispose(); exhaustFx = null;
    // IMPROVE (2026-10-06): the pass's own meshes, emitter and shared paint
    sparks?.dispose(); sparks = null; castWatch?.remove(); castWatch = null;
    ghostMesh?.material?.dispose(); ghostMesh?.dispose(); ghostMesh = null; ghostPrev = null;
    shortcutRoot?.dispose(); shortcutRoot = null;
    rivalShared?.dark.dispose(); rivalShared?.rim.dispose(); rivalShared = null;
    threat = null; frame = null; hudKey = null; shellFix = new WeakMap();
    kartWheels = []; rivalWheelSets = []; rivalWheelDist = []; rivalLastHeading = []; rivalSteerSm = [];
    wheelDist = 0; bobT = 0;
    roadTex?.dispose(); roadTex = null;
    for (const rk of rivalKarts) rk.dispose();
    pickups?.dispose(); pickups = null; missiles = []; mines = []; balloons = [];
    rivalKarts = []; rivals = []; rivalDrive = []; line = null;
    ramps.forEach((m) => m.dispose());
    ramps = [];
    kerbRoot?.dispose(); sceneryGone = true; scenery?.dispose(); scenery = null; detailRoot?.dispose(); detailRoot = null; kerbRoot = null;
    obstacleRoot?.dispose(); obstacleRoot = null;
    placedObstacles = [];
    S.touching = null;
    S.air = idleAir();
    S.lastDist = null;
    state = null;
  },
};
}

export const VelocityKartMode: ModeDefinition = makeVelocityKartMode();
