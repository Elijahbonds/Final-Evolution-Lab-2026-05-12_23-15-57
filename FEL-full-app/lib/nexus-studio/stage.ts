// THE EDITOR'S STAGE (docs/NEXUS-STUDIO.md §4.1): the harness's look stack through the harness's own function
// (lib/babylon/core/lookStack.ts mountLookStack, which ModeHarness.mountMode calls) — so what the viewport draws is what the
// mode draws, by construction. stage.order.test.ts holds both callers to it.
//
//   mountLookStack (createEngine → applyCanvasFit → detectRenderTier → Scene (+ felTier, felModeId) → the camera →
//   mountLightRig → mountSsao (when the tier asks) → mountBackdrop → autoInk → CameraDirector → mountLetterbox) →
//   load(): mountVenue(spec, { keepGameplayCamera, look }) + the Studio layers (runtime.ts, the mode's own call) →
//   liftBlackMaterials → lights.adoptRest → lights.captureVenue
//
// Not mounted, on purpose: the game session (READY gate, body seam, session store, results), the perf guard (adaptive
// quality would move the budget meter under the creator's feet) and the dev PerfMonitor overlay (the meter replaces it).

import { ArcRotateCamera, TransformNode, UniversalCamera, Vector3 } from '@babylonjs/core';
import type { AbstractEngine, Scene, TargetCamera } from '@babylonjs/core';
import { mountLookStack } from '../babylon/core/lookStack';
import type { FitResult } from '../babylon/core/canvasFit';
import type { QualityTier } from '../babylon/scene/QualityTier';
import { liftBlackMaterials, type LightRigHandle } from '../babylon/scene/LightRig';
import type { CameraDirector } from '../babylon/core/CameraDirector';
import { mountVenue, type VenueHandle } from '../babylon/core/NexusVenue';
import type { StudioVenueExport } from './exportVenue';
import { castFrameFor, targetOf } from './targets';
import {
  studioLook, mountMeshyLayer, mountFixtureLayer, mountDecalLayer, mountCrowdLayer, mountWeatherLayer, type Layer,
} from './runtime';
import { mountBuildingLayer } from './buildingLayer';   // lane/homes-cities
import { mountCastLayer, mountCrowdCastLayer, type CastLayer, type CrowdCastLayer } from './castLayer';
import type { CrowdReactions } from './castCheer';
import { VenueKit } from '../babylon/visual/VenueKit';
import { mountFootballFx } from '../babylon/court/FootballFx';

/**
 * §11: the target mode's own field furniture, built by the mode's own builders so the creator edits around the field the mode
 * plays on (Football Rush lays VenueKit's gridiron over the spec's ground and stands FootballFx's flood towers round it).
 * Editor-side only: it is never exported — the mode builds its own in load(). Returns its dispose (null: disposed with the scene).
 */
export function mountTargetFurniture(scene: Scene, kind: 'gridiron' | undefined, tier: QualityTier): { dispose(): void } | null {
  if (kind !== 'gridiron') return null;
  VenueKit.buildGridiron(scene);   // FootballRushMode.load()'s own call: the street-turf field, its lines and posts
  // FootballRushMode.load()'s own FootballFx: the flood towers, down lines and pylons (fieldHalfW 21, goal 40, end 45)
  return mountFootballFx(scene, { phone: tier === 'mobile', fieldHalfW: 21, goalZ: 40, endZ: 45 });
}

/** §11: under a target's own field the spec's ground hides, as the mode hides it (FootballRushMode: `venue_ground_under`). */
function hideSpecGround(venue: VenueHandle | null): void {
  if (!venue) return;
  for (const m of venue.built.root.getChildMeshes()) if (m.name === 'venue_ground') { m.visibility = 0; m.name = 'venue_ground_under'; m.isPickable = false; }
}

export type StageLayer = 'venue' | 'meshy' | 'fixtures' | 'decals' | 'crowd' | 'weather' | 'cast' | 'buildings';
export const STAGE_LAYERS: readonly StageLayer[] = ['venue', 'meshy', 'fixtures', 'decals', 'crowd', 'weather', 'cast', 'buildings'];

export interface StageOpts {
  canvas: HTMLCanvasElement | null;
  /** Tests (NullEngine) and a stage rebuilt on the same engine pass it; otherwise createEngine makes one. */
  engine?: AbstractEngine;
  exp: StudioVenueExport;
  /** The budget meter's Phone switch forces the mobile tier; otherwise the device decides, as in a mode. */
  tier?: QualityTier;
}

export interface Stage {
  readonly engine: AbstractEngine;
  readonly scene: Scene;
  readonly tier: QualityTier;
  readonly fit: FitResult | null;
  /** The mode's camera: the CameraDirector drives it (the intro and replay previews draw through it). */
  readonly shot: TargetCamera;
  readonly orbit: ArcRotateCamera;
  readonly fly: UniversalCamera;
  readonly lights: LightRigHandle;
  readonly camDirector: CameraDirector;
  readonly venue: VenueHandle | null;
  /** Where the play happens: the export's subject mark, else the target mode's hero spot. */
  subject(): Vector3;
  objective(): Vector3;
  /** Re-mount the named layers from a new export (the viewport diffs exports and names what changed). */
  realise(exp: StudioVenueExport, layers: Iterable<StageLayer>): void;
  dispose(opts?: { keepEngine?: boolean }): void;
}

export async function mountStage(opts: StageOpts): Promise<Stage> {
  const { canvas } = opts;
  let exp = opts.exp;
  const target = targetOf(exp.target);
  // 1–6: the look stack — the SAME function ModeHarness.mountMode calls (lib/babylon/core/lookStack.ts): engine, canvas fit,
  // tier, the scene marked with the target mode (lookPolicy, the fixture / sky / decal gates and the kit defaults see it),
  // the play camera, the rig, SSAO by tier, the backdrop, the ink, the director on the mode's preset and its letterbox.
  // The editor's own cameras are made in the camera hook, before the rig, so the post pipeline and SSAO attach to the orbit.
  let orbit!: ArcRotateCamera;
  let fly!: UniversalCamera;
  const look = await mountLookStack({
    canvas, engine: opts.engine, tier: opts.tier,
    modeId: target?.modeId ?? exp.target,   // §13.3: the definition's own modeId where it is not the registry key (Derby: 'derby' since BASEBALL-REGISTER)
    camPreset: target?.camPreset ?? 'court',
    mood: () => exp.mood,
    onCamera: (scene) => {
      orbit = new ArcRotateCamera('studio_orbit', Math.PI / 2, 1.0, 38, new Vector3(0, 1, -2), scene);   // from the play camera's side (+z, looking −z)
      orbit.lowerRadiusLimit = 2; orbit.upperRadiusLimit = 260; orbit.upperBetaLimit = Math.PI / 2 - 0.02; orbit.minZ = 0.1; orbit.maxZ = 2000;
      orbit.wheelDeltaPercentage = 0.02; orbit.panningSensibility = 60;
      fly = new UniversalCamera('studio_fly', new Vector3(0, 6, 28), scene);
      fly.minZ = 0.1; fly.maxZ = 2000; fly.speed = 0.6; fly.setTarget(new Vector3(0, 1, 0));
      fly.keysUp = [87]; fly.keysDown = [83]; fly.keysLeft = [65]; fly.keysRight = [68]; fly.keysUpward = [69]; fly.keysDownward = [81];
      scene.activeCamera = orbit;
      return orbit;
    },
  });
  const { engine, fit, tier, scene, lights, ssao, backdrop, unink, camDirector, letterbox } = look;
  const shot = look.camera;

  // 7: load() — the venue the mode mounts, with the Studio look, then the Studio's layers (runtime.ts: the mode's calls)
  const ctx = { scene, canvas: canvas ?? undefined, camDirector };
  let venue: VenueHandle | null = null;
  const layers: Partial<Record<Exclude<StageLayer, 'venue' | 'cast'>, Layer>> & { cast?: CastLayer; crowdCast?: CrowdCastLayer } = {};
  // studio-4b: the characters seated among the fans sit in the stands' empty seats, so a stand edit re-seats them too
  // studio-5: they hear the crowd layer's reactions (castCheer.ts), so a crowd re-mount re-mounts them on the new crowd
  const mountCrowdCast = (): void => {
    layers.crowdCast?.dispose();
    const hears = (layers.crowd as { crowd?: CrowdReactions | null } | undefined)?.crowd ?? null;
    layers.crowdCast = mountCrowdCastLayer(scene, exp.cast?.crowd, exp.crowd, { tier, frame: castFrameFor(exp.target), hears });
  };
  const subject = (): Vector3 => Vector3.FromArray(exp.subject ?? target?.subject ?? [0, 0, 0]);
  const objective = (): Vector3 => Vector3.FromArray(target?.objective ?? [0, 0, -10]);
  const mountLayer = (name: StageLayer): void => {
    switch (name) {
      case 'venue': {
        venue?.dispose();
        const keep = scene.activeCamera;
        venue = mountVenue(ctx, exp.spec, { keepGameplayCamera: true, look: studioLook(exp) });
        venue?.hidePlaceholders();
        if (target?.furniture) hideSpecGround(venue);
        if (keep) scene.activeCamera = keep;
        return;
      }
      case 'meshy': layers.meshy?.dispose(); layers.meshy = mountMeshyLayer(scene, null, exp.meshy); return;
      case 'fixtures': layers.fixtures?.dispose(); layers.fixtures = mountFixtureLayer(scene, null, exp.fixtures); return;
      case 'decals': layers.decals?.dispose(); layers.decals = mountDecalLayer(scene, tier, exp.decals); return;
      case 'buildings': layers.buildings?.dispose(); layers.buildings = mountBuildingLayer(scene, null, tier, exp.buildings ?? []); return;   // lane/homes-cities
      case 'crowd': layers.crowd?.dispose(); layers.crowd = mountCrowdLayer({ scene }, exp.crowd); if (layers.crowdCast) mountCrowdCast(); return;
      // track 3: the cast character on the mode's own hero spot, on the real rig (castLayer.ts) — RIG-ADJACENT
      case 'cast': layers.cast?.dispose(); layers.cast = mountCastLayer(scene, exp.cast?.player, target?.subject ?? [0, 0, 0], target?.subjectYaw ?? 0, castFrameFor(exp.target)); mountCrowdCast(); return;
      case 'weather': layers.weather?.dispose(); layers.weather = mountWeatherLayer(scene, lights, exp.weather, target?.weatherFamily ?? 'court', { tier, keepSky: !!exp.look.sky }); return;
    }
  };
  const meta = scene.metadata as Record<string, unknown>;
  const glossy = (): void => { if (exp.glossyFloor) meta.felStudioGround = 'court'; else delete meta.felStudioGround; };
  glossy();
  for (const l of STAGE_LAYERS) mountLayer(l);
  const furniture = mountTargetFurniture(scene, target?.furniture, tier);
  // 8: after load — the harness's three calls
  liftBlackMaterials(scene);
  lights.adoptRest();
  lights.captureVenue(subject());

  // an anchor at the subject, for the previews' and the gizmo's frames of reference
  const anchor = new TransformNode('__studio_subject', scene);
  anchor.position.copyFrom(subject());

  return {
    engine, scene, tier, fit, shot, orbit, fly, lights, camDirector,
    get venue() { return venue; },
    subject, objective,
    realise(next, which) {
      exp = next;
      glossy();
      const set = new Set(which);
      for (const l of STAGE_LAYERS) if (set.has(l)) mountLayer(l);
      if (set.has('venue')) liftBlackMaterials(scene);
      // FixtureLights, SkyDome, Atmosphere and GlossyFloor are mounted by captureVenue: a new venue or new fixtures re-run it
      if (set.has('venue') || set.has('fixtures')) lights.captureVenue(subject());
      anchor.position.copyFrom(subject());
    },
    dispose(o = {}) {
      furniture?.dispose();
      for (const l of Object.values(layers)) l?.dispose();
      venue?.dispose(); venue = null;
      letterbox.dispose(); unink(); backdrop.dispose(); ssao?.dispose(); lights.dispose();
      scene.dispose();
      if (!o.keepEngine) engine.dispose();
    },
  };
}
