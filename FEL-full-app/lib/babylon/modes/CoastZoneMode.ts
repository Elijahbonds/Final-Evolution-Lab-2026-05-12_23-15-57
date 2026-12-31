// CoastZoneMode — the Coast & Islands, the first open zone, phase A: a walkable shell (docs/COAST-ISLANDS-PLAN.md; owner
// 2026-11-17: "The first zone is the Coast & Islands").
//
// An ordinary ModeDefinition on the Adventure's host, the way VeniceHubMode hosts the hub (no new harness): ModeHarness gives the
// scene, the tier, the camera director, the input bus and the touch deck; this file gives ONE AdventureHost
// (lib/babylon/adventure/host) with the movement only — walk, run, jump; no partner, no creatures, no combat yet (later phases) —
// and draws:
//
//   load     the zone's world (lib/adventure/coast/zoneWorld: the terrain, the dock and the bridge, the water's edge) and view
//            (zoneView: the sea, the 64 m terrain pieces, the dressing), the player through CharacterPipeline.spawnPlayer (the
//            Creator's look, the body merge #603 comes with the spawn) drawn at the hoops builder's playing height
//            (hoops/ratedPlay, #593), the input mapper (host/inputMap), the movement view.
//   update   host.frame(dt); the water's edge (a body over deep water goes back to where it could stand); the streamer (which
//            64 m pieces are drawn how, around the player); the body; the camera from the host's hints (AdventureMode's rig);
//            the spot under the player → lib/adventure/coast/zoneUi, which the page's card reads (the boat back to Venice).
//
// No shipped movement or camera number is changed: the host, the movement sim and the camera rig run exactly as Venice runs them.
// HIDDEN from the pickers: registered in MODES (so the probe bundles and /dev/mode can mount it) and NOT in
// ENABLED_BABYLON_MODES; its page is /play/coast (unlisted, noindex), reached from Venice's pier (lib/adventure/coast/door.ts).

import { TransformNode, Vector3, type Scene } from '@babylonjs/core';
import type { ModeContext, ModeDefinition } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import { CharacterPipeline } from '../core/characterPipeline';
import type { SpawnedCharacter } from '../core/CharacterLibrary';
import { applyProportions } from '../core/playerIdentity';
import { applyDrawnHeight, shouldDrawPlayingHeight } from '../core/drawnHeight';   // quality pass 9 (one drawn height), as Venice
import { installSafePlay } from '../anim/clipRegistry';
import { DUNK_CONFIG } from './modeConfigs';
import { emptyAdventureSave, type MoveInput, type PartnerDef } from '../adventure/contracts';
import { AdventureHost } from '../adventure/host/AdventureHost';
import { mountShowMoves, showGround, showMovesFilter, storySpells, type ShowMoves } from '../adventure/host/showMoves';
import { mountCoastHome } from '@/lib/homes/coastHome';   // lane/homes-cities (homes.coast, ships 0)
import { COAST_PLOT } from '@/lib/homes/coastPlot';
import type { CityHome } from '@/lib/homes/cityHome';
import { withHomeWorld } from '@/lib/homes/plot';
import { homesBuildOn, homesCoastOn, homesUnlocksOn } from '@/lib/homes/knobs';
import { mayHave } from '@/lib/homes/unlocks';
import { homeUi } from '@/lib/homes/ui';
import { readDeviceStory } from '@/lib/worldLife/worlds';
import { showMovesOn } from '../adventure/host/showMovesOn';   // lane/open-fire (world.showMoves, 0 = no fights here, as before)
import { bindAdventureKeys } from '../adventure/host/keys';   // lane/open-fire
import { createInputMapper, loadBindings, lockKey, type InputMapper } from '../adventure/host/inputMap';
import { bindMovementView, type MovementView } from '../adventure/movement/view';
import { placeBody } from '../adventure/world/view';
import { Travel } from '@/lib/adventure/travel/travel';   // lane/travel (travel.flow, 0 = nothing mounted)
import { COAST_STRIP, offCoastStrip } from '@/lib/adventure/travel/coastStrip';
import { Plane, PLANE } from '@/lib/adventure/travel/plane';
import { mountPlaneView, type PlaneView } from '@/lib/adventure/travel/planeView';
import { boardOut, TravelMoves } from '@/lib/adventure/travel/travelMoves';
import { mountStripView, type StripView } from '@/lib/adventure/travel/stripView';
import { travelCoastStripOn, travelFlowOn, travelMovesOn, travelPosesOn } from '@/lib/adventure/travel/travelTune';
import { loadRatedTuning, ratedLookScale } from '../hoops/ratedPlay';
import { feel } from '@/lib/feel-panel/feel';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { buildCoastWorld, COAST_DEEP_WATER_TURN_BACK, WaterEdge } from '@/lib/adventure/coast/zoneWorld';
import { COAST_RICH_GROUND } from '@/lib/adventure/coast/zoneDressing';
import { COAST_ASSET_DETAIL } from '@/lib/adventure/coast/zoneAssets';
import { COAST_POSTS_IN_DECK, COAST_PREWARM_LATE, COAST_STREAM_ON, COAST_STREAM_SLICED, mountZoneView, zoneViewSteps, type ZoneView, type ZoneViewStats } from '@/lib/adventure/coast/zoneView';
import { setMaskOnePerFrame } from '../core/bodyMask';
import { OPEN_WORLD_IN_VIEW } from '../core/CameraDirector';
import { mountCoastBoard, type CoastBoard } from '@/lib/adventure/coast/zoneBoard';
import { worldPos } from '@/lib/adventure/world/worldMap';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
import type { Rider } from '@/lib/adventure/city/cityRideView';
import type { HubRider } from './VeniceHubMode';
import { atStreetDoor, NOWHERE } from '@/lib/adventure/travel/onGround';
import { inTurns } from '@/lib/adventure/coast/steps';
import { prewarmInSlices } from '../core/shaderPrewarm';
import { firstDrawsOf } from '../core/firstDraw';   // lane/world-integrate
import type { WorldSource } from '../adventure/host/hostWorld';
import {
  COAST_STREAM_FULL, COAST_STREAM_KEEP, COAST_STREAM_LOD, COAST_ZONE_GROW, DECKS, ISLANDS, ZONE_SPOTS, ZoneStreamer, pieceAt, dropGroundChange, setZoneGrow, layCoastPlot, terrainY, zonePieces, zonePiecesSteps,
} from '@/lib/adventure/coast/zoneLayout';
import { zoneUi } from '@/lib/adventure/coast/zoneUi';
import { ZoneFollower } from '@/lib/adventure/coast/zoneFollower';   // lane/world-on
import { besidePlayer, COAST_PARTNER_CATCHUP_M, COAST_PARTNER_ON, COAST_PARTNER_STUCK_SEC, PartnerKeeper, zonePartner, type CatchupWhy } from '@/lib/adventure/coast/zonePartner';
import { COAST_CREATURES_ON, COAST_CREATURE_AWARE, COAST_LOG_MEET_M, COAST_LOG_SEEN_M, CreatureHerd } from '@/lib/adventure/coast/zoneCreatures';
import { CreatureBodies, GullFlock, LogKeeper, mountPartnerBody, type PartnerBody } from '@/lib/adventure/coast/zoneLife';
import { COAST_GULLS } from '@/lib/adventure/coast/zoneAmbient';
import { COAST_SEA_GLASS, findAt, foundCount, readFound, withFound, zoneFinds, type Find } from '@/lib/adventure/coast/zoneFinds';
import { FindsView } from '@/lib/adventure/coast/zoneFindsView';
import { adventureSavePolicy } from '../adventure/save/policy';
import { ALL_SPOTS, COAST_SPORTS_ON, COAST_TOWN_LOAD_AFTER_SEC, COAST_TOWN_ON, COAST_TOWNSFOLK, SPORT_SPOTS, TOWNSFOLK, returnSpawnFor, sportSpotById, spotAtAll, townSolids } from '@/lib/adventure/coast/zoneTown';
import { mountZoneTownView, zoneTownSteps, type ZoneTownView } from '@/lib/adventure/coast/zoneTownView';
import { COAST_PLAYED_PROOF, arrivalPlayed, spotFromSearch } from '@/lib/adventure/coast/spotReturn';
import { COAST_QUESTS_ON, questById, readPlayed, readQuests, withPlayed, withQuestTaken, withQuestsChecked } from '@/lib/adventure/coast/zoneQuests';
import type { ZoneSpot } from '@/lib/adventure/coast/zoneLayout';
import { signedOutVisitor } from '../core/visitor';
import { closeCoastEvents, coastEventsFrame, mountCoastEvents } from '@/lib/adventure/coast/coastEventsView';   // quality pass 25 (coast.events, ships 0: registers nothing)
import type { PlaceId } from '@/lib/adventure/world/crossings';
import { Seam, worldSeamsOn } from '@/lib/adventure/world/seam';   // lane/travel (world.seams, ships 0 = nothing mounted)
import { coastGateSpawn } from '@/lib/sanctuary/coastGate';
import { closeCoastGate, coastGateFrame, mountCoastGate } from '@/lib/sanctuary/coastGateView';   // lane/sanctuary-finish: the Sanctuary's gate sign   // the harness sets it from runMode's `guest` on every mount
// improve pass phase 5 (coast.oceanBed): the sea bed and the shore, Venice's way (lib/adventure/coast/zoneSound.ts)
import { SoundKit } from '../audio/SoundKit';
import { playNature } from '../audio/natureSfx';
import { COAST_OCEAN_BED, COAST_RICH_SOUND, CoastSoundscape } from '@/lib/adventure/coast/zoneSound';
// improve pass phase 9 (venue.camClearView): the camera keeps out of the boat, the houses, the palms and the rocks
import { VENUE_CAM_CLEAR_VIEW, type CamBox } from '../adventure/host/camera';
import { boxesNear, keepEyeClear, meshCamBoxes } from '../adventure/host/camBoxes';
// look pass C4 (coast.oceanSurface): the living sea and the shore foam
import { COAST_OCEAN_SURFACE, prepareShoreFoam } from '@/lib/adventure/coast/shoreFoam';
import { oceanLightFor } from '../visual/OceanSurface';
import { MOODS } from '../scene/moods';
import { mountZoneHaze } from '@/lib/adventure/zoneHaze';
// open-world pass phase 1: whose teardown is it (Venice's fix for PR #635's race, which this file still had)
import { SceneScoped } from '@/lib/adventure/venice/hubLifecycle';
// open-world pass phase 2 (coast.rideRule): riding the partner, a ridden mount swims
import { COAST_RIDE_RULE, ZoneRide } from '@/lib/adventure/coast/zoneRide';
// open-world pass phase 3 (coast.wayfinding): where you are, for the page's mini-map
import { COAST_WAYFINDING, zonePos } from '@/lib/adventure/coast/zoneWayfinding';
// lane/world-change (world.change): magic and slams that change the ground
import { coastField, lentLoadout, mountCoastChange, worldChangeOn, type CoastChange } from '@/lib/adventure/coast/zoneChangeOn';
import { readColour, withColour } from '@/lib/adventure/coast/zoneGrey';
import { richProps } from '@/lib/adventure/coast/zoneDressing';
// lane/world-integrate (world.one): what joins the Coast to the rest of the world when it stands in the city's scene
import { oneWorldOn } from '@/lib/adventure/world/oneWorld';
import { Hands } from '@/lib/adventure/world/hands';
import { mountSparring, type SparringMount } from '@/lib/adventure/coast/sparringOn';
import { StoneFoes } from '@/lib/adventure/change/story/foes';
import { walledBy } from '@/lib/adventure/change/wayRound';
import { changeUi } from '@/lib/adventure/change/ui';

export const COAST_MODE_ID = 'coast_zone';
/** The stick's basis latches while held (AdventureMode's rule): below this it lets go. */
const STICK_LATCH = 0.15;
/** How often the spot under the player is looked up (s). */
const SPOT_EVERY = 0.1;

interface St {
  /** The scene this state was built on, and whether it has been closed (closeZone). */
  scene: Scene;
  disposed: boolean;
  /** Phase 2: the zone's riding rules (off with coast.rideRule 0). */
  ride: ZoneRide;
  /** Phase 3: the page's mini-map is fed (coast.wayfinding). */
  wayOn: boolean;
  host: AdventureHost;
  mapper: InputMapper;
  view: ZoneView;
  me: SpawnedCharacter;
  body: TransformNode;
  move: MovementView;
  edge: WaterEdge;
  streamer: ZoneStreamer;
  stickL: { x: number; y: number };
  stickR: { x: number; y: number };
  latchedYaw: number | null;
  preset: string;
  rigKey: string;
  spotSec: number;
  /** Phase B: the partner (its body, its own water's edge, the last catch-up), the creatures, the log. */
  partner: PartnerBody | null;
  partnerEdge: WaterEdge | null;
  keeper: PartnerKeeper;
  herd: CreatureHerd | null;
  creatures: CreatureBodies | null;
  /** open-world pass, phase 6: the gulls overhead (coast.gulls; null at 0) */
  gulls: GullFlock | null;
  /** open-world pass, phase 7: the sea glass (coast.seaGlass; null at 0): the pieces, the found bits, their view */
  finds: { all: readonly Find[]; mask: number; view: FindsView } | null;
  log: LogKeeper;
  creaturesShown: number;
  /** Phase D: the town, the spots this visit offers, the quests. */
  town: ZoneTownView | null;
  spots: readonly ZoneSpot[];
  questsOn: boolean;
  /** Phase F-lite: the zone's own frame cost, in parts (probes read the worst frames: where a hitch comes from). */
  cost: FrameCosts;
  /** improve pass phase 5 (coast.oceanBed): the waves, the gulls, the steps; null with the knob off. */
  sound: CoastSoundscape | null;
  /** open-world pass, phase 9: was the player riding last frame (the mount and dismount cues) */
  wasRiding: boolean;
  offKeys: (() => void) | null;
  /** lane/open-fire (world.showMoves): the moves' looks and sounds here; null = off. */
  show: ShowMoves | null;
  /** lane/homes-cities (homes.coast): your second home; absent = none. */
  home?: CityHome;
  /** lane/world-change: null with world.change 0. */
  change: CoastChange | null;
  /** lane/travel (travel.flow): flying alone over the zone and its sea; null = off. */
  travel: Travel | null;
  /** lane/travel (world.seams): your board here; null = off. */
  board: CoastBoard | null;
  /** lane/travel (travel.coastStrip): the strip and the plane on it; null = off. */
  plane: { it: Plane; view: PlaneView; strip: StripView } | null;
  /** lane/travel (world.seams): this place's end of the crossings; null = off. */
  seam: Seam | null;
  /** improve pass phase 9 (venue.camClearView): the solids' boxes (refreshed as props stream in), those near the player; null = off. */
  cam: { all: CamBox[]; near: CamBox[]; sec: number; town: boolean; pulls: number } | null;
}

/** The clear view's solids are re-read this often (s): the palms and rocks stream in and out with the pieces. */
const CAM_BOXES_EVERY = 1;
/** Only solids this near the player (m) are tested each frame: the camera's follow distance is under 12 m. */
const CAM_BOXES_NEAR = 24;
const COAST_SOLID = /^coast_(prop_|boat$)/;

/** The zone's solids for the clear view: the props and the boat as drawn, the town's houses and market wall, the boat sign. */
function coastCamBoxes(scene: Scene, town: boolean): CamBox[] {
  const all = meshCamBoxes(scene, (n) => COAST_SOLID.test(n));
  if (town) for (const t of townSolids()) all.push({ minX: t.minX, maxX: t.maxX, minY: terrainY((t.minX + t.maxX) / 2, (t.minZ + t.maxZ) / 2) - 1, maxY: t.top + 2, minZ: t.minZ, maxZ: t.maxZ });
  // the boat spot's sign: a billboard 4.2 × 1.1 m turning to face you (zoneView), so its box is its width both ways
  const spot = ZONE_SPOTS[0], y = DECKS[0].y + 3.4;
  all.push({ minX: spot.at[0] - 1 - 2.1, maxX: spot.at[0] - 1 + 2.1, minY: y - 0.55, maxY: y + 0.55, minZ: spot.at[1] - 2.1, maxZ: spot.at[1] + 2.1 });
  return all;
}

/** The worst frames of the zone's update, by its parts (ms), with the time they ran (performance.now) and what streamed. */
export interface FrameCost { at: number; total: number; host: number; life: number; town: number; stream: number; view: number; changed: number }
class FrameCosts {
  readonly worst: FrameCost[] = [];
  note(c: FrameCost): void {
    if (this.worst.length < 10) { this.worst.push(c); this.worst.sort((a, b) => b.total - a.total); return; }
    if (c.total <= this.worst[this.worst.length - 1].total) return;
    this.worst[this.worst.length - 1] = c; this.worst.sort((a, b) => b.total - a.total);
  }
}

/** Each zone's state belongs to the scene that made it and closes with that scene; the page's globals (zoneUi, the probe seam,
 *  the probe's driver) belong to the newest load (lib/adventure/venice/hubLifecycle). */
const zones = new SceneScoped<St>();
const TMP_FWD = new Vector3(), TMP_SUBJECT = new Vector3(), TMP_VEL = new Vector3();

/** What the phone rig (scripts/probes/coast-islands) reads: where the player is and what the streamer is drawing. */
export interface CoastProbe {
  x: number; y: number; z: number; piece: string; full: number; lod: number; far: number; turnedBack: number; view: ZoneViewStats;
  partner: { x: number; z: number; gap: number } | null; catchups: Record<CatchupWhy, number>; creaturesShown: number; logged: number; logStores: number;
  /** Phase F-lite: the zone update's ten worst frames, by part; the town's loads (when they landed). */
  worstFrames: FrameCost[];
  townEvents: Array<{ what: string; at: number }>;
  /** Phase 9: frames the clear view brought the eye in out of a solid (null: venue.camClearView off). */
  camPulls: number | null;
  /** lane/world-change: what is changed now, what it draws, what happened last (null: world.change 0). */
  change: { stamps: { k: string; x: number; z: number; r: number; len: number; yaw: number }[]; draws: number; tris: number; quads: number; last: string } | null;
}
let probeState: St | null = null;
export function coastProbe(): CoastProbe | null {
  const S = probeState;
  if (!S) return null;
  const p = S.host.player.pos, [i, j] = pieceAt(p.x, p.z);
  const q = S.host.partnerActor;
  return {
    x: p.x, y: p.y, z: p.z, piece: `${i},${j}`, full: S.streamer.count('full'), lod: S.streamer.count('lod'), far: S.streamer.count('far'), turnedBack: S.edge.turnedBack, view: S.view.stats(),
    partner: q ? { x: q.pos.x, z: q.pos.z, gap: Math.hypot(q.pos.x - p.x, q.pos.z - p.z) } : null, catchups: { ...S.keeper.counts }, creaturesShown: S.creaturesShown,
    logged: S.log.entries().filter((e) => e.level > 0).length, logStores: S.log.stores,
    worstFrames: S.cost.worst.map((c) => ({ ...c })),
    townEvents: S.town ? S.town.events.map((e) => ({ ...e })) : [],
    camPulls: S.cam ? S.cam.pulls : null,
    change: S.change ? { stamps: S.change.field.list.map((q) => ({ k: q.k, x: q.x, z: q.z, r: q.r, len: q.len, yaw: q.yaw })), ...S.change.view.stats(), last: S.change.events.slice(-4).map((e) => `${e.src}:${e.kind}:${e.ops.join('+')}`).join(' ') } : null,
  };
}

/** No fights yet in the zone: a press that would start one does nothing (the movement sim sees walk, run, jump, dash). The Venice
 *  hub's rule (VeniceHubMode walkOnly), kept here so the zone does not reach into the hub's file. */
export function zoneMoveOnly(inp: MoveInput): MoveInput {
  inp.attackLight = false; inp.attackHeavy = false; inp.lock = false; inp.guardHeld = false;
  inp.magic = false; inp.magicHeld = false; inp.magicSlot = null; inp.focusHeld = false;
  inp.partner = false; inp.fuse = false; inp.ascendHeld = false; inp.descendHeld = false;
  return inp;
}

/**
 * THE PROBE'S DRIVER (scripts/probes/coast-islands/zone-rig.mts): run the player toward a point, the way the headless test walks
 * the host (the move held forward, the yaw on the target), so a scripted walk does not depend on where the camera looks. Only
 * under next dev or an agent run (lib/agentRunHooks); null lets go. It moves nothing a player could not move with the stick.
 */
let driveTo: { x: number; z: number } | null = null;
export function coastProbeDrive(t: { x: number; z: number } | null): void { driveTo = t && devOrAgentHooks() ? { x: t.x, z: t.z } : null; }

/**
 * Close ONE scene's zone: its bodies, town and view. The page's card, log and quests, and the probe seam, are reset only when it
 * was the current zone. (Before: dispose() closed every live zone and reset the page, so a slow first load torn down after a
 * second had started — a quick back-and-forth, React's double mount — closed the newer scene's player, partner, creatures and
 * town, blanked its log and quests, and dropped its "take the quest" handler.) The harness stops the ambient bed on every
 * teardown, so an older zone closing under a newer one asks for the newer one's sea again.
 */
function closeZone(scene: object): void {
  const { state: S, wasCurrent, current } = zones.close(scene);
  if (S && !S.disposed) {
    S.disposed = true;
    S.offKeys?.(); S.offKeys = null; S.show?.dispose(); S.show = null;
    S.travel?.dispose(); S.travel = null; if (S.board) worldPos.reset(); S.board?.dispose(); S.board = null; S.seam?.dispose(); S.seam = null; if (S.plane) { S.host.movement.setCarrier(null); S.plane.view.dispose(); S.plane.strip.dispose(); S.plane = null; }   // lane/travel
    S.move.dispose(); S.view.dispose(); S.partner?.dispose(); S.creatures?.dispose(); S.gulls?.dispose(); S.finds?.view.dispose(); S.town?.dispose();
    S.change?.dispose(); S.home?.dispose();
  }
  closeCoastGate(scene, wasCurrent);   // lane/sanctuary-finish: this scene's gate sign goes with its zone
  closeCoastEvents(scene, wasCurrent);   // quality pass 25: this scene's activity marker goes with its zone
  if (wasCurrent) { zoneUi.reset(); zonePos.reset(); probeState = null; driveTo = null; }
  else if (current?.sound && !current.disposed) SoundKit.startAmbient('ocean');
}

/** The quests to the page, and the "!" over the townsfolk whose quest is on offer. */
function publishQuests(S: ZoneParts, note: { id: string; title: string; at: number } | null): void {
  const qs = S.questsOn ? readQuests(S.log.doc) : [];
  if (zones.isCurrent(S.scene)) zoneUi.setQuests(qs, note ?? zoneUi.getSnapshot().questNote);
  const offers = new Set<string>();
  if (S.questsOn) for (const p of TOWNSFOLK) if (p.questId && qs.find((q) => q.id === p.questId)?.state === 0) offers.add(p.id);
  S.town?.setOffers(offers);
}

/** A taken quest whose thing is now done becomes done (saved), with a note. */
function checkQuests(S: ZoneParts): void {
  let finished: string[] = [];
  S.log.update((sv) => { const r = withQuestsChecked(sv); if (!r) return null; finished = r.finished.map((q) => q.id); return r.save; });
  if (finished.length) { const q = questById(finished[finished.length - 1])!; publishQuests(S, { id: q.id, title: q.title, at: Date.now() }); S.sound?.event('quest'); }
}

function camYawOf(ctx: ModeContext, S: St): number {
  ctx.camDirector.forwardFlatToRef(TMP_FWD);
  const yaw = Math.atan2(TMP_FWD.x, TMP_FWD.z);
  const held = Math.hypot(S.stickL.x, S.stickL.y) >= STICK_LATCH;
  const steering = Math.hypot(S.stickR.x, S.stickR.y) >= STICK_LATCH;
  if (!held) { S.latchedYaw = null; return yaw; }
  if (S.latchedYaw === null || steering) S.latchedYaw = yaw;
  return S.latchedYaw;
}

/** What the zone itself is made of: everything but the player, the input and the camera (which a guest zone borrows). */
type ZoneParts = Pick<St, 'scene' | 'host' | 'ride' | 'wayOn' | 'view' | 'streamer' | 'spotSec' | 'partner' | 'partnerEdge' | 'keeper' | 'herd' | 'creatures' | 'gulls' | 'finds' | 'log' | 'creaturesShown' | 'town' | 'spots' | 'questsOn' | 'cost' | 'sound' | 'cam' | 'change' | 'home'>;

/** The zone's life round the player for one frame: its partner, creatures, gulls, finds, town and streaming. */
function zoneLifeFrame(ctx: ModeContext, S: ZoneParts, dt: number, t0: number, turnedBack: boolean, edgeOn: boolean, riding: boolean): FrameMarks {
  const h = S.host, me = h.player;
  // the partner: its own water's edge, then the catch-up (left behind, in deep water, or after your turn-back)
  const q = h.partnerActor;
  if (q && S.partner) {
    S.partnerEdge?.hold(q, edgeOn && !riding);
    S.keeper.step(me, q, dt, {
      catchupM: feel('coast.partnerCatchupM', COAST_PARTNER_CATCHUP_M), stuckSec: feel('coast.partnerStuckSec', COAST_PARTNER_STUCK_SEC),
      playerTurnedBack: turnedBack, reset: (id) => h.movement.reset(id),
    });
    placeBody(S.partner.root, q);
    S.partner.view.sync(dt);
  }
  const t1 = performance.now();
  if (S.herd && S.creatures) { S.herd.step(dt, { x: me.pos.x, z: me.pos.z, speed: Math.hypot(me.vel.x, me.vel.z) }); S.creaturesShown = S.creatures.frame(dt, S.streamer.tiers); }
  S.gulls?.frame(dt);
  if (S.finds) {
    // sea glass: walk over a piece and it is yours (saved with the log and the quests, in the Adventure save)
    const f = findAt(me.pos.x, me.pos.z, S.finds.mask, S.finds.all);
    if (f && S.log.update((sv) => withFound(sv, f.bit))) {
      S.finds.mask = readFound(S.log.doc);
      S.finds.view.setFound(S.finds.mask);
      const n = foundCount(S.finds.mask, S.finds.all);
      if (zones.isCurrent(S.scene)) zoneUi.setFinds({ found: n, total: S.finds.all.length, last: { n, at: Date.now() } });
      S.sound?.event(n >= S.finds.all.length ? 'glassAll' : 'glass');
    }
    S.finds.view.frame(dt);
  }
  const t2 = performance.now();
  S.town?.update(dt);
  coastEventsFrame(ctx.scene, dt, zones.isCurrent(S.scene));   // quality pass 25 (does nothing unless coast.events registered this scene)
  const t3 = performance.now();

  // streaming: only when the player crosses into another 64 m piece does anything change
  const [pi, pj] = pieceAt(me.pos.x, me.pos.z);
  const changed = S.streamer.step(pi, pj);
  if (changed.length) S.view.stream(S.streamer.tiers, changed);
  S.view.near(pi, pj);   // lane/world-change: nothing with world.change 0
  const t4 = performance.now();
  return { t0, t1, t2, t3, t4, changed: changed.length };
}
interface FrameMarks { t0: number; t1: number; t2: number; t3: number; t4: number; changed: number }

/** What follows the camera and the player: the clear view, the sound, the sea and sky, the spot's card, the log. */
function zoneAfterCamera(ctx: ModeContext, S: ZoneParts, dt: number, m: FrameMarks): void {
  const h = S.host, me = h.player, { t0, t1, t2, t3, t4 } = m;
  if (S.cam) {
    S.cam.sec += dt;
    if (S.cam.sec >= CAM_BOXES_EVERY) { S.cam.sec = 0; S.cam.all = coastCamBoxes(ctx.scene, S.cam.town); if (S.change) S.cam.all.push(...S.change.camBoxes()); }
    if (keepEyeClear(ctx.camera, me.pos, boxesNear(S.cam.all, me.pos.x, me.pos.z, CAM_BOXES_NEAR, S.cam.near))) S.cam.pulls++;
  }
  // lane/homes-cities: after the play camera, so the build camera has the last word. In the air no door of it is yours (lane/travel)
  if (S.home) { S.home.frame(dt); if (inTheAir(me)) S.home.spot(NOWHERE, NOWHERE, dt); else S.home.spot(me.pos.x, me.pos.z, dt); }
  if (S.sound) { ctx.camDirector.forwardFlatToRef(TMP_FWD); S.sound.update(dt, { x: me.pos.x, z: me.pos.z, speed: Math.hypot(me.vel.x, me.vel.z), grounded: me.grounded }, Math.atan2(TMP_FWD.x, TMP_FWD.z)); }
  const t5 = performance.now();
  S.view.frame(ctx.camera.position.x, ctx.camera.position.z, dt);
  const t6 = performance.now();
  S.cost.note({ at: Math.round(t0), total: +(t6 - t0).toFixed(1), host: +(t1 - t0).toFixed(1), life: +(t2 - t1).toFixed(1), town: +(t3 - t2).toFixed(1), stream: +(t4 - t3).toFixed(1), view: +(t6 - t5).toFixed(1), changed: m.changed });

  S.spotSec += dt;
  if (S.spotSec >= SPOT_EVERY) {
    S.spotSec = 0;
    const down = atStreetDoor(me, Math.max(0, terrainY(me.pos.x, me.pos.z)));
    const spotNow = down ? spotAtAll(me.pos.x, me.pos.z, S.spots) : null;   // lane/travel: not from the air
    if (spotNow && spotNow.id !== zoneUi.getSnapshot().spot?.id) S.sound?.event('spot');
    zoneUi.setSpot(spotNow);
    if (S.wayOn) zonePos.set(me.pos.x, me.pos.z, me.facingYaw);
    if (worldSeamsOn()) worldPos.set('coast', me.pos.x, me.pos.z, me.facingYaw);   // lane/travel: the one map
    if (S.ride.on) zoneUi.setRide(S.ride.ui(me, h.partnerActor, h.partnerDefNow()));
    if (!down) coastGateFrame(ctx.scene, NOWHERE, NOWHERE);
    else coastGateFrame(ctx.scene, me.pos.x, me.pos.z);   // lane/sanctuary-finish: at the Sanctuary's gate sign?
    // the creature log: seen within coast.logSeenM, met within coast.logMeetM (a log only moves up)
    if (S.herd) {
      const seenM = feel('coast.logSeenM', COAST_LOG_SEEN_M), meetM = feel('coast.logMeetM', COAST_LOG_MEET_M);
      for (const c of S.herd.near(me.pos.x, me.pos.z, seenM)) {
        const met = Math.hypot(c.x - me.pos.x, c.z - me.pos.z) <= meetM;
        const note = S.log.note(c.id, met ? 2 : 1);
        if (note) { zoneUi.setLog(S.log.entries(), note); S.sound?.event(note.level === 2 ? 'met' : 'seen'); }
      }
    }
    if (S.questsOn) checkQuests(S);
  }
}

/**
 * THE COAST AS A GUEST (lane/travel, world.seams; docs/WORLD-SEAMS.md): the zone built into the scene of the place you are flying in, a few
 * milliseconds a frame, round the player who is already there. It draws nothing until show(true). No second engine, body, camera or sound bed.
 * Your partner joins the host when you arrive and leaves it when you go (zoneFollower.ts). `wingHere`: the one you whistled for is with you.
 * Left out against the zone's own page: the haze (the evening is the city's), the weather.
 */
export interface CoastGuest { /** everything it drew hangs here */ readonly root: TransformNode; readonly source: WorldSource; readonly landing: { pos: { x: number; y: number; z: number }; yaw: number }; /** your board's pace here */ rideTop(): number | undefined; /** lane/world-integrate (world.one): the Coast's magic at your presses, your home's build tool, the sparring ring; null, or absent, without it */ pad: { keep(i: MoveInput): void; give(i: MoveInput): void } | null; homeInput?(e: FelInput): boolean; readonly spar?: SparringMount | null; show(on: boolean): void; frame(dt: number): void; dispose(): void }

/** Flying, or in the plane off the ground. */
const inTheAir = (a: { state: string; grounded: boolean }): boolean => a.state === 'flight' || (a.state === 'riding' && !a.grounded);

export async function mountCoastGuest(ctx: ModeContext, host: AdventureHost, nextFrame: () => Promise<void>, rider: HubRider | null = null, wingHere: () => boolean = () => false): Promise<CoastGuest | null> {
  const scene = ctx.scene;
  const root = new TransformNode('coast_place', scene);
  root.setEnabled(false);
  /** Whatever this step made without a parent hangs under the zone, so one switch hides it. */
  const mine = <T>(step: () => T): T => {
    const had = new Set<unknown>(scene.rootNodes), out = step();
    for (const n of [...scene.rootNodes]) if (!had.has(n) && n !== root && 'setEnabled' in n && !('getProjectionMatrix' in n) && !('includedOnlyMeshes' in n)) n.parent = root;
    return out;
  };
  const steps = <T>(it: Generator<void, T>): Generator<void, T> => ({ next: () => mine(() => it.next()), return: (v: T) => it.return(v), throw: (e: unknown) => it.throw(e), [Symbol.iterator]() { return this; } }) as Generator<void, T>;
  const build = <T>(it: Generator<void, T>): Promise<T> => inTurns(steps(it), nextFrame);
  const on = (id: string, d: number): boolean => feel(id, d) >= 0.5;

  const townOn = on('coast.townOn', COAST_TOWN_ON), sportsOn = on('coast.sportsOn', COAST_SPORTS_ON), questsOn = townOn && on('coast.questsOn', COAST_QUESTS_ON);
  setZoneGrow(on('coast.zoneGrow', COAST_ZONE_GROW));
  // lane/world-integrate what the zone's own page has and a guest left out until now: magic that changes its ground (world.change), and your home here (homes.coast). Only the sparring ring asks for world.one
  const one = oneWorldOn(), first = firstDrawsOf(scene), changeField = worldChangeOn() ? coastField(on('coast.seaGlass', COAST_SEA_GLASS)) : null;
  const homeHere = homesCoastOn() && mayHave('coast', { flags: readDeviceStory()?.flags ?? null, weeks: homeUi.weeks }, homesUnlocksOn(), false).open;
  layCoastPlot(homeHere ? COAST_PLOT.rect : null);
  const letGo = (): void => { if (changeField) dropGroundChange(changeField); if (homeHere) layCoastPlot(null); };
  scene.onDisposeObservable.addOnce(letGo);
  setMaskOnePerFrame(scene, true);   // the townsfolk are fitted a step a frame, one at a time
  await inTurns(zonePiecesSteps(), nextFrame);
  await nextFrame();
  const oceanOn = on('coast.oceanSurface', COAST_OCEAN_SURFACE);
  if (oceanOn) await build(prepareShoreFoam());
  const mood = ctx.lights?.mood ?? 'daylight', M = MOODS[mood] ?? MOODS.daylight;
  const light = oceanOn ? oceanLightFor(mood, M.sunDir, M.sun, (scene.metadata as { felTier?: string } | undefined)?.felTier ?? 'desktop') : null;
  const detail = on('coast.assetDetail', COAST_ASSET_DETAIL);
  const view = await build(zoneViewSteps(scene, { streamOn: on('coast.streamOn', COAST_STREAM_ON), sliced: true, later: true, prewarm: false, ocean: oceanOn ? (light ? { light } : {}) : null, rich: on('coast.richGround', COAST_RICH_GROUND), detail, oneFar: !!changeField, postsInDeck: on('coast.postsInDeck', COAST_POSTS_IN_DECK) }));
  await nextFrame();
  if (scene.isDisposed) { view.dispose(); return null; }
  const town = townOn ? await build(zoneTownSteps(scene, { townsfolk: Math.round(feel('coast.townsfolk', COAST_TOWNSFOLK)), sports: sportsOn, heavyAfterSec: feel('coast.townLoadAfterSec', COAST_TOWN_LOAD_AFTER_SEC), prewarm: false, detail, ahead: (m) => first.add(m) })) : null;
  await nextFrame();
  // lane/world-on: the market and the townsfolk start to come while you are still over the sea, one at a time and out of sight, so that they stand there when you look at the town
  const strip = travelCoastStripOn() ? mine(() => mountStripView(scene, root, COAST_STRIP)) : null;   // lane/travel
  const herd = on('coast.creaturesOn', COAST_CREATURES_ON) ? new CreatureHerd(undefined, on('coast.creatureAware', COAST_CREATURE_AWARE)) : null;
  const creatures = herd ? new CreatureBodies(scene, herd, true) : null;
  while (creatures && mine(() => creatures.grow())) await nextFrame();
  const gullN = Math.round(feel('coast.gulls', COAST_GULLS));
  const gulls = gullN > 0 ? mine(() => new GullFlock(scene, gullN)) : null;
  const log = new LogKeeper({ now: () => Date.now(), policy: adventureSavePolicy({ signedIn: !signedOutVisitor() }) });
  const mask = readFound(log.doc);
  const finds = on('coast.seaGlass', COAST_SEA_GLASS) ? mine(() => ({ all: zoneFinds(), mask, view: new FindsView(scene, zoneFinds(), mask) })) : null;
  await nextFrame();
  await view.ready;   // the palms and the rocks
  if (scene.isDisposed) return null;
  mine(() => { for (const n of [...scene.rootNodes]) if (n !== root && /^coast_/.test(n.name)) n.parent = root; });
  // the palms and rocks are set out round the Landing while the zone is still out of sight, a kind a frame: a kind's first placing compiles it
  const streamer = new ZoneStreamer({ full: Math.round(feel('coast.streamFull', COAST_STREAM_FULL)), lod: Math.round(feel('coast.streamLod', COAST_STREAM_LOD)), keep: Math.round(feel('coast.streamKeep', COAST_STREAM_KEEP)) });
  const dock = buildCoastWorld({ town: townOn }).spawn.pos;
  streamer.step(...pieceAt(dock.x, dock.z));
  view.stream(streamer.tiers, zonePieces().map((p) => p.key));
  view.near(...pieceAt(dock.x, dock.z));
  while (view.stats().pending) { mine(() => view.frame(ctx.camera.position.x, ctx.camera.position.z, 0)); await nextFrame(); if (scene.isDisposed) return null; }
  // lane/world-on: the partner that walks with you, as on the zone's own page: the save's, or the loaned one; another picked in the garden is built when you come back
  const partnerOf = (): PartnerDef | null => (on('coast.partnerOn', COAST_PARTNER_ON) && !host.partnerActor ? zonePartner(log.doc).partner : null);
  const looksOf = (d: PartnerDef | null): string => (d ? JSON.stringify([d.id, d.kind, d.element, d.creature, d.character]) : '');
  let mate: { looks: string; walk: ZoneFollower; body: PartnerBody | null } | null = null;
  const dropMate = (): void => { mate?.walk.leave(); mate?.body?.dispose(); mate = null; };
  const mountMate = async (): Promise<void> => {
    const def = partnerOf(), looks = looksOf(def);
    if ((mate?.looks ?? '') === looks) return;
    dropMate();
    if (!def) return;
    const m = (mate = { looks, walk: new ZoneFollower(host, def), body: null as PartnerBody | null });
    const body = await mine(() => mountPartnerBody(scene, host, def, COAST_MODE_ID, m.walk.actor, { ...emptyAdventureSave(0), story: log.doc.story, partner: def }));
    if (mate !== m || scene.isDisposed) { body?.dispose(); return; }
    m.body = body;   // frame() shows and hides it
  };
  await mountMate();
  if (scene.isDisposed) return null;
  await nextFrame();
  // and every other material, a few milliseconds a frame
  await prewarmInSlices({ isDisposed: false, meshes: root.getChildMeshes(false) }, nextFrame);
  if (scene.isDisposed) return null;

  const bare = buildCoastWorld({ town: townOn, ...(changeField ? { clear: (a, b) => changeField.clear(a, b) } : {}) });
  const homeWorld = homeHere ? withHomeWorld({ source: bare.source }, COAST_PLOT) : null, src = homeWorld?.source ?? bare.source;
  const world = changeField || homeWorld ? { ...bare, source: { ...src, walled: (a: Parameters<typeof walledBy>[1], b: Parameters<typeof walledBy>[2]) => !!changeField && walledBy(changeField, a, b) } } : bare;
  const S: ZoneParts = {
    scene, host, ride: new ZoneRide(0), wayOn: on('coast.wayfinding', COAST_WAYFINDING), view, spotSec: SPOT_EVERY,
    streamer,
    partner: null, partnerEdge: null, keeper: new PartnerKeeper(), herd, creatures, gulls, finds, log, creaturesShown: 0, town, change: null,
    spots: ALL_SPOTS.filter((x) => (x.kind === 'sport' ? sportsOn : x.kind === 'person' ? townOn && TOWNSFOLK.indexOf(x as (typeof TOWNSFOLK)[number]) < Math.round(feel('coast.townsfolk', COAST_TOWNSFOLK)) : true)),
    questsOn, cost: new FrameCosts(),
    sound: on('coast.oceanBed', COAST_OCEAN_BED) ? new CoastSoundscape((name, o) => { if (name === 'wave' || name === 'gull' || name === 'chirp') playNature(name, o); else SoundKit.play(name, o); }, Math.random, on('coast.richSound', COAST_RICH_SOUND)) : null,
    cam: on('venue.camClearView', VENUE_CAM_CLEAR_VIEW) ? { all: [], near: [], sec: CAM_BOXES_EVERY, town: townOn, pulls: 0 } : null,
  };
  const edge = new WaterEdge(world.spawn.pos);
  let shown = false, board: CoastBoard | null = null;
  if (changeField) S.change = mine(() => mountCoastChange(scene, host, {
    field: changeField, ground: view.ground, dressing: view.dressing, juice: ctx.juice, animals: () => S.herd?.states ?? [], active: () => shown, busy: () => host.player.state === 'riding',
    colour: { mask: readColour(log.doc), back: (h, done, of) => { log.update((sv) => withColour(sv, h.bit)); S.sound?.event(done >= of ? 'glassAll' : 'glass'); } },
    extraProps: on('coast.richGround', COAST_RICH_GROUND) ? (strip ? offCoastStrip(richProps()) : richProps()) : [],
  }));
  await nextFrame();
  if (homeWorld && rider) S.home = mine(() => mountCoastHome({ scene, parent: new TransformNode('coast_home', scene), tier: (scene.metadata as { felTier?: string } | undefined)?.felTier ?? 'desktop', player: host.player, world: homeWorld.home, build: homesBuildOn(), body: rider.body, rider, away: () => !shown, recam: () => { const p = host.player.pos, y = host.player.facingYaw; ctx.camDirector.snapTo(new Vector3(p.x, p.y, p.z), new Vector3(p.x + Math.sin(y) * 6, p.y + 1, p.z + Math.cos(y) * 6)); } }));
  const spar = one ? mine(() => mountSparring(scene, host, (l) => changeUi.say(l))) : null, foes = changeField && one ? new StoneFoes(host, changeField, terrainY) : null, hands = changeField ? new Hands(host.loadout) : null;
  await first.add(root.getChildMeshes(false)); if (scene.isDisposed) return null;   // drawn once out of sight, a look a frame, before you may come
  let tFoes = host.tSec;
  const offFoes = foes ? host.onTick(() => { const dt = host.tSec - tFoes; tFoes = host.tSec; if (shown) foes.step(dt); }) : null;
  return {
    root, source: world.source,
    rideTop: () => board?.top(),
    pad: S.change, homeInput: (e) => S.home?.input(e) ?? false, spar,
    landing: world.spawn,
    show(v) {
      if (v === shown) return;
      shown = v; root.setEnabled(v);
      board?.dispose(); board = v && rider ? mountCoastBoard(scene, root, rider) : null;   // the city's own board view rests meanwhile
      if (v) hands?.lend(lentLoadout()); else { hands?.back(); spar?.leave(); mate?.walk.leave(); mate?.body?.root.setEnabled(false); }   // lane/world-integrate: the Coast's spells are lent
      if (!v) { zones.close(scene); zoneUi.reset(); zonePos.reset(); worldPos.reset(); return; }
      log.reload();   // another place (the garden) may have saved since: never write an older copy back over it
      void mountMate().catch((e) => console.warn('[FEL-COAST] the partner did not come', e));
      zones.begin(scene);
      zoneUi.reset(); zonePos.reset();
      zoneUi.setLog(log.entries(), null);
      if (S.finds) zoneUi.setFinds({ found: foundCount(S.finds.mask, S.finds.all), total: S.finds.all.length, last: null });
      if (sportsOn) zoneUi.setPlayed(readPlayed(log.doc, SPORT_SPOTS.map((x) => x.id)));
      if (questsOn) { zoneUi.onTakeQuest((id) => { if (log.update((sv) => withQuestTaken(sv, id))) publishQuests(S, null); }); checkQuests(S); }
      publishQuests(S, null);
    },
    frame(dt) {
      if (!shown) return;
      const me = host.player, edgeOn = on('coast.deepWaterTurnBack', COAST_DEEP_WATER_TURN_BACK), t0 = performance.now();
      const turned = edge.hold(me, edgeOn && me.state !== 'flight' && me.state !== 'riding');   // lane/travel: nor the plane (nothing else is ridden here)
      board?.frame(dt, me.pos.x, me.pos.z);
      if (mate?.body) {
        const by = mate.walk.frame({ dt, edgeOn, turnedBack: turned, catchupM: feel('coast.partnerCatchupM', COAST_PARTNER_CATCHUP_M), stuckSec: feel('coast.partnerStuckSec', COAST_PARTNER_STUCK_SEC), wing: wingHere() });
        if (mate.body.root.isEnabled(false) !== by) mate.body.root.setEnabled(by);
        if (by) { placeBody(mate.body.root, mate.walk.actor); mate.body.view.sync(dt); }
      }
      mine(() => { S.change?.frame(dt); spar?.frame(dt); });
      mine(() => { zoneAfterCamera(ctx, S, dt, zoneLifeFrame(ctx, S, dt, t0, turned, edgeOn, false)); });
    },
    dispose() {
      dropMate(); hands?.back(); offFoes?.(); spar?.dispose(); S.change?.dispose(); S.home?.dispose(); letGo();
      shown = false; board?.dispose(); board = null;
      strip?.dispose(); view.dispose(); creatures?.dispose(); gulls?.dispose(); finds?.view.dispose(); town?.dispose();
      root.dispose(false, false);
    },
  };
}

export const CoastZoneMode: ModeDefinition = {
  modeId: COAST_MODE_ID,
  // lane/travel (world.seams): one sun over both shores, the city's; off = the Coast's own daylight
  get mood() { return worldSeamsOn() ? 'goldenHour' as const : 'daylight' as const; },
  backdrop: 'ocean',
  camPreset: 'runner',

  async load(ctx: ModeContext) {
    const scene = ctx.scene;
    zones.begin(scene);   // the current zone from now: an older one closing later must not reset the page
    zoneUi.reset(); zonePos.reset();
    // phase D: the town and the sports spots; a game opened from a spot comes back to it (`?spot=`, spotReturn.ts)
    const townOn = feel('coast.townOn', COAST_TOWN_ON) >= 0.5;
    const sportsOn = feel('coast.sportsOn', COAST_SPORTS_ON) >= 0.5;
    const questsOn = townOn && feel('coast.questsOn', COAST_QUESTS_ON) >= 0.5;
    // phase F-lite: the four pieces past Reef Rock (open sea, the sandbank, Gull Key), before anything reads the layout
    setZoneGrow(feel('coast.zoneGrow', COAST_ZONE_GROW) >= 0.5);
    // lane/homes-cities (homes.coast, 0 = none): your second home's plot, before anything reads the layout; earned if homes.unlocks says so
    const homeHere = homesCoastOn() && mayHave('coast', { flags: readDeviceStory()?.flags ?? null, weeks: homeUi.weeks }, homesUnlocksOn(), false).open;
    layCoastPlot(homeHere ? COAST_PLOT.rect : null); if (homeHere) scene.onDisposeObservable.addOnce(() => layCoastPlot(null));
    const back = sportsOn && typeof window !== 'undefined' ? spotFromSearch(window.location.search) : null;
    const ride = new ZoneRide(Math.round(feel('coast.rideRule', COAST_RIDE_RULE)));
    const changeField = worldChangeOn() ? coastField(feel('coast.seaGlass', COAST_SEA_GLASS) >= 0.5) : null;   // lane/world-change
    if (changeField) scene.onDisposeObservable.addOnce(() => dropGroundChange(changeField));
    const bare = buildCoastWorld({ ...(changeField ? { clear: (a, b) => changeField.clear(a, b) } : {}), town: townOn, spawn: back ? returnSpawnFor(back) : typeof window !== 'undefined' ? coastGateSpawn(window.location.search, terrainY) : null,   // lane/travel: back from the Sanctuary, beside its sign
      swim: ride.on ? () => ride.swimming : undefined });
    const homeWorld = homeHere ? withHomeWorld({ source: bare.source }, COAST_PLOT) : null, world = homeWorld ? { ...bare, source: homeWorld.source } : bare;   // lane/homes-cities
    // the Adventure save (the log lives in it; the party's partner comes from it), read once; a guest's stays on the device
    const log = new LogKeeper({ now: () => Date.now(), policy: adventureSavePolicy({ signedIn: !signedOutVisitor() }) });
    // one partner (owner 2026-11-17): the save's own, or the Adventure's default creature on loan (never written back)
    const partnerOn = feel('coast.partnerOn', COAST_PARTNER_ON) >= 0.5;
    const pick = partnerOn ? zonePartner(log.doc) : { partner: null, loaned: false };
    const party = { ...emptyAdventureSave(0), partner: pick.partner };
    const partnerSpawn = { pos: besidePlayer(world.spawn.pos, world.spawn.yaw, { x: 0, y: 0, z: 0 }), yaw: world.spawn.yaw };
    ride.groundAt = (x, z) => world.source.groundY(x, z);   // quality wave 16: where a turned-back pair is put down
    // lane/travel (world.seams): the travel button is your board here too, where it does not already mean your partner's back
    const boardOn = worldSeamsOn() && travelFlowOn() && !ride.on;
    let boardNow: CoastBoard | null = null;
    // solidAir, flow: lane/travel; the loadout and the targets: world-change (its buttons name its four spells) before open-fire
    const host = new AdventureHost({ world: showGround(world.source, 'coast'), save: party, playerSpawn: world.spawn, partnerSpawn, band: ctx.prqBand ?? null, mountSpecOf: ride.specOf(), solidAir: true, ...(boardOn ? { rideTopOf: (a: { kind: string }) => (a.kind === 'player' ? boardNow?.top() : undefined) } : {}), ...(travelFlowOn() ? { flow: () => true } : {}), ...(changeField ? { loadout: lentLoadout() } : showMovesOn() ? { loadout: storySpells() } : {}) });

    // the place first, around where you arrive (the plan's "you and your 3 × 3 first" loading rule)
    const streamOn = feel('coast.streamOn', COAST_STREAM_ON) >= 0.5;
    // give the page a turn between the heavy steps (a tap on the way back is answered while the zone loads)
    const breathe = () => new Promise<void>((r) => setTimeout(r, 0));
    await breathe();
    const prewarm = feel('coast.prewarmLate', COAST_PREWARM_LATE) >= 0.5;
    const ocean = feel('coast.oceanSurface', COAST_OCEAN_SURFACE) >= 0.5 ? (() => {
      const mood = ctx.lights?.mood ?? 'daylight', M = MOODS[mood] ?? MOODS.daylight;
      const light = oceanLightFor(mood, M.sunDir, M.sun, (scene.metadata as { felTier?: string } | undefined)?.felTier ?? 'desktop');
      return light ? { light } : {};
    })() : null;
    const assetDetail = feel('coast.assetDetail', COAST_ASSET_DETAIL) >= 0.5;
    const view = mountZoneView(scene, { streamOn, sliced: feel('coast.streamSliced', COAST_STREAM_SLICED) >= 0.5, prewarm, ocean, rich: feel('coast.richGround', COAST_RICH_GROUND) >= 0.5, detail: assetDetail, oneFar: worldChangeOn(), postsInDeck: feel('coast.postsInDeck', COAST_POSTS_IN_DECK) >= 0.5 });
    mountZoneHaze(scene, 'coast');   // the depth pass, phase 8 (look.zoneHaze; 0 = the mood's haze, today)
    await breathe();
    const streamer = new ZoneStreamer({
      full: Math.round(feel('coast.streamFull', COAST_STREAM_FULL)),
      lod: Math.round(feel('coast.streamLod', COAST_STREAM_LOD)),
      keep: Math.round(feel('coast.streamKeep', COAST_STREAM_KEEP)),
    });
    const [pi, pj] = pieceAt(world.spawn.pos.x, world.spawn.pos.z);
    streamer.step(pi, pj);
    view.stream(streamer.tiers, zonePieces().map((p) => p.key));
    view.near(pi, pj);
    await breathe();

    // the player: the Creator's look through the identity layer, at the hoops builder's playing height (drawing only)
    const body = new TransformNode('coast_player', scene);
    const pose = new TransformNode('coast_player_pose', scene);
    pose.parent = body;
    const me = await CharacterPipeline.spawnPlayer(scene, DUNK_CONFIG.heroUrl, { position: Vector3.Zero(), yawRad: 0, startClip: 'idle_stand', modeId: COAST_MODE_ID });
    installSafePlay(me.animator, COAST_MODE_ID);
    me.root.parent = pose; me.root.position.set(0, 0, 0); me.root.rotation.set(0, 0, 0);
    void loadRatedTuning(scene.metadata).then((r) => {
      const k = ratedLookScale(r);
      // quality pass 9 (chars.heightOneSource, 0 = the old call exactly): the playing height replaces the Closet height, not times it
      if (shouldDrawPlayingHeight(k, r.why === 'rated') && !scene.isDisposed) applyDrawnHeight(me, k, applyProportions);
    }).catch(() => { /* today's height */ });
    const moves = travelMovesOn() ? new TravelMoves((x, z) => world.source.groundY(x, z)) : null;   // lane/travel
    const move = bindMovementView({ animator: me.animator, poseNode: pose, actor: () => host.world.actors.get(host.playerId), telemetry: () => host.movement.inspect(host.playerId), clock: () => host.tSec, flyPoses: travelPosesOn(), moves });

    await breathe();
    const partner = pick.partner ? await mountPartnerBody(scene, host, pick.partner, COAST_MODE_ID) : null;
    // torn down while it loaded: stop here, and touch nothing of the page's (a newer zone may own it)
    if (scene.isDisposed) { partner?.dispose(); move.dispose(); view.dispose(); return; }
    /** Is this load still the page's zone? Only then does it write the page's globals (no await follows this line). */
    const current = zones.isCurrent(scene);
    const herd = feel('coast.creaturesOn', COAST_CREATURES_ON) >= 0.5 ? new CreatureHerd(undefined, feel('coast.creatureAware', COAST_CREATURE_AWARE) >= 0.5) : null;
    const creatures = herd ? new CreatureBodies(scene, herd) : null;
    const gullCount = Math.round(feel('coast.gulls', COAST_GULLS));
    const gulls = gullCount > 0 ? new GullFlock(scene, gullCount) : null;
    const glassOn = feel('coast.seaGlass', COAST_SEA_GLASS) >= 0.5;
    const glassMask = readFound(log.doc);
    const finds = glassOn ? { all: zoneFinds(), mask: glassMask, view: new FindsView(scene, zoneFinds(), glassMask) } : null;

    const mapper = createInputMapper({ bindings: loadBindings() });
    const S: St = {
      scene, disposed: false, ride, wayOn: feel('coast.wayfinding', COAST_WAYFINDING) >= 0.5,
      host, mapper, view, me, body, move, edge: new WaterEdge(world.spawn.pos), streamer,
      stickL: { x: 0, y: 0 }, stickR: { x: 0, y: 0 }, latchedYaw: null, preset: 'runner', rigKey: '', spotSec: SPOT_EVERY,
      partner, partnerEdge: host.partnerActor ? new WaterEdge(host.partnerActor.pos) : null, keeper: new PartnerKeeper(),
      herd, creatures, gulls, finds, log, creaturesShown: 0, town: null, spots: ALL_SPOTS, questsOn: false, cost: new FrameCosts(), sound: null, wasRiding: false, offKeys: null, show: mountShowMoves(scene, host, 'coast', world.source, ctx.juice), change: null, seam: null, plane: null, travel: travelFlowOn() ? new Travel(() => host.player, boardOn ? rideUi : null) : null, board: null,
      cam: feel('venue.camClearView', VENUE_CAM_CLEAR_VIEW) >= 0.5 ? { all: [], near: [], sec: CAM_BOXES_EVERY, town: townOn, pulls: 0 } : null,
    };
    if (homeWorld) S.home = mountCoastHome({ scene, parent: new TransformNode('coast_home', scene), tier: (scene.metadata as { felTier?: string } | undefined)?.felTier ?? 'desktop', player: host.player, world: homeWorld.home, build: homesBuildOn(), body, rider: { animator: me.animator, body, model: me.root, clip: () => move.clip }, away: () => false, recam: () => { const p = host.player.pos, y = host.player.facingYaw; ctx.camDirector.snapTo(new Vector3(p.x, p.y, p.z), new Vector3(p.x + Math.sin(y) * 6, p.y + 1, p.z + Math.cos(y) * 6)); } });   // lane/homes-cities
    // the sea, not the stadium: the zone asks for its bed in load (so the harness's mood bed stays off), then the shore ticks in update
    if (feel('coast.oceanBed', COAST_OCEAN_BED) >= 0.5) {
      if (current) SoundKit.startAmbient('ocean');
      S.sound = new CoastSoundscape((name, o) => { if (name === 'wave' || name === 'gull' || name === 'chirp') playNature(name, o); else SoundKit.play(name, o); }, Math.random, feel('coast.richSound', COAST_RICH_SOUND) >= 0.5);
    }
    if (current) zoneUi.setLog(log.entries(), null);
    if (current && finds) zoneUi.setFinds({ found: foundCount(finds.mask, finds.all), total: finds.all.length, last: null });
    // back from a spot's game: it counts as played there (the beach net's quest)
    // (open-world pass, phase 8: only with the end screen's ticket — a typed `?spot=` address is an arrival, not a match)
    if (back && (feel('coast.playedProof', COAST_PLAYED_PROOF) < 0.5 || arrivalPlayed(back, Date.now()))) log.update((sv) => withPlayed(sv, back, (id) => !!sportSpotById(id)));
    if (current && sportsOn) zoneUi.setPlayed(readPlayed(log.doc, SPORT_SPOTS.map((x) => x.id)));
    S.town = townOn ? mountZoneTownView(scene, { townsfolk: Math.round(feel('coast.townsfolk', COAST_TOWNSFOLK)), sports: sportsOn, heavyAfterSec: feel('coast.townLoadAfterSec', COAST_TOWN_LOAD_AFTER_SEC), prewarm, detail: assetDetail }) : null;
    mountCoastGate(scene);   // lane/sanctuary-finish (sanctuary.coastDoorOn): the Sanctuary's gate sign by the Landing (nothing with it off)
    mountCoastEvents(scene, () => host.player);   // quality pass 25 (coast.events): the Coast's three activities (nothing with it off)
    S.spots = ALL_SPOTS.filter((x) => (x.kind === 'sport' ? sportsOn : x.kind === 'person' ? townOn && TOWNSFOLK.indexOf(x as (typeof TOWNSFOLK)[number]) < Math.round(feel('coast.townsfolk', COAST_TOWNSFOLK)) : true));
    S.questsOn = questsOn;
    if (questsOn) {
      if (current) zoneUi.onTakeQuest((id) => { if (S.log.update((sv) => withQuestTaken(sv, id))) publishQuests(S, null); });
      checkQuests(S);
    }
    publishQuests(S, null);
    if (changeField) S.change = mountCoastChange(scene, host, {
      field: changeField, ground: view.ground, dressing: view.dressing, juice: ctx.juice, animals: () => S.herd?.states ?? [],
      colour: { mask: readColour(log.doc), back: (h, done, of) => { log.update((sv) => withColour(sv, h.bit)); S.sound?.event(done >= of ? 'glassAll' : 'glass'); } },
      extraProps: feel('coast.richGround', COAST_RICH_GROUND) >= 0.5 ? (travelCoastStripOn() ? offCoastStrip(richProps()) : richProps()) : [],
    });
    host.setInputSource(host.playerId, (out) => {
      mapper.fill(out, { camYaw: camYawOf(ctx, S), state: host.player.state });
      if (driveTo) { const p = host.player.pos; out.camYaw = Math.atan2(driveTo.x - p.x, driveTo.z - p.z); out.move.x = 0; out.move.y = 1; }
      const raw = { fuse: out.fuse, ascendHeld: out.ascendHeld, descendHeld: out.descendHeld };
      S.change?.keep(out);
      showMovesFilter(out, zoneMoveOnly, !!S.show, !!zoneUi.getSnapshot().spot || !!S.plane?.it.flown);
      if (!S.plane?.it.flown) S.change?.give(out);   // its hands are on the stick
      const inOrBy = !!S.plane && !host.player.ridingId && (S.plane.it.flown || S.plane.it.near(host.player.pos));   // the plane's button, not the partner's
      S.travel?.input(out, S.plane && host.player.ridingId ? { ...raw, fuse: false } : raw);   // lane/travel: L1 lets a flyer down
      ride.input(out, inOrBy ? { fuse: false, ascendHeld: false, descendHeld: false } : raw, host.player);   // the mount / dismount press, and up / down on a flying mount (nothing with the knob off)
    });
    ctx.heroRef.current = body;   // the harness frames and checks the player by it (FrameGuard assertSpawned)
    zones.open(scene, S);
    scene.onDisposeObservable.addOnce(() => closeZone(scene));
    if (current) probeState = S;
    S.offKeys = bindAdventureKeys((e) => ctx.input.emit(e), undefined, (ev) => lockKey(mapper, ev));   // lane/open-fire: the 2 key rides, as the page says (nothing listened to it here)
    if (boardOn) boardNow = S.board = mountCoastBoard(scene, view.root, { animator: me.animator, body, model: me.root, clip: () => move.clip, ...boardOut(moves, me.animator) });   // lane/travel
    if (worldSeamsOn()) S.seam = new Seam<PlaceId>('coast', host, scene, ctx.camera, ctx.camDirector, move);   // lane/travel
    if (travelCoastStripOn() && S.travel) {   // lane/travel
      const phone = (scene.metadata as { felTier?: string } | undefined)?.felTier === 'mobile', it = new Plane(COAST_STRIP, phone ? PLANE.topPhone : PLANE.topDesk);
      it.hugs = true;
      host.movement.setCarrier(it); S.travel.usePlane(it);
      S.plane = { it, view: mountPlaneView(scene, view.root, it, { body, model: me.root }, phone), strip: mountStripView(scene, view.root, COAST_STRIP) };
    }
    placeBody(body, host.player);
    // the camera starts behind the player: on the dock looking out at Palm Key and the bridge, or, back from a game, at its spot
    const isl = ISLANDS[0], came = back ? sportSpotById(back) : undefined;
    const look = came ? new Vector3(came.at[0], host.player.pos.y + 1, came.at[1]) : new Vector3(isl.at[0], 2, isl.at[1]);
    ctx.camDirector.keepInView = OPEN_WORLD_IN_VIEW;   // lane/travel
    ctx.camDirector.snapTo(new Vector3(host.player.pos.x, host.player.pos.y, host.player.pos.z), look);
    view.frame(ctx.camera.position.x, ctx.camera.position.z, 0);
  },

  onInput(ctx: ModeContext, e: FelInput) {
    const S = zones.get(ctx.scene);
    if (!S) return;
    if (S.home?.input(e)) { S.stickL.x = S.stickL.y = S.stickR.x = S.stickR.y = 0; if (e.t === 'stick') S.mapper.onInput({ ...e, x: 0, y: 0 }); return; }   // lane/homes-cities: the build tool has it, and you stand still
    if (e.t === 'stick') { const s = e.side === 'L' ? S.stickL : S.stickR; s.x = e.x; s.y = e.y; }
    S.mapper.onInput(e);
  },

  update(ctx: ModeContext, dt: number) {
    const S = zones.get(ctx.scene);
    if (!S) return;
    const h = S.host;
    const t0 = performance.now();
    h.frame(dt);
    const me = h.player;
    const edgeOn = feel('coast.deepWaterTurnBack', COAST_DEEP_WATER_TURN_BACK) >= 0.5;
    // a ridden mount swims (zoneRide): the water's edge is not run on the pair while you ride
    const riding = S.ride.after(me);
    // quality wave 16: a flying mount is kept inside the zone (the zone's edge is a wall on the ground, not in the air)
    if (riding && h.partnerActor) S.ride.fence(me, h.partnerActor);
    if (riding !== S.wasRiding) { S.sound?.event(riding ? 'mount' : 'dismount'); S.wasRiding = riding; }
    const turnedBack = S.edge.hold(me, edgeOn && !riding && me.state !== 'flight' && !S.plane?.it.flown);   // lane/travel: a flyer crosses the sea
    S.travel?.frame();
    S.board?.frame(dt, me.pos.x, me.pos.z);   // lane/travel: after what was asked of it
    S.seam?.frame(dt);   // lane/travel (world.seams): the way to the next place
    placeBody(S.body, me);
    S.move.sync(dt);
    S.plane?.view.frame(dt, me.pos);   // lane/travel
    if (S.show) { ctx.camDirector.forwardFlatToRef(TMP_FWD); S.show.sync(dt, Math.atan2(TMP_FWD.x, TMP_FWD.z)); }   // lane/open-fire
    S.change?.frame(dt);   // lane/world-change

    const marks = zoneLifeFrame(ctx, S, dt, t0, turnedBack, edgeOn, riding);

    // the camera: the host's held hint as a director rig (AdventureMode's)
    const rig = h.camera.rig();
    if (rig.preset !== S.preset) { S.preset = rig.preset; ctx.camDirector.setPreset(rig.preset); }
    if (rig.hint !== S.rigKey) { S.rigKey = rig.hint; ctx.camDirector.tuneFollow({ distance: rig.distance, height: rig.height, lag: rig.lag, lookAhead: rig.lookAhead }); }
    ctx.camDirector.look(S.stickR.x, S.stickR.y, dt);
    TMP_SUBJECT.set(me.pos.x, me.pos.y, me.pos.z);
    TMP_VEL.set(me.vel.x, me.vel.y, me.vel.z);
    ctx.camDirector.update(TMP_SUBJECT, TMP_VEL, null);
    zoneAfterCamera(ctx, S, dt, marks);
  },

  dispose() {
    // No arguments, and the harness disposes the run's scene right after: each zone closes with ITS scene (load:
    // onDisposeObservable → closeZone). Here only a zone whose scene is already gone is closed.
    for (const scene of zones.scenes()) if ((scene as { isDisposed?: boolean }).isDisposed) closeZone(scene);
  },
};
