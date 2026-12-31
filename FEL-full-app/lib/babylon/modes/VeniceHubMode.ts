// VeniceHubMode — the Venice hub, V1: the walkable hoops park (docs/VENICE-HUB-PLAN.md §5, V1; owner go 2026-11-17).
//
// An ordinary ModeDefinition on the Adventure's host, the way AdventureMode hosts it (no new harness): ModeHarness gives the
// scene, the tier, the camera director, the input bus and the touch deck; this file gives ONE AdventureHost
// (lib/babylon/adventure/host) with the movement only — walk, run, jump; no partner, no combat, no magic in Venice — and draws:
//
//   load     the courts district's world (lib/adventure/venice/hubWorld) and view (courtsView: the shipped Venice court kit,
//            one painted court shared by the four courts), the player through CharacterPipeline.spawnPlayer (the identity
//            layer dresses them in the Creator's look) drawn at the hoops builder's playing height (hoops/ratedPlay, #593),
//            the input mapper (host/inputMap), the movement view.
//   update   host.frame(dt), the body, the camera from the host's hints (AdventureMode's rig), and the walk-up spot under
//            the player → lib/adventure/venice/hubUi, which the page's card reads. The card opens the court's mode on its own
//            page (hubReturn.launchHref): no mode file is touched to be launched.
//
// Arriving with `?spot=<court>` (the end screen's "back to Venice") puts the player beside that court (hubWorld.returnSpawnFor);
// with `?spot=pier.end` (back from the coast) at the boat (coastDoor.arrivalFor, venue.coastDoor).
// HIDDEN from the pickers: registered in MODES (so the probe bundles and /dev/mode can mount it) and NOT in
// ENABLED_BABYLON_MODES; its page is /play/venice (unlisted, noindex), reached from the Play screen's Venice door.

import { TransformNode, Vector3 } from '@babylonjs/core';
import type { ModeContext, ModeDefinition } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import { CharacterPipeline } from '../core/characterPipeline';
import type { SpawnedCharacter } from '../core/CharacterLibrary';
import { applyProportions } from '../core/playerIdentity';
import { applyDrawnHeight, shouldDrawPlayingHeight } from '../core/drawnHeight';   // quality pass 9 (one drawn height)
import { installSafePlay } from '../anim/clipRegistry';
import { DUNK_CONFIG } from './modeConfigs';
import { emptyAdventureSave, type AdventureActor, type MoveInput } from '../adventure/contracts';
import { AdventureHost } from '../adventure/host/AdventureHost';
import { createInputMapper, loadBindings, type InputMapper } from '../adventure/host/inputMap';
import { bindMovementView, type MovementView } from '../adventure/movement/view';
import { showMovesOn } from '../adventure/host/showMovesOn';   // lane/open-fire
import { mountShowMoves, showGround, storySpells, showMovesFilter, type ShowMoves } from '../adventure/host/showMoves';   // lane/open-fire (world.showMoves, 0 = no fights here, as before)
import { placeBody } from '../adventure/world/view';
import { Travel, type PlanePort } from '@/lib/adventure/travel/travel';
import type { Wing } from '@/lib/adventure/travel/wing';   // lane/travel (travel.flow, 0 = nothing mounted)
import { bindAdventureKeys } from '../adventure/host/keys';   // lane/open-fire: one map of keys for every place (key 2 = the travel button)
import type { Rider } from '@/lib/adventure/city/cityRideView';
import { boardOut, TravelMoves } from '@/lib/adventure/travel/travelMoves';
import { travelFlowOn, travelMovesOn, travelPosesOn } from '@/lib/adventure/travel/travelTune';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
import { loadRatedTuning, ratedLookScale } from '../hoops/ratedPlay';
import { buildHubWorld, courtsRect, v1Area, v1Spots, type HubWorld } from '@/lib/adventure/venice/hubWorld';
import { mountCourtsView, type CourtsView } from '@/lib/adventure/venice/courtsView';
import { hubPos, hubUi } from '@/lib/adventure/venice/hubUi';
import { spotFromSearch } from '@/lib/adventure/venice/hubReturn';
import type { Spot } from '@/lib/adventure/venice/layout';
import { COURT_HALF } from '@/lib/adventure/venice/courtsView';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { feel } from '@/lib/feel-panel/feel';
import { SoundKit } from '../audio/SoundKit';
import { mountHubLife, VENICE_LIFE, type HubLife } from '@/lib/adventure/venice/hubLife';
import { distanceGain, HubSoundscape, panFor, VENICE_SOUND } from '@/lib/adventure/venice/hubSound';
import { SceneScoped } from '@/lib/adventure/venice/hubLifecycle';
import { mountCourtLife, VENICE_COURT_LIFE, type CourtLife } from '@/lib/adventure/venice/courtLife';
import { hubSolids, palmSolid, probeRoute, v1Hit, VENICE_SOLIDS, Walkup, WALKUP_V2 } from '@/lib/adventure/venice/hubSolids';
import { camBlockPieces, mountCameraBlockers, VENICE_CAM_COLLIDE, VENICE_LOOK_V2 } from '@/lib/adventure/venice/courtsDressing';
import type { GroundPiece } from '../adventure/world/pieces';
import { atStreetDoor, NOWHERE } from '@/lib/adventure/travel/onGround';
import { OPEN_WORLD_IN_VIEW } from '../core/CameraDirector';
import { arrivalFor, BoatWalkup, boatRoute, PIER_SPOT_ID, VENICE_COAST_DOOR } from '@/lib/adventure/venice/coastDoor';
import { mountCoastDoorView, type CoastDoorView } from '@/lib/adventure/venice/coastDoorView';
import { STORY_SPOT_ID, StoryWalkup, storyReturnSpawn, storyRoute, VENICE_STORY_DOOR } from '@/lib/adventure/venice/storyDoor';
import { mountStoryDoorView, type StoryDoorView } from '@/lib/adventure/venice/storyDoorView';
import { mountHubDepth } from '@/lib/adventure/venice/midground';
import { mountArtVenice, type ArtVenice } from '@/lib/adventure/venice/artVenice';   // lane/env-venice: the Art · Venice knobs (0 = as before)
import { envWeatherFrame, mountEnvWeather } from '@/lib/envWeather/mount';   // lane/env-weather: the Env · weather knobs (0 = as before)
// lane/env-restore (world.lifeOn, 0 = today): the life level (lib/worldLife) — Venice is core, so alive unless world.coreByStory
import {
  kitBed, lifeCue, lifeWanted, mountLife, readDeviceStory, targetLife, unmountLife, VENICE_GLOWS, VENICE_GROUPS, VENICE_SHOOTAROUND_AT,
} from '@/lib/worldLife/worlds';
import type { WorldLife, WorldLifeSpec } from '@/lib/worldLife/mount';
// quality wave 17: the grapple's line (nothing registered with traverse.grapple 0)
import { grappleOn } from '@/lib/adventure/traverse/traverseGrapple';
import { closeGrappleLine, grappleLineFrame, mountGrappleLine } from '@/lib/adventure/traverse/traverseGrappleView';
import { mountTraverse, traverseOf, unmountTraverse } from '@/lib/adventure/traverse/traverseMount';   // quality pass 12: the traversal kit (every traverse.* switch 0 = nothing mounted)

export const VENICE_MODE_ID = 'venice_hub';

/**
 * lane/city-shell (WORLD-LOCATIONS-SPEC §5.1, "one city mode, grown from Venice"): what a place grown round the hub adds — the
 * city's world round Venice's, its arrival, and its own view and walk-ups. ABSENT (VeniceHubMode) = the Venice hub exactly as
 * before: every hook below is skipped. The hub's own spots, solids, boat, story gate, life, sound and art run unchanged either way.
 */
export interface HubExtension {
  modeId: string;
  /** The walkable world round Venice's (Venice's piece list is kept by reference: its solids and palms still stand). */
  world(venice: HubWorld): HubWorld;
  /** Where to arrive, when the extension places the player (null: Venice's own rule: a court, the boat, the gate, the court gate). */
  spawn(world: HubWorld): { pos: { x: number; y: number; z: number }; yaw: number; look: readonly [number, number] } | null;
  /** Mounted once the player is in: called every frame, and asked for its walk-up spot on the hub's walk-up clock. */
  mount(ctx: ModeContext, hub: { host: AdventureHost; root: TransformNode; world: HubWorld; rider?: HubRider }): HubExtensionMount;
  /** lane/city-c9: a ridden vehicle's ground top speed for a body (the city's bike and board); absent or undefined = the run. */
  rideTop?(a: AdventureActor): number | undefined;
  /** lane/env-restore: the place's own life level (the city's districts, phase C7), given Venice's spec; absent = Venice's own. */
  life?(venice: WorldLifeSpec): WorldLifeSpec;
}
/** lane/city-c9: the player's body as a place may dress it (the city's bike or board under it, and the rider's pose). */
export interface HubRider { animator: SpawnedCharacter['animator']; body: TransformNode; model: TransformNode; clip: () => string | null; /** lane/travel: the next pose at once */ cut?(): void; /** lane/travel: how the board comes out */ boardOut?: Rider['boardOut'] }
/** `input` (lane/homes-cities): true = the place took it (its build tool is open), and the player stands still. */
export interface HubExtensionMount { /** lane/travel (world.seams): you are in the next place, in this scene: the hub draws and plays none of its own */ readonly away?: boolean; /** lane/travel: no strike is thrown here (the garden) */ readonly peaceful?: boolean; input?(e: FelInput): boolean; /** lane/world-integrate: what the place you are in does with a press before and after the no-fights rule (the Coast's magic) */ readonly pad?: { keep(i: MoveInput): void; give(i: MoveInput): void } | null; frame(dt: number): void; spot(x: number, z: number, dt: number): Spot | null; /** lane/travel: the place's plane */ plane?: PlanePort | null; /** and its partner to whistle for */ wing?: Wing | null; dispose(): void }
/** The stick's basis latches while held (AdventureMode's rule): below this it lets go. */
const STICK_LATCH = 0.15;
/** How often the walk-up spot is looked up (s). [TUNE] */
const SPOT_EVERY = 0.1;

interface St {
  host: AdventureHost;
  mapper: InputMapper;
  view: CourtsView;
  me: SpawnedCharacter;
  body: TransformNode;
  move: MovementView;
  stickL: { x: number; y: number };
  stickR: { x: number; y: number };
  latchedYaw: number | null;
  preset: string;
  rigKey: string;
  spotSec: number;
  spots: Spot[];
  /** A probe's scripted walk (window.__VENICE__.walkTo, dev / agent runs only): the point the player walks to, or null. */
  auto: { x: number; z: number } | null;
  /** The scripted walk's next legs after `auto` (walkTo's route round the fences, phase 8). */
  autoPath: Array<{ x: number; z: number }>;
  /** Frames played: the deferred scenery is asked for on the second (you can move first). */
  frames: number;
  /** Phase 6 (venue.veniceLife): gulls, and watchers on desktop and up; mounted once the deferred scenery has landed. */
  life: HubLife | null;
  /** Phase 7 (venue.veniceSound): the beach bed is started in load; the steps, far games and the run's cheers tick here. */
  sound: HubSoundscape | null;
  /** V2 phase 2 (venue.veniceCourtLife): the shootaround and the jogger; mounted after the life. */
  court: CourtLife | null;
  /** Phase 8 (venue.walkupV2): the card's dwell and hold; null = V1's box. */
  walkup: Walkup | null;
  /** Phase 8 (venue.veniceSolids): the world's pieces, so the palms join them once the dressing has placed them; null = off. */
  solids: GroundPiece[] | null;
  /** The boat to the coast (venue.coastDoor, lib/adventure/venice/coastDoor): its walk-up and its landing; null = off. */
  boat: BoatWalkup | null;
  boatView: CoastDoorView | null;
  /** lane/story: the story gate (venue.storyDoor, lib/adventure/venice/storyDoor): its walk-up and its arch; null = off. */
  story: StoryWalkup | null;
  storyView: StoryDoorView | null;
  /** lane/env-venice (art plan phase 7): the sea, the golden-hour sun, the ground and the palms' wind; null = every Art · Venice knob 0. */
  art: ArtVenice | null;
  /** lane/open-fire (world.showMoves): the moves' looks and sounds here; null = off. */
  show: ShowMoves | null;
  /** lane/travel (travel.flow): the one button between the ways of moving; null = off, or Venice alone. */
  travel: Travel | null;
  offKey: (() => void) | null;
  /** lane/city-shell: the place grown round the hub (the city); null in Venice. */
  ext: HubExtensionMount | null;
  /** lane/env-restore (world.lifeOn): the life level; null with the switch off and no `?world.life=` (nothing mounted). */
  worldLife: WorldLife | null;
  disposed: boolean;
  /** The probe seam this hub published (window.__VENICE__), so only its own is ever removed. */
  seam: unknown;
}

/** V2 (Cursor PR #635's race, fixed here): each state belongs to its scene and closes with it; the page's globals belong to the
 *  newest load (lib/adventure/venice/hubLifecycle). */
const hubs = new SceneScoped<St>();

/** Close one scene's hub: its bodies, life, sound and view; the page's card, map and probe seam only if it was the current hub. */
function closeHub(scene: object): void {
  const { state: S, wasCurrent, current } = hubs.close(scene);
  if (S && !S.disposed) {
    S.disposed = true;
    S.life?.dispose(); S.life = null;
    S.court?.dispose(); S.court = null;
    S.boatView?.dispose(); S.boatView = null;
    S.storyView?.dispose(); S.storyView = null;
    S.art?.dispose(); S.art = null;
    S.ext?.dispose(); S.ext = null;
    S.offKey?.(); S.offKey = null; S.travel?.dispose(); S.travel = null;   // lane/travel
    closeGrappleLine(S.host);   // quality wave 17
    unmountTraverse(S.host);   // quality pass 12
    S.show?.dispose(); S.show = null;
    unmountLife(null, S.worldLife); S.worldLife = null;   // lane/env-restore
    S.move.dispose(); S.view.dispose();
  }
  if (wasCurrent) {
    hubUi.reset(); hubPos.reset();
    if (S?.sound) SoundKit.stopAmbient();
    if (typeof window !== 'undefined' && S?.seam && (window as unknown as { __VENICE__?: unknown }).__VENICE__ === S.seam) delete (window as unknown as { __VENICE__?: unknown }).__VENICE__;
  } else if (current?.sound && !current.disposed) {
    // an older hub's teardown (the harness silences the bed on every teardown): the hub still running keeps its beach
    SoundKit.startAmbient('ocean');
  }
  if (S) S.sound = null;
}
const TMP_FWD = new Vector3(), TMP_SUBJECT = new Vector3(), TMP_VEL = new Vector3();

/** Venice has no fights: a press that would start one does nothing here (the movement sim sees walk, run, jump, dash). */
export function walkOnly(inp: MoveInput): MoveInput {
  inp.attackLight = false; inp.attackHeavy = false; inp.lock = false; inp.guardHeld = false;
  inp.magic = false; inp.magicHeld = false; inp.magicSlot = null; inp.focusHeld = false;
  inp.partner = false; inp.fuse = false; inp.ascendHeld = false; inp.descendHeld = false;
  return inp;
}

function camYawOf(ctx: ModeContext, S: St): number {
  ctx.camDirector.forwardFlatToRef(TMP_FWD);
  const live = Math.atan2(TMP_FWD.x, TMP_FWD.z);
  const held = Math.hypot(S.stickL.x, S.stickL.y) >= STICK_LATCH;
  const steering = Math.hypot(S.stickR.x, S.stickR.y) >= STICK_LATCH;
  if (!held) { S.latchedYaw = null; return live; }
  if (S.latchedYaw === null || steering) S.latchedYaw = live;
  return S.latchedYaw;
}

/** lane/env-restore: the save is read once per load (a hub changes no story progress while it runs). */
function readOnce<T>(read: () => T): () => T { let v: T | undefined, done = false; return () => { if (!done) { v = read(); done = true; } return v as T; }; }

/** lane/story: the raw `?spot=` (the story gate is not a layout spot, so hubReturn.spotFromSearch does not pass it). */
function rawSpotParam(search: string): string | null {
  try { return new URLSearchParams(search).get('spot'); } catch { return null; }
}

/** The hub, or (lane/city-shell) a place grown round it: `ext` absent is the Venice hub as before. */
export function makeHubMode(ext?: HubExtension): ModeDefinition { return {
  modeId: ext?.modeId ?? VENICE_MODE_ID,
  mood: 'goldenHour',
  backdrop: 'venice',
  camPreset: 'runner',

  async load(ctx: ModeContext) {
    const scene = ctx.scene;
    hubs.begin(scene);   // the current hub from now: an older one closing later leaves the page to this one
    hubUi.reset();
    const base = buildHubWorld();
    // phase 8: the hoops, the boardwalk row and (with phase 5's furniture) the fences, benches and poles are solid
    const solidsOn = feel('venue.veniceSolids', VENICE_SOLIDS) >= 0.5;
    if (solidsOn) base.pieces.push(...hubSolids(v1Spots(), feel('venue.veniceLookV2', VENICE_LOOK_V2) >= 0.5));
    const world = ext ? ext.world(base) : base;   // lane/city-shell: the city round Venice's world (absent: Venice's own)
    const back = typeof window !== 'undefined' ? spotFromSearch(window.location.search) : null;
    // the boat to the coast (venue.coastDoor): back from the coast (`?spot=pier.end`) you land at the boat, facing it
    const doorOn = feel('venue.coastDoor', VENICE_COAST_DOOR) >= 0.5;
    // lane/story (venue.storyDoor): back from the story (`?spot=story.gate`, not a layout spot) you land at the story gate, facing it
    const storyOn = feel('venue.storyDoor', VENICE_STORY_DOOR) >= 0.5;
    const fromStory = storyOn && typeof window !== 'undefined' && rawSpotParam(window.location.search) === STORY_SPOT_ID;
    const extSpawn = ext ? ext.spawn(world) : null;   // lane/city-shell: the city's arrival (a stop, the last position, the square)
    const spawn = extSpawn ?? (fromStory ? storyReturnSpawn() : arrivalFor(back, doorOn)) ?? world.spawn;
    const rideTop = ext?.rideTop;   // lane/city-c9: the city's bike and board (absent: Venice's run exactly)
    const place = ext ? 'city' as const : 'venice' as const;   // lane/open-fire
    const travelOn = !!ext && travelFlowOn();   // lane/travel: the city (never inside a room)
    const host = new AdventureHost({ world: showGround(world.source, place), save: emptyAdventureSave(0), playerSpawn: spawn, band: ctx.prqBand ?? null, solidAir: true, ...(showMovesOn() ? { loadout: storySpells() } : {}), ...(travelOn ? { flow: () => !(world as { rooms?: { readonly active: boolean } }).rooms?.active } : {}), ...(rideTop ? { rideTopOf: (a: AdventureActor) => rideTop(a) } : {}) });   // solidAir: lane/travel
    mountTraverse(host, world);   // quality pass 12: climb, vault, super-jump, hover board (null with every switch 0: the movement as before)

    // the courts first (the court and you first: the plan's loading rule); the dressing lands after
    const view = mountCourtsView(scene);
    mountHubDepth(scene, view.root, solidsOn ? world.pieces : null);   // the depth pass, phase 8 (venue.hubMidgroundV1, look.zoneHaze; 0 = nothing)
    const art = mountArtVenice(scene, view.root);   // lane/env-venice: the Art · Venice knobs (drawing only; 0 = nothing built)
    if (!ext) mountEnvWeather(scene, { world: 'venice', lights: ctx.lights, phone: (scene.metadata as { felTier?: string } | undefined)?.felTier === 'mobile' });   // lane/env-weather (Venice only, not the city)

    // the player: the Creator's look through the identity layer, at the hoops builder's playing height (drawing only)
    const body = new TransformNode('venice_player', scene);
    const pose = new TransformNode('venice_player_pose', scene);
    pose.parent = body;
    const me = await CharacterPipeline.spawnPlayer(scene, DUNK_CONFIG.heroUrl, { position: Vector3.Zero(), yawRad: 0, startClip: 'idle_stand', modeId: VENICE_MODE_ID });
    // torn down while the player loaded (a slow first load, left at once): stop here and touch nothing of the page's
    if (scene.isDisposed) { art?.dispose(); view.dispose(); return; }
    installSafePlay(me.animator, VENICE_MODE_ID);
    me.root.parent = pose; me.root.position.set(0, 0, 0); me.root.rotation.set(0, 0, 0);
    void loadRatedTuning(scene.metadata).then((r) => {
      const k = ratedLookScale(r);
      // quality pass 9 (chars.heightOneSource, 0 = the old call exactly): the playing height replaces the Closet height, not times it
      if (shouldDrawPlayingHeight(k, r.why === 'rated') && !scene.isDisposed) applyDrawnHeight(me, k, applyProportions);
    }).catch(() => { /* today's height */ });
    const moves = travelOn && travelMovesOn() ? new TravelMoves((x, z) => world.source.groundY(x, z), () => !!S.ext?.wing?.carrying) : null;   // lane/travel
    const move = bindMovementView({ animator: me.animator, poseNode: pose, actor: () => host.world.actors.get(host.playerId), telemetry: () => host.movement.inspect(host.playerId), clock: () => host.tSec, flyPoses: travelPosesOn(), moves });
    traverseOf(host)?.bindView({ animator: me.animator, body, clip: () => move.clip });   // quality pass 12
    mountGrappleLine(host, scene, { grapple: () => traverseOf(host)?.kit.grapple, feet: () => host.player.pos }, grappleOn() && !!traverseOf(host));   // quality wave 17

    const mapper = createInputMapper({ bindings: loadBindings() });
    const S: St = {
      host, mapper, view, me, body, move, stickL: { x: 0, y: 0 }, stickR: { x: 0, y: 0 }, latchedYaw: null,
      preset: 'runner', rigKey: '', spotSec: SPOT_EVERY, spots: v1Spots(), auto: null, autoPath: [], frames: 0,
      life: null, sound: null, court: null, disposed: false, seam: null,
      walkup: feel('venue.walkupV2', WALKUP_V2) >= 0.5 ? new Walkup(v1Spots()) : null, solids: solidsOn ? world.pieces : null,
      boat: doorOn ? new BoatWalkup() : null, boatView: doorOn ? mountCoastDoorView(scene, view.root) : null,
      story: storyOn ? new StoryWalkup() : null, storyView: storyOn ? mountStoryDoorView(scene, view.root) : null,
      art, ext: null, worldLife: null, show: mountShowMoves(scene, host, place, world.source, ctx.juice), travel: travelOn ? new Travel(() => host.player, rideUi) : null, offKey: null,
    };
    S.travel?.useKit(traverseOf(host));   // lane/switch-on-world: R1 is the hook, and the page says what the kit's buttons do
    // phase 7: the beach bed now (so the harness's crowd bed for the mood stays off); the rest of the soundscape ticks in update
    const mine = hubs.isCurrent(scene);   // a newer hub began while this one loaded: this one leaves the page's globals alone
    if (mine && feel('venue.veniceSound', VENICE_SOUND) >= 0.5) {
      SoundKit.startAmbient('ocean');
      // lane/env-restore: the far games and the run's cheers thin with the life level (your own steps never do)
      S.sound = new HubSoundscape((name, o) => { const c = lifeCue(S.worldLife, name, o); if (c) SoundKit.play(name, c); });
    }
    host.setInputSource(host.playerId, (out) => {
      mapper.fill(out, { camYaw: camYawOf(ctx, S), state: host.player.state });
      const raw = { fuse: out.fuse, descendHeld: out.descendHeld || out.guardHeld, lock: out.lock };   // L1: the mapper calls it the guard outside its own flight
      traverseOf(host)?.input(out);   // quality pass 12: a probe's scripted route run (dev and agent runs only)
      const pad = S.ext?.pad;   // lane/world-integrate (world.one): null in the city itself
      pad?.keep(out);
      showMovesFilter(out, walkOnly, !!S.show, !!hubUi.getSnapshot().spot || rideUi.getSnapshot().ride !== 'none' || !!S.ext?.plane?.flown || !!S.ext?.peaceful);   // no strike from a ride or the plane (its buttons are travel's)
      pad?.give(out);
      S.travel?.input(out, raw);   // lane/travel
      // a probe's scripted walk: the stick held toward the point in world space (camYaw 0: move.x = +x, move.y = +z)
      if (S.auto) {
        const dx = S.auto.x - host.player.pos.x, dz = S.auto.z - host.player.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.8) S.auto = S.autoPath.shift() ?? null;
        else { out.camYaw = 0; out.move.x = dx / d; out.move.y = dz / d; }
      }
    });
    // PROBES ONLY (dev, or an agent run on a loopback host: lib/agentRunHooks): walk to a court's ring, read where you are
    if (mine && typeof window !== 'undefined' && devOrAgentHooks()) {
      (window as unknown as { __VENICE__?: unknown }).__VENICE__ = S.seam = {
        spots: () => [...S.spots.map((x) => x.id), ...(S.boat ? [PIER_SPOT_ID] : []), ...(S.story ? [STORY_SPOT_ID] : [])],
        // to a court's ring the way a player goes once the fences are solid (phase 8): along the open corridors, never through a court
        walkTo: (id: string) => {
          if (id === STORY_SPOT_ID && S.story) {   // the story gate: down the corridor to the gap between the rows, then east into its ring
            const path = storyRoute({ x: host.player.pos.x, z: host.player.pos.z });
            S.auto = path.shift() ?? null; S.autoPath = path; return true;
          }
          if (id === PIER_SPOT_ID && S.boat) {   // the boat: down to the gap between the rows, then west into its ring
            const path = boatRoute({ x: host.player.pos.x, z: host.player.pos.z });
            S.auto = path.shift() ?? null; S.autoPath = path; return true;
          }
          const t = S.spots.find((x) => x.id === id);
          if (!t) { S.auto = null; S.autoPath = []; return false; }
          const path = probeRoute(S.spots, { x: host.player.pos.x, z: host.player.pos.z }, t);
          S.auto = path.shift() ?? null; S.autoPath = path; return true;
        },
        walkToPoint: (x: number, z: number) => { S.auto = { x, z }; S.autoPath = []; },
        stop: () => { S.auto = null; S.autoPath = []; },
        state: () => ({ x: host.player.pos.x, z: host.player.pos.z, y: host.player.pos.y, walking: !!S.auto, spot: hubUi.getSnapshot().spot?.id ?? null }),
        // the stuck check (phase 8): is the player inside a solid (a block taller than a step above their feet)?
        inSolid: () => !!S.solids?.some((p) => p.kind === 'block' && !p.off && host.player.pos.x > p.minX && host.player.pos.x < p.maxX && host.player.pos.z > p.minZ && host.player.pos.z < p.maxZ && p.top > host.player.pos.y + 0.45),
        // the round-trip probe's leak counts (phase 10): what this scene holds, and the sound kit's bed
        counts: () => ({ meshes: scene.meshes.length, materials: scene.materials.length, textures: scene.textures.length, observersBefore: scene.onBeforeRenderObservable.observers.length, bed: SoundKit.ambientKind(), life: S.life ? S.life.gulls : 0 }),
      };
    }
    ctx.heroRef.current = body;   // the harness frames and checks the player by it (FrameGuard assertSpawned)
    hubs.open(scene, S);
    if (S.travel || S.show) S.offKey = bindAdventureKeys((e) => ctx.input.emit(e));   // lane/travel: key 2; with world.showMoves the slot keys and Z / X too
    scene.onDisposeObservable.addOnce(() => closeHub(scene));
    placeBody(body, host.player);
    // the camera starts behind the player, looking at the courts (a cold start) or at the court they came back to
    const c = courtsRect(), court = back ? S.spots.find((x) => x.id === back) ?? (back === PIER_SPOT_ID && S.boat ? S.boat.spot : undefined) : undefined;
    // back from the coast: past the ring, out along the jetty to the boat
    const look = extSpawn ? new Vector3(extSpawn.look[0], 0, extSpawn.look[1]) : fromStory && S.story ? new Vector3(S.story.spot.at[0] + 10, 0, S.story.spot.at[1]) : court?.id === PIER_SPOT_ID ? new Vector3(court.at[0] - 30, 0, court.at[1]) : court ? new Vector3(court.at[0], 0, court.at[1]) : new Vector3((c.minX + c.maxX) / 2, 0, (c.minZ + c.maxZ) / 2);
    ctx.camDirector.keepInView = OPEN_WORLD_IN_VIEW;   // lane/travel
    ctx.camDirector.snapTo(new Vector3(host.player.pos.x, host.player.pos.y, host.player.pos.z), look);
    if (S.travel && moves) S.travel.called = () => moves.whistle();   // lane/travel
    if (ext) S.ext = ext.mount(ctx, { host, root: view.root, world, rider: { animator: me.animator, body, model: me.root, clip: () => move.clip, cut: () => move.cut(), ...boardOut(moves, me.animator) } });   if (S.ext?.plane) S.travel?.usePlane(S.ext.plane); if (S.ext?.wing) S.travel?.useWing(S.ext.wing);   /* lane/travel */   // lane/city-shell: the city's view and walk-ups (lane/city-c9: and the rider)
    // lane/env-restore: the life level, from the device's story progress (read-only); a place grown round the hub may give its own
    if (lifeWanted()) {
      const venice: WorldLifeSpec = { id: 'venice', level: targetLife('venice', readOnce(readDeviceStory)), groups: [...VENICE_GROUPS], glows: VENICE_GLOWS, bed: S.sound ? kitBed(SoundKit) : null };
      S.worldLife = mountLife(scene, ctx.lights, ext?.life ? ext.life(venice) : venice);
    }
  },

  onInput(ctx: ModeContext, e: FelInput) {
    const S = hubs.get(ctx.scene);
    if (!S) return;
    if (S.ext?.input?.(e)) {   // lane/homes-cities: let go of everything the walk was holding
      if (S.stickL.x || S.stickL.y) { S.stickL.x = S.stickL.y = 0; S.mapper.onInput({ t: 'stick', side: 'L', x: 0, y: 0 }); }
      S.stickR.x = S.stickR.y = 0;
      if (e.t === 'button' && !e.pressed) S.mapper.onInput(e);
      return;
    }
    if (e.t === 'stick') { const s = e.side === 'L' ? S.stickL : S.stickR; s.x = e.x; s.y = e.y; }
    S.mapper.onInput(e);
  },

  update(ctx: ModeContext, dt: number) {
    const S = hubs.get(ctx.scene);
    if (!S) return;
    const h = S.host;
    if (++S.frames === 2) {
      // phase 3: the court paint and the far scenery, once you can move; then phase 6's life, then the recorded court sounds
      void S.view.afterPlayable().then(() => {
        if (S.disposed || ctx.scene.isDisposed) return;
        S.art?.afterScenery();   // lane/env-venice: the palms have landed (their fronds take the wind)
        if (S.solids) {   // phase 8: the palms the dressing kept (inside the park) are trunks you walk round
          const a = v1Area();
          let i = 0;
          for (const n of ctx.scene.transformNodes) {
            if (!/^vb_palm_\d+$/.test(n.name) || !n.isEnabled()) continue;
            const p = n.getAbsolutePosition();
            if (p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ) S.solids.push(palmSolid(i++, p.x, p.z));
          }
        }
        if (feel('venue.veniceLife', VENICE_LIFE) >= 0.5) {
          const life = mountHubLife(ctx.scene, S.view.root, (ctx.scene.metadata as { felTier?: string } | null)?.felTier ?? 'desktop');
          S.life = life;
          void life.watchers.then((n) => console.info(`[VENICE] life: ${life.gulls} gulls, ${n} watchers`));
        }
        // V2 phase 3: the camera keeps out of the park's poles, fences, boards, palms and the boardwalk row (an invisible proxy
        // the shared director's occlusion probe sees; the palms are in the solids by now)
        const camLevel = feel('venue.veniceCamCollide', VENICE_CAM_COLLIDE);
        if (camLevel >= 0.5) {
          const look2 = feel('venue.veniceLookV2', VENICE_LOOK_V2) >= 0.5;
          const solids = (S.solids ?? hubSolids(v1Spots(), look2)).filter((p) => p.kind === 'block') as Array<{ id: string; minX: number; maxX: number; minZ: number; maxZ: number; y0: number; top: number }>;
          mountCameraBlockers(ctx.scene, S.view.root, camBlockPieces(solids, look2, camLevel >= 1.5));
        }
        if (feel('venue.veniceCourtLife', VENICE_COURT_LIFE) >= 0.5) {
          const tier = (ctx.scene.metadata as { felTier?: string } | null)?.felTier ?? 'desktop';
          // the shootaround's ball on the floor, off the iron and through the net, heard from where the player stands
          const cue = S.sound ? (name: 'bounce' | 'swish' | 'rattle' | 'clang', x: number, z: number) => {
            const p = S.host.player.pos, k = distanceGain(Math.hypot(x - p.x, z - p.z), 6, 70);
            if (k <= 0 || (S.worldLife && S.worldLife.drawn < VENICE_SHOOTAROUND_AT)) return;   // lane/env-restore: no shootaround, no sound
            ctx.camDirector.forwardFlatToRef(TMP_FWD);
            SoundKit.play(name, { volume: 0.6 * k, pan: panFor(p.x, p.z, Math.atan2(TMP_FWD.x, TMP_FWD.z), x, z), tag: 'venice.court' });
          } : undefined;
          const court = mountCourtLife(ctx.scene, S.view.root, tier, cue);
          S.court = court;
          void court.bodies.then((n) => console.info(`[VENICE] court life: ${n} people`));
        }
        if (S.sound) void SoundKit.useSampleBank('hoops');
      });
    }
    h.frame(dt);
    const me = h.player;
    placeBody(S.body, me);
    S.move.sync(dt);
    traverseOf(h)?.frame(dt);   // quality pass 12: the kit's pose and the board's float, after the movement view's own
    if (S.show) { ctx.camDirector.forwardFlatToRef(TMP_FWD); S.show.sync(dt, Math.atan2(TMP_FWD.x, TMP_FWD.z)); }   // lane/open-fire
    grappleLineFrame(h);   // quality wave 17
    const away = !!S.ext?.away;   // lane/travel (world.seams)
    if (!away) {
      S.life?.update(dt);
      S.court?.update(dt);
      S.art?.update(dt);
      envWeatherFrame(ctx.scene, dt);   // lane/env-weather
      if (S.sound) {
        ctx.camDirector.forwardFlatToRef(TMP_FWD);
        S.sound.update(dt, { x: me.pos.x, z: me.pos.z, speed: Math.hypot(me.vel.x, me.vel.z), grounded: me.grounded }, Math.atan2(TMP_FWD.x, TMP_FWD.z));
      }
    }

    // the camera: the host's held hint as a director rig (AdventureMode's)
    const rig = h.camera.rig();
    if (rig.preset !== S.preset) { S.preset = rig.preset; ctx.camDirector.setPreset(rig.preset); }
    if (rig.hint !== S.rigKey) { S.rigKey = rig.hint; ctx.camDirector.tuneFollow({ distance: rig.distance, height: rig.height, lag: rig.lag, lookAhead: rig.lookAhead }); }
    ctx.camDirector.look(S.stickR.x, S.stickR.y, dt);
    TMP_SUBJECT.set(me.pos.x, me.pos.y, me.pos.z);
    TMP_VEL.set(me.vel.x, me.vel.y, me.vel.z);
    ctx.camDirector.update(TMP_SUBJECT, TMP_VEL, null);
    if (S.travel) S.travel.boardless = !!S.ext?.peaceful;
    S.travel?.frame(dt);   // lane/travel: before the city's ride view reads what is asked of it
    S.ext?.frame(dt);   // lane/city-shell
    S.worldLife?.update(dt);   // lane/env-restore: last, after everything that writes the light

    if (S.ext?.away) { if (hubUi.getSnapshot().spot) hubUi.setSpot(null); return; }   // lane/travel: its walk-ups are not where you are
    // the walk-up spot under the player (the page's card)
    S.spotSec += dt;
    if (S.spotSec >= SPOT_EVERY) {
      S.spotSec = 0;
      // the ring stands on the court's sideline (courtsView): walking into it, or onto the court itself, offers the game
      // (phase 8, venue.walkupV2: on the court or in the ring, after a short dwell, held a metre past the edge; 0 = V1's box)
      const px = atStreetDoor(me) ? me.pos.x : NOWHERE, pz = atStreetDoor(me) ? me.pos.z : NOWHERE;   // lane/travel: not from the air, not from a roof
      const court: Spot | null = S.walkup ? S.walkup.step(SPOT_EVERY, px, pz) : v1Hit(S.spots, px, pz);
      // the boat's ring is far from every court's: at most one of them can hold the player
      const boat = S.boat ? S.boat.step(SPOT_EVERY, px, pz) : null;
      // lane/story: the story gate's ring is on the east sand, far from the courts' and the boat's
      const gate = S.story ? S.story.step(SPOT_EVERY, px, pz) : null;
      const hit = court ?? boat ?? gate ?? (S.ext ? S.ext.spot(me.pos.x, me.pos.z, SPOT_EVERY) : null);   // lane/city-shell: the city's walk-ups
      hubUi.setSpot(hit);
      hubPos.set(me.pos.x, me.pos.z, me.facingYaw);   // phase 9: the page's mini-map
    }
  },

  dispose() {
    // No arguments, and the harness disposes the run's scene right after: each hub closes with ITS scene (load:
    // onDisposeObservable). Closing every live hub here closed a newer Venice scene when an older one was torn down (PR #635's
    // race). Here only a hub whose scene is already gone is closed.
    for (const scene of hubs.scenes()) if ((scene as { isDisposed?: boolean }).isDisposed) closeHub(scene);
  },
}; }

export const VeniceHubMode: ModeDefinition = makeHubMode();
