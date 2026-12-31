// NexusVenue — the one call that puts an M73 venue into a live mode.
//
// M73 built and rendered 20 venues; they were not wired into anything. This
// is the wiring, and it exists as a helper rather than six copy-pasted blocks
// because every one of the integration details below is easy to omit and
// invisible when omitted:
//
//   1. The camera must know the venue's BOUNDS, or it walks out of the world.
//      M64 added CameraDirector.setBounds() precisely for this; a venue that
//      never calls it silently reverts to the pre-M64 behaviour.
//   2. The placeholder actors must go when real characters spawn, or you get
//      two bodies per player — one capsule, one avatar, in the same spot.
//   3. Disposal must be complete. A mode switch that leaves a sky dome behind
//      shows the previous venue's sky over the new one, and it looks like a
//      grading bug rather than a leak.
//
// Everything is under one root, so dispose() is total.

import type { AbstractMesh, Scene, TransformNode } from '@babylonjs/core';
import { buildNexusScene, type BuiltScene } from '../nexus/NexusWebScene';
import { mountVenueProps, propSetFor, type VenuePropsHandle } from '../visual/VenueProps';
import { VENUE_PROP_SETS, surroundSize, surroundColor, surroundDetail } from '../visual/venuePropSets';
import { mountStructures, type StructuresHandle } from '../visual/venueStructureBuild';
import { noteFieldVenue } from '../modes/fieldPhoneSet';
import { VENUE_STRUCTURES, structureKeys, structuresOn } from '../visual/venueStructures';
import { Color3, MeshBuilder, PBRMaterial } from '@babylonjs/core';
import { dressHoop } from '../visual/meshyProps';
import { VQ } from '../scene/venueQualityV1';
import { sceneOneLook } from '../scene/oneLook';
import { mountShowcaseCourt } from '../scene/showcaseCourt';
import { showcaseWanted } from '../scene/showcaseHook';   // lane/rich-look (art.showcaseCourt, 0 = as before)
import { hideMeltedScan } from '../scene/oneLookField';
import { decorateVeniceBoardwalk, HALF_COURT_CROWD_CARDS, type DressingHooks } from '../nexus/veniceBoardwalk';
import { feel } from '@/lib/feel-panel/feel';   // hoops-p08: venue.halfCourtCrowdCards, perf.coveredSkyOff
/** perf.coveredSkyOff: 1 = a phone's basketball court drops the backdrop dome its venue sky covers (new); 0 = kept, as before. */
export const COVERED_SKY_OFF = 1;
import { NavBounds } from './NavBounds';
import { MAPS } from '../../map-data';
import type { Vector3 } from '@babylonjs/core';
import { specFor } from '../nexus/venueSpecs';
import { applyFloorDetail, applyFloorDetailToMesh } from '../visual/groundTextures';
import { flattenMapBoxes, type FlattenBox } from '../visual/mapSurgery';
import { applyLocation, COURT_LOCATIONS, isCourtLocationId } from '../nexus/courtLocations';
import { mountRooftopNight, rooftopNightOn } from '../nexus/rooftopNight';
import { mountCourtPhoneSet } from '../nexus/courtPhoneSet';   // phone-cloth: a picked court's decor merged on a phone (perf.courtPhoneSet)
import { paintCourtFloor } from '../nexus/courtPaint';   // owner 2026-12-26: each court's own floor (court.ownFloor)
import { fieldMaterial } from '../visual/PlacePack';
import type { CombatArena } from '../combat/arenas';
import type { PlaceLook } from '../nexus/placeLooks';
import { onePerFrame } from './onePerFrame';   // RUNUP-STALL-4
import type { DarkBackdrop } from './RenderWatchdog';   // owner 2026-12-26: a place whose sky is black by design

export interface VenueHandle {
  /** Ship pass 4, phase 3: the walkable-area navmesh baked from this venue's map (null until loaded, or when the venue has no map). */
  readonly nav: NavBounds | null;
  /** Keep `pos` on the walkable surface. Returns false when no navmesh is loaded yet — callers fall back to their box clamp. */
  constrain(pos: Vector3): boolean;
  built: BuiltScene;
  /** Placeholder bodies, kept so a mode can drop them the moment real
   *  characters are ready. */
  placeholders: TransformNode[];
  /**
   * MUSIC-SUITE P8 (2026-09-25), dance-only: the stage lamps, the backdrop banner (standing in for the LED wall
   * until a real one exists — see MESHY-PROMPTS.md) and the podium, so DanceMode's beat bus can pulse them on the
   * beat and on a cheer without this file growing a generic "beat props" concept every OTHER venue would carry and
   * never use. Populated only when `modeId === 'dance'`; every other mode's handle leaves this undefined. Nodes are
   * matched by their `prop_<kind>_…` name prefix (NexusWebScene.buildProp), not by exact position, so a `PlaceLook`
   * that moves the lamps (placeLooks.ts's 'neon-club') is still found.
   */
  readonly beatProps?: { lamps: TransformNode[]; banners: TransformNode[]; podium: TransformNode[] };
  /** Hide the stand-ins. Call right after CharacterLibrary.spawn() resolves. */
  hidePlaceholders(): void;
  /** Reveal the capsule stand-ins. Authoring only — see the note at the mount. */
  showPlaceholders(): void;
  /** FIRST-DUNK-BUDGET: mount the dressing a `deferDressing` venue held back (the prop set, the onlookers). Idempotent; resolves
   *  once the prop set has landed or failed. A venue that did not defer has already started it. */
  mountDressing(): Promise<void>;
  /** RUNUP-STALL-4 (DunkMode, knob dunk.preloadSet): run the dressing jobs one per frame when mountDressing() starts them,
   *  instead of all at once. Call before mountDressing(); no effect once it has started. */
  paceDressing?(): void;
  dispose(): void;
}

/** Minimal shape we need from the mode context — declared structurally so this
 *  file does not have to import ModeHarness and create a cycle. */
interface VenueCtx {
  scene: Scene;
  canvas?: HTMLCanvasElement;
  /** CameraDirector (or any object with setBounds/invalidateBounds). */
  camDirector?: {
    setBounds?(b: { minX: number; maxX: number; minZ: number; maxZ: number; minY: number }): void;
    invalidateBounds?(): void;
  };
}

export interface MountVenueOptions {
  /** Court location (docs/SPEC-COURT-LOCATIONS.md): swaps the environment half of a basketball spec; ignored elsewhere. */
  location?: string;
  /**
   * M104 (framing fix): keep the mode's own gameplay camera active instead of
   * letting the venue's static ArcRotateCamera take over `scene.activeCamera`.
   *
   * THE BUG THIS FIXES: buildNexusScene() creates `nexus_cam_<mode>` at the
   * venue's authored orbit radius (14 m for basketball) and assigns it to
   * `scene.activeCamera`. For a mode that drives a CameraDirector follow-cam
   * every frame (dunk, onevone, threevthree, karate-endless) this silently
   * DISABLES that follow-cam — every snapTo/update writes to a camera that is
   * no longer being rendered — and freezes the shot at the orbit radius, which
   * is what measured the player at 8% of frame height (see CameraFraming.ts).
   * Restoring the gameplay camera re-activates the already-tuned follow shot
   * (~22-24% of frame) AND the rim-cut / replay cinematics that go with it.
   *
   * Opt-in and default-off, so venue modes that INTENTIONALLY present the
   * static orbit camera (dance, net sports) are unchanged.
   */
  keepGameplayCamera?: boolean;
  /**
   * THE SCENE WAS BEING LIT TWICE (appearance pass, 2026-09-16).
   *
   * `mountLightRig` builds `fel_hemi` + `fel_sun` and a cascaded shadow map; `buildNexusScene` then builds ANOTHER
   * hemi + sun + shadow map of its own (`nexus_fill`, `nexus_sun`). Measured on the live dunk scene, the four of them
   * came to 3.66 of directional and 1.35 of hemispheric — roughly double what the materials are balanced against —
   * and everything in the mode reads pale and flat because of it. It is the same class of bug the flag above it
   * fixes: the venue quietly taking over something the mode already owns.
   *
   * **This is not a flag any mode should have to pass.** Sixteen mode files mount a venue and every one of them that
   * also mounts a light rig had the same bug, so the DEFAULT is now the answer: if the scene already carries
   * `fel_sun` / `fel_hemi` when the venue mounts, the venue does not add a second pair. Set it explicitly only to
   * override that — `true` to drop the venue's lights even without a mode rig, `false` to keep both on purpose.
   */
  keepModeLights?: boolean;
  /** COMBAT ARENAS (2026-09-18): swap the spec's environment, floor and dressing for the picked arena's look (combat/arenas.ts). */
  arena?: CombatArena;
  /** PLACE LOOKS (2026-09-18): a sky / floor colour / horizon / dressing over the spec for the modes that pick a place (nexus/placeLooks.ts). */
  look?: PlaceLook;
  /**
   * FIRST-DUNK-BUDGET (2026-10-17): the venue's CC0 prop set and the boardwalk's onlookers wait for `mountDressing()` instead of
   * loading with the court. The dunk mounts them once dunk 1 is in: on the Venice dunk they were ~12 MB (the parked bus and
   * sedan, five onlooker bodies, the lamps, tents, flags, pier and boats) of a first download a phone on 4G could not finish.
   * Off by default: every other venue loads its dressing with the court, as before.
   */
  deferDressing?: boolean;
}

/**
 * Build the venue for `modeId` and wire it to the camera.
 *
 * Returns null when no spec exists — deliberately not a throw. A mode with no
 * venue should still be playable on whatever VenueKit already builds; losing
 * the scenery is a downgrade, losing the mode is an outage.
 */
/**
 * The venue footprint the camera is allowed to sit inside.
 *
 * Exported so it can be asserted against the ground it claims to describe —
 * these were two independent calculations of the same rectangle, and they
 * disagreed the moment a ground gained an offset.
 */

/** A combat arena's look over a venue spec: its sky and fog, its floor, its lamps and banners; no scanned map. */
export function applyArena<T extends { environment: { skyTop: string; skyBottom: string; fogColor: string; fogDensity: number; ambient: number; sunColor: string; backdrop?: string; paintedSky?: boolean }; ground: { kind: string; size: [number, number]; color: string; lineColor?: string; markings?: string }; props: unknown[]; mapKey?: string }>(spec: T, arena: CombatArena): T {
  const L = arena.look;
  return {
    ...spec,
    environment: { ...spec.environment, skyTop: L.skyTop, skyBottom: L.skyBottom, fogColor: L.fog, sunColor: L.sun, ambient: L.ambient, backdrop: L.backdrop, paintedSky: L.paintedSky },
    ground: { ...spec.ground, kind: L.ground.kind, size: [L.floorHalf * 2, L.floorHalf * 2] as [number, number], color: L.ground.color, lineColor: L.ground.line, markings: L.ground.markings, offset: undefined },
    props: [...L.props],
    mapKey: undefined,
  };
}

/** A place look over a venue spec: the sky, the floor's colours, the horizon and added dressing. The surface's size and
 *  markings stay — they are the game. A scanned map is dropped so the look shows (the map carries its own colours). */
export function applyLook<T extends { environment: { skyTop: string; skyBottom: string; fogColor: string; fogDensity: number; ambient: number; sunColor: string; backdrop?: string; paintedSky?: boolean }; ground: { kind: string; color: string; lineColor?: string }; props: unknown[]; mapKey?: string }>(spec: T, look: PlaceLook): T {
  const env = look.sky
    ? { ...spec.environment, skyTop: look.sky.top, skyBottom: look.sky.bottom, fogColor: look.sky.fog, sunColor: look.sky.sun, ambient: look.sky.ambient ?? spec.environment.ambient, fogDensity: look.sky.fogDensity ?? spec.environment.fogDensity }
    : { ...spec.environment };
  if (look.backdrop) env.backdrop = look.backdrop;
  if (look.paintedSky) env.paintedSky = true;
  const ground = { ...spec.ground, ...(look.ground?.color ? { color: look.ground.color } : {}), ...(look.ground?.line ? { lineColor: look.ground.line } : {}), ...(look.ground?.kind ? { kind: look.ground.kind } : {}) };
  const changed = !!(look.sky || look.backdrop || look.ground || look.props?.length || look.propSet !== undefined);
  return { ...spec, environment: env, ground, props: [...spec.props, ...(look.props ?? [])], mapKey: changed && look.ground ? undefined : spec.mapKey };
}

export function venueBounds(spec: { ground: { size: [number, number]; offset?: [number, number] } }): {
  minX: number; maxX: number; minZ: number; maxZ: number; minY: number;
} {
  const [w, d] = spec.ground.size;
  const [ox, oz] = spec.ground.offset ?? [0, 0];
  return { minX: ox - w / 2, maxX: ox + w / 2, minZ: oz - d / 2, maxZ: oz + d / 2, minY: 0 };
}

export function mountVenue(ctx: VenueCtx, modeId: string, options: MountVenueOptions = {}): VenueHandle | null {
  const authored = specFor(modeId);
  const spec = authored ? (options.arena ? applyArena(authored, options.arena) : options.look ? applyLook(authored, options.look) : applyLocation(authored, options.location)) : authored;
  const location = isCourtLocationId(options.location) && spec !== authored ? COURT_LOCATIONS[options.location] : null;
  if (!spec) {
    console.warn(`[NEXUS] no venue spec for "${modeId}" — falling back to VenueKit. `
      + 'Add one to venueSpecs.ts to give this mode its own venue.');
    return null;
  }

  // M104: capture the gameplay camera BEFORE buildNexusScene reassigns
  // scene.activeCamera to the venue's static orbit camera.
  const gameplayCam = ctx.scene.activeCamera;

  // DOES THIS SCENE ALREADY HAVE A LIGHT RIG? Asked BEFORE the venue builds, because the answer decides whether the
  // venue's own lights are a second rig or the only one. `mountLightRig` names its pair `fel_hemi` / `fel_sun`.
  const hadModeLights = !!(ctx.scene.getLightByName('fel_sun') ?? ctx.scene.getLightByName('fel_hemi'));

  const built = buildNexusScene(ctx.scene, spec, ctx.canvas);
  // hoops-p08 (perf.coveredSkyOff): the look stack mounted its backdrop dome (`bk_dome`, radius 280, and `bk_ring`, 235) before this
  // venue built its own opaque sky sphere (`nexus_sky`, radius 200), which hides them completely from inside — Backdrops.mountBackdrop
  // stands down when the venue sky comes first, but here it came second, so a phone drew and held two skies to show one. On the phone
  // tier, on the basketball courts, the covered dome and ring go (their meshes and their sky textures). 0 = kept, as before.
  if (/^basketball_/.test(modeId) && (ctx.scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' && feel('perf.coveredSkyOff', COVERED_SKY_OFF) >= 0.5
    && ctx.scene.getMeshByName('nexus_sky')) {
    // (disabled, and their material and textures freed; the backdrop's own dispose still owns the meshes)
    for (const name of ['bk_dome', 'bk_ring']) { const m = ctx.scene.getMeshByName(name); if (m && !m.isDisposed()) { m.setEnabled(false); m.material?.dispose(false, true); m.material = null; } }
  }
  // A mode that lit its own scene keeps its own lighting: drop the venue's pair (and the shadow map hanging off its
  // sun) rather than stacking a second rig on top of the first.
  if (options.keepModeLights ?? hadModeLights) {
    for (const name of ['nexus_fill', 'nexus_sun']) {
      const light = ctx.scene.getLightByName(name);
      if (!light) continue;
      for (const gen of light.getShadowGenerators()?.values() ?? []) gen.dispose();
      light.dispose();
      console.info(`[NEXUS] mountVenue: kept the mode's own lights, dropped ${name}`);
    }
  }
  // Ship Pass 6 phase 5: under a scanned map the procedural court plane must not render — it z-fought the scan and mirrored the
  // dusk dome as an orange slab (threes, three-point). It stays in the scene for bounds and camera logic.
  if (spec.mapKey) { for (const m of built.root.getChildMeshes()) if (m.name === 'venue_ground') m.isVisible = false; }
  // Pass 7 phase 2 spread: a tiled grain (detail map) over the procedural floor — grass on pitches, diamonds and greens,
  // sand on the beach court, asphalt on the street, a faint concrete grain on hardcourt. Markings are the albedo and stay.
  else applyFloorDetail(ctx.scene, built.root, spec.ground.kind, spec.ground.size);

  // Ship pass 4, phase 2: the CC0 prop dressing for this venue (visual/VenueProps.ts),
  // loaded async under the venue root and disposed with it. Placements live in
  // venuePropSets.ts and stay outside every play area.
  // Phase 3: the navmesh for this venue's map (scripts/venue/navmesh-gen.mts → public/models/navmesh).
  let nav: NavBounds | null = null;
  if (spec.mapKey) void NavBounds.load(spec.mapKey).then((n) => { nav = n; if (n) console.info(`[NEXUS] navmesh "${spec.mapKey}": ${n.data.polys.length} polys`); });
  // lane/rich-look (art.showcaseCourt, 0 = as before): 1v1 at Venice stands in its own set; today's dressing is not asked for at all
  // lane/rich-venice (art.showcaseVenice, 0 = as before): 3v3 and 3-Point too (3-Point plays on the 1v1 spec; the hook asks the running game, never the spec alone)
  const showcase = (modeId === 'basketball_h2h' || modeId === 'basketball_3v3') && !options.arena && !options.look && !location && showcaseWanted(ctx.scene, options.location);
  const propSet = showcase ? null : options.arena ? options.arena.look.propSet : options.look && options.look.propSet !== undefined ? options.look.propSet : location && location.propSet !== undefined && location.propSet !== null ? (location.propSet || null) : propSetFor(modeId);

  // THE SURROUND (2026-09-13). A venue's `ground` is its PLAYING SURFACE — tennis 16 × 34 m, the diamond
  // 46 × 46 — and its props are authored by eye in a much wider ring around it. Nothing ever checked that
  // the world reached them, so the ground audit found eighteen things standing over the void in tennis
  // alone (the palms at x ±16…±28 and the entire crowd tier at z ±28), a grandstand floating at z 47.5 in
  // derby, and trees past the touchline in football and penalty.
  //
  // Derived rather than authored, because authoring it per venue is exactly how it drifted: whatever a
  // venue stands around itself, there is now ground under it. Unlit-cheap (one plane, one material) and
  // laid 4 cm under the playing surface so it never z-fights the markings.
  let surround: AbstractMesh | null = null;
  // NOT gated on spec.mapKey. A scanned map is a floor for the PLAYING AREA only — it is a scan of a court,
  // not of the county around it — so a mapped venue needs the surround at least as much as an unmapped one:
  // tennis, derby and penalty all carry a mapKey and all three were the ones floating props. The surround sits
  // 4 cm under everything, so it shows only where nothing else reaches.
  // 2026-12-17: what is built round the place itself (a fight arena, a court location, a picked look), beside its prop set's own.
  const builtKeys = showcase ? [] : structureKeys({ arenaId: options.arena?.id, locationId: location?.id, modeId, lookId: options.arena ? undefined : options.look?.id });
  const stood = [...(propSet ? VENUE_PROP_SETS[propSet] ?? [] : []), ...(structuresOn() && !spec.props.some((p) => p.kind === 'stage') ? [...builtKeys, ...structureKeys({ propSet })].flatMap((k) => VENUE_STRUCTURES[k]).map((s) => ({ kit: '', model: s.kind, at: [s.x, 0, s.z] as [number, number, number] })) : [])];
  // Blossom lays its own ground to the horizon (courtLocations GROUND_DISC): a second plane at the same height would fight it
  if (stood.length && location?.id !== 'blossom') {
    const [sw, sd] = surroundSize(stood, spec.ground.size);
    if (sw > spec.ground.size[0] || sd > spec.ground.size[1]) {
      surround = MeshBuilder.CreateGround('venue_surround', { width: sw, height: sd }, ctx.scene);
      surround.position.y = -0.04;
      surround.parent = built.root;
      surround.isPickable = true;                 // props snapToGround onto it, and bodies can stand on it
      surround.receiveShadows = true;
      const sm = new PBRMaterial('venue_surround_m', ctx.scene);
      sm.albedoColor = Color3.FromHexString(surroundColor(spec.ground.kind));
      sm.metallic = 0; sm.roughness = 1;
      surround.material = sm;
      // grain, so it is not an unbroken plane the eye reads as paper (the tennis frame that caught the value)
      // GroundKind is the four the grain generator actually draws; snow, water and floor have no tile and
      // simply go without one rather than borrowing a wrong grain.
      const dk = surroundDetail(spec.ground.kind);
      if (dk === 'grass' || dk === 'concrete' || dk === 'asphalt' || dk === 'sand') {
        applyFloorDetailToMesh(ctx.scene, surround, { kind: dk, blend: 0.5 }, [sw, sd]);
      }
      console.info(`[NEXUS] surround ${sw.toFixed(0)} x ${sd.toFixed(0)} m under "${propSet}" (ground ${spec.ground.size.join('x')})`);
    }
  }
  if (location) paintCourtFloor(ctx.scene, built.root, location.id);   // owner 2026-12-26: the place's own floor colours on the canvas the court already has (court.ownFloor), before decorate() wears the paint
  if (location?.decorate) location.decorate(ctx.scene, built.root);   // blossom trees, starfields: meshes after the build, under the venue root
  // owner 2026-12-26: the rooftop's real night (court.rooftopNight): the place's share of the light, the pool on the floor, the lamps behind the
  // hoop. After decorate(); the kit's fences and the roof's gear stream in later and are taken in then (`late`, below).
  const night = location?.id === 'rooftop' && rooftopNightOn() ? mountRooftopNight(ctx.scene, built.root, venueBounds(spec)) : null;
  const courtSet = location ? mountCourtPhoneSet(ctx.scene, built.root) : null;
  // DARK ON PURPOSE (owner 2026-12-26): on a place whose sky is black by design the watchdog judges the court's floor when the whole
  // frame reads black (core/RenderWatchdog.ts). The floor is the spec's own ground rectangle, the one the court is painted on.
  if (location?.darkBackdrop) {
    const b = venueBounds(spec);
    const dark: DarkBackdrop = { floor: { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, y: b.minY } };
    (ctx.scene.metadata ??= {}).felDarkBackdrop = dark;
  }
  // The scanned court is mounted for the half-court rim (z −1.32). Dunk's rim is at z −11, so under dunk the scan slides −9 so
  // its north baseline meets the rim (owner's Luma reference, 2026-09-06: the hoop stands on the apron right behind the paint).
  // Per-mode slide of the mounted map along z (metres), applied once the async mount lands:
  //  · dunk: −9 puts the scan's baseline rim where the spec's rim stands (owner's Luma reference)
  const MAP_SLIDE_Z: Record<string, number> = { basketball_dunk: -9 };
  // Per-mode flatten boxes (world metres, before the slide): baked junk pushed under the floor once the mount lands.
  //  · penalty: the stadium's two "goals" are SOLID low-poly blocks ~2 m deep on each goal line — the keeper stood inside one
  //    (feet showing) and sliding the map only moved the other under the camera (measured 2026-09-06). Both go; the spec's
  //    white goal frame stands alone.
  //  · the venice courts need no box: their scan carries no mesh at all now (map-data meshDisabled) — its two 5.7 m walls
  //    of sideline clutter were the black slab on the right of the court, and its floor is painted over.
  //  · SHARED-PLACE-FLOOR (2026-09-14): the scan's whole PITCH is the eye's "melted field" — triangle soup with the grass
  //    texture smeared across it. The interior inside its stands (x ±8, z −9.3…11.5, measured top-down) goes under the
  //    floor, and SCAN_FIELD_PAINT below lays a real pitch where it was. The goal blocks sit inside the same box.
  const MAP_FLATTEN: Record<string, FlattenBox[]> = {
    penalty: [
      { x: [-4.6, 4.6], z: [6.8, 12.0] }, { x: [-4.6, 4.6], z: [-12.0, -6.8] },
      { x: [-8.1, 8.1], z: [-9.4, 11.6], yAbove: -3, floorY: -0.3 },
    ],
  };
  // The painted field that replaces a flattened scan pitch: [width, depth] and centre in world metres, inside the scan's
  // stands so it never slices a bottom row. Feet stand on it at y 0 (the scan floor measured −0.01 at the spot).
  const SCAN_FIELD_PAINT: Record<string, { size: [number, number]; center: [number, number] }> = {
    penalty: { size: [16.2, 21.0], center: [0, 1.1] },
  };
  const scanShiftZ = !location && spec.mapKey ? (MAP_SLIDE_Z[modeId] ?? 0) : 0;
  const flatten = !location && spec.mapKey ? MAP_FLATTEN[modeId] : undefined;
  // A meshDisabled map never puts a node in the scene — polling 80 times for one is 20 s of nothing.
  if ((scanShiftZ || flatten) && spec.mapKey && !MAPS[spec.mapKey]?.meshDisabled) {
    const key = `nexus_venue_map_${spec.mapKey}`; let tries = 0;
    const settle = (): void => {
      const node = ctx.scene.getTransformNodeByName(key);
      if (node) {
        if (flatten) { const n = flattenMapBoxes(node, flatten); console.info(`[NEXUS] map "${spec.mapKey}": flattened ${n} vertices in ${flatten.length} boxes`); }
        if (scanShiftZ) node.position.z += scanShiftZ;
        if (sceneOneLook(ctx.scene)) hideMeltedScan(node, spec.mapKey!);   // the one look: the bowl, the stands and the glass stand without the scan's melted lumps
        return;
      }
      if (tries++ < 80) setTimeout(settle, 250);
    };
    settle();
  }
  const fieldPaint = !location && spec.mapKey ? SCAN_FIELD_PAINT[modeId] : undefined;
  if (fieldPaint) {
    const plane = MeshBuilder.CreateGround('venue_field_paint', { width: fieldPaint.size[0], height: fieldPaint.size[1] }, ctx.scene);
    plane.position.set(fieldPaint.center[0], 0, fieldPaint.center[1]);
    plane.parent = built.root; plane.isPickable = true; plane.receiveShadows = true;
    plane.material = fieldMaterial(ctx.scene, 'venue_field_paint_m', {
      size: fieldPaint.size, center: fieldPaint.center, base: spec.ground.color,
      marks: spec.ground.markings === 'diamond' || spec.ground.markings === 'penalty' ? spec.ground.markings : 'none',
    });
    applyFloorDetailToMesh(ctx.scene, plane, { kind: 'grass', blend: 0.35 }, fieldPaint.size);
  }
  // owner 2026-09-05: the concept photo rebuilt as scenery. DUNK-VENICE-ENV-RENDER (2026-09-28): the dunk (and the duel, which
  // mounts the same venue) stands in its own Venice — beach, bike path and promenade, no lawn; the other hoops courts keep theirs.
  // FIRST-DUNK-BUDGET: the dressing's jobs — started together by mountDressing(), at once unless the mode deferred them
  const dressingJobs: Array<() => Promise<void> | void> = [], landedJobs: Array<() => void> = [];
  const hooks: DressingHooks | undefined = options.deferDressing ? { start: (job) => { dressingJobs.push(job); }, landed: (job) => { landedJobs.push(job); } } : undefined;
  const ownDress = (): void => {   // lane/rich-look: today's Venice and its hoop, also what stands if the showcase's file does not come
  if (!location && /^basketball_/.test(modeId)) decorateVeniceBoardwalk(ctx.scene, built.root, scanShiftZ, modeId === 'basketball_dunk' || (VQ.venice() && /^basketball_(h2h|3v3)$/.test(modeId)) ? 'venice-dunk' : 'lawn', hooks,
    // hoops-p08: the cut-out crowd strip stands behind the dunk's rim only (1v1, 3v3 and 3-Point share basketball_h2h / _3v3)
    { crowdCards: modeId === 'basketball_dunk' || feel('venue.halfCourtCrowdCards', HALF_COURT_CROWD_CARDS) >= 0.5, phoneRail: modeId !== 'basketball_dunk' });   // VENUE-QUALITY v1: venue.veniceHoopsV1 (off) gives 1v1/3v3 the dunk's Venice
  void dressHoop(ctx.scene, built.root);   // owner 2026-09-05: the scanned Venice hoop stands in for the procedural one, every court, every location
  };
  if (showcase) {
    const stubs = built.root.getChildTransformNodes(true).filter((n) => n.name.startsWith('prop_')); for (const n of stubs) n.setEnabled(false);
    const set = mountShowcaseCourt(ctx.scene, built.root, () => { for (const n of stubs) if (!n.isDisposed() && n.name.startsWith('prop_hoop_')) n.setEnabled(true); ownDress(); });
    dressingJobs.push(() => set.ready.then(() => undefined));
  } else ownDress();
  let props: VenuePropsHandle | null = null; let propsGone = false;
  let structures: StructuresHandle | null = null;
  if (builtKeys.length) dressingJobs.push(() => { if (!propsGone) structures = mountStructures(ctx.scene, builtKeys, { parent: built.root }); });
  // HIDE THE STUBS WHEN THE KIT IS ON (SHARED-PLACE-FLOOR). A spec's 'palm' is a cylinder under a six-sided cone and its
  // plain 'lamp' is a pole with a glowing ball; both were placeholders for exactly what the CC0 set stands around the same
  // venue (real palms, real light masts), so a venue with a set drew both — a cone tree beside a palm. Only once the set
  // has actually loaded, so a failed kit still leaves the venue its stubs. A COLOURED lamp is a stage light, not a stub.
  const stubNodes = (): TransformNode[] => spec.props
    .filter((p) => p.kind === 'palm' || (p.kind === 'lamp' && !p.color))
    .map((p) => built.root.getChildTransformNodes(true).find((n) => n.name === `prop_${p.kind}_${p.position[0]}_${p.position[2]}`))
    .filter((n): n is TransformNode => !!n);
  // PLACE-TRUE-BODY (2026-09-22): the stubs are HIDDEN FROM THE FIRST FRAME when a kit is declared, not after it loads.
  // Hiding them only once mountVenueProps resolved left the cylinder-and-cone "lollipop" palms on screen for the whole
  // async load — every early frame, every capture that fired before the kit landed, and every mount whose kit was slow —
  // which is the PLACEHOLDER Venice the eye kept refusing. Same shape as the placeholder bodies below: built hidden, and
  // brought back only as the FALLBACK when the kit genuinely fails (no handle, zero props, or a rejected load).
  const setStubs = (on: boolean): number => { const stubs = stubNodes(); for (const n of stubs) n.setEnabled(on); return stubs.length; };
  if (propSet) {
    const hidden = setStubs(false);
    if (hidden) console.info(`[NEXUS] ${modeId}: ${hidden} placeholder palms/lamps hidden from mount (the "${propSet}" kit is declared)`);
    const fallback = (why: string) => {
      if (propsGone) return;
      const shown = setStubs(true);
      if (shown) console.warn(`[NEXUS] ${modeId}: the "${propSet}" kit ${why} — ${shown} stub palms/lamps restored as the fallback`);
    };
    dressingJobs.push(() => mountVenueProps(ctx.scene, propSet, built.root).then((h) => {
      if (propsGone) { h?.dispose(); return; }
      props = h;
      if (h && h.count > 0) console.info(`[NEXUS] ${modeId}: "${propSet}" kit on — placeholder palms/lamps stay hidden`);
      else fallback('loaded no props');
    }, () => fallback('failed to load')));
  }
  let dressing: Promise<void> | null = null;
  let dressingPaced = false;   // RUNUP-STALL-4: paceDressing() (knob on only); off, the jobs start together as before
  const pacedJobs = (): Promise<unknown> => onePerFrame(dressingJobs.map((job) => () => Promise.resolve(job())), (cb) => { ctx.scene.onBeforeRenderObservable.addOnce(cb); }, () => disposed);
  let dressed!: () => void; const late = new Promise<void>((r) => { dressed = r; });   // scenery-seat: the dressing is in, whenever it was asked for
  const mountDressing = (): Promise<void> => (dressing ??= (dressingPaced ? pacedJobs() : Promise.all(dressingJobs.map((job) => job()))).then(() => {
    if (!propsGone) for (const job of landedJobs) job();
    dressed();
  }));
  if (!options.deferDressing) void mountDressing();
  if (night) void late.then(() => { if (!disposed && !ctx.scene.isDisposed) night.dim(); });
  noteFieldVenue(ctx.scene, modeId, built.root, () => dressing, late);   // lane/field-perf: read by the phone set of the field modes only

  // M104: hand the shot back to the mode's follow-cam. The venue's ArcRotate
  // camera stays in the scene (its scenery is unaffected by which camera
  // renders) but is detached from input and no longer active, so the
  // CameraDirector the mode drives every frame is what the player sees.
  if (options.keepGameplayCamera && gameplayCam && gameplayCam !== built.camera) {
    try { built.camera.detachControl(); } catch { /* no canvas attached */ }
    ctx.scene.activeCamera = gameplayCam;
    console.info(`[NEXUS] mountVenue("${modeId}"): kept gameplay camera "${gameplayCam.name}" `
      + `active; venue camera "${built.camera.name}" is scenery-only.`);
  }

  // Hand the camera the venue footprint. Without this the M64 bounds clamp has
  // nothing to clamp against and the camera can leave the venue entirely — the
  // full-court 3v3 case that produced E26.
  // The footprint must include the ground's OFFSET, not just its size. Grounds
  // are centred on the origin by default, so `size` alone was the whole story
  // until half-court venues started offsetting theirs to sit around the half
  // actually played (1v1 and 3v3, so the painted key lands under the basket).
  //
  // Without the offset the camera is clamped to a box the court no longer
  // occupies. 3v3's ground is 18x20 offset +7.8 — spanning z -2.2..17.8 — but
  // the bounds said z -10..10, so the camera was pinned at z 8.8 (10 minus the
  // 1.2 margin) while asking to sit at 17.8. Pinned 2.8m behind the hero while
  // still holding the preset's full height, that is a ~60 degree pitch against a
  // preset declaring 28, and the hero drops out of the bottom of frame: the
  // [FEL-FRAME] lines that survived the 3v3 pass.
  // Phase 6: the camera may use the whole map, not just the painted ground. Union the ground box
  // with the map's measured walkabout bounds (map-data boundsMin/Max, world frame after mapOffset):
  // three-point's corner racks wanted the camera at x ±11 on a 16 m half-court box and were pinned
  // 4.0 m from the shooter. Occlusion still handles the fence; the box only stops escapes.
  const camBox = venueBounds(spec);
  const mapCfg = spec.mapKey ? MAPS[spec.mapKey] : undefined;
  if (mapCfg?.boundsMin && mapCfg.boundsMax) {
    const ox = mapCfg.mapOffset?.[0] ?? 0, oz = mapCfg.mapOffset?.[2] ?? 0;
    camBox.minX = Math.min(camBox.minX, mapCfg.boundsMin[0] + ox); camBox.maxX = Math.max(camBox.maxX, mapCfg.boundsMax[0] + ox);
    camBox.minZ = Math.min(camBox.minZ, mapCfg.boundsMin[2] + oz); camBox.maxZ = Math.max(camBox.maxZ, mapCfg.boundsMax[2] + oz);
  }
  ctx.camDirector?.setBounds?.(camBox);

  const placeholders = built.actors;
  // NO PLACEHOLDER BODIES, EVER (owner's standing rule; 2026-09-13).
  //
  // These are armless capsule stand-ins. Ship Pass 6 made every mode hide them once its real bodies landed,
  // and added a 2.5 s auto-hide for the modes that forgot — which meant that for the first two and a half
  // seconds of EVERY venue mount, capsule people were on screen. Usually behind a loading splash; not always,
  // and "usually" is not the standard the rule sets.
  //
  // They are built HIDDEN now. Nothing depended on seeing them — every consumer in the tree calls
  // hidePlaceholders() — and the original rationale (a readable scene if spawning fails) is served better by
  // the error screen the harness already shows than by a court full of capsules. showPlaceholders() stays for
  // an authoring pass that genuinely wants to compose a venue before any rig exists.
  for (const a of placeholders) a.getChildMeshes().forEach((m) => { m.isVisible = false; });
  let disposed = false;
  void disposed;

  // MUSIC-SUITE P8, dance-only (see the VenueHandle.beatProps doc): gathered once, synchronously — every 'lamp' /
  // 'banner' / 'podium' prop is built by buildProp() with no async load to race (unlike the CC0 kit props above).
  const beatProps = modeId === 'dance' ? {
    lamps: built.root.getChildTransformNodes(true).filter((n) => n.name.startsWith('prop_lamp_')),
    banners: built.root.getChildTransformNodes(true).filter((n) => n.name.startsWith('prop_banner_')),
    podium: built.root.getChildTransformNodes(true).filter((n) => n.name.startsWith('prop_podium_')),
  } : undefined;

  return {
    built,
    beatProps,
    placeholders,
    get nav() { return nav; },
    constrain(pos: Vector3) { if (!nav) return false; const [x, z] = nav.constrain(pos.x, pos.z); pos.x = x; pos.z = z; return true; },
    /** Kept for every caller that already asks; they start hidden, so this is now a belt-and-braces no-op. */
    hidePlaceholders() {
      for (const a of placeholders) {
        a.getChildMeshes().forEach((m) => { m.isVisible = false; });
      }
    },
    /** Compose a venue before any rig exists — the only reason these bodies are still built at all. */
    showPlaceholders() {
      for (const a of placeholders) {
        a.getChildMeshes().forEach((m) => { m.isVisible = true; });
      }
    },
    mountDressing,
    paceDressing() { dressingPaced = true; },
    dispose() {
      disposed = true;
      ctx.camDirector?.invalidateBounds?.();
      courtSet?.dispose();   // before the pieces it stands in for
      propsGone = true; props?.dispose(); props = null; structures?.dispose(); structures = null;
      built.dispose();
    },
  };
}

// ── WIRING, per mode ──────────────────────────────────────────────────────
//
// In a ModeDefinition.load(ctx), REPLACING the VenueKit.buildCourt(...) call:
//
//   import { mountVenue } from '../core/NexusVenue';
//   let venue: VenueHandle | null = null;
//   …
//   venue = mountVenue(ctx, 'basketball_h2h');
//   …spawn characters as usual…
//   venue?.hidePlaceholders();
//
// and in dispose():
//
//   venue?.dispose(); venue = null;
//
// MODE ID MAPPING — the web routes and the Nexus mode ids are not the same
// strings, and guessing wrong yields a silent VenueKit fallback:
//
//   route /play/dunk        → 'basketball_dunk'
//   route /play/onevone     → 'basketball_h2h'
//   route /play/threevthree → 'basketball_3v3'
//   route /play/karate      → 'karate_endless'
//   route /play/carnival    → 'court_carnival'
export const ROUTE_TO_VENUE: Record<string, string> = {
  dunk: 'basketball_dunk',
  onevone: 'basketball_h2h',
  threevthree: 'basketball_3v3',
  karate: 'karate_endless',
  carnival: 'court_carnival',
  tennis: 'tennis',
  volleyball: 'volleyball',
  dance: 'dance',
};
