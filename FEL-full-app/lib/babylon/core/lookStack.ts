// THE LOOK STACK — what every mode is drawn through, in one place (docs/NEXUS-STUDIO.md §4.1).
//
//   createEngine → applyCanvasFit → detectRenderTier → Scene (+ felTier, felModeId) → [onScene] → the camera → [onCamera] →
//   the mood (read once) → mountLightRig → mountSsao (when the tier asks) → mountBackdrop → autoInk → CameraDirector →
//   mountLetterbox
//
// Then the caller's load(), then the three after-load calls every caller makes itself: liftBlackMaterials → lights.adoptRest →
// lights.captureVenue (they sit in the caller's own load watchdog / re-realise paths, so they are not here).
//
// Two callers: ModeHarness.mountMode (every mode) and the Nexus Studio's editor stage (lib/nexus-studio/stage.ts). One function
// is what makes "the editor draws what the mode draws" true by construction rather than by a test that compares two copies.
// The order and the calls are exactly the harness's as they were before the extraction; the harness's own work that sat in
// between (the perf guard and the agent bridge after the scene; nothing between the camera and the rig) runs in the hooks at
// the same point. lookStack.test.ts holds the order.

import { releaseParkedStage } from './parkedStage';
import { Scene, TargetCamera, Vector3 } from '@babylonjs/core';
import type { AbstractEngine, Camera } from '@babylonjs/core';
import { createEngine } from './createEngine';
import { applyCanvasFit, setCanvasBudget, MAX_BACKING_PIXELS, type FitResult } from './canvasFit';
import { backingBudget, readEdgeKnobs } from '../scene/renderEdges';   // lane/sharp-edges
import { CameraDirector, type FOLLOW_PRESETS } from './CameraDirector';
import { detectRenderTier, mountSsao, tierRigSettings, type QualityTier, type SsaoHandle } from '../scene/QualityTier';
import { mountLightRig, type LightRigHandle } from '../scene/LightRig';
import type { VenueMood } from '../scene/moods';
import { mountBackdrop, MOOD_TO_FAMILY, type BackdropFamily } from '../visual/Backdrops';
import { autoInk, inkStyleFor, noteInkMood } from '../visual/AnimeInk';
import { mountLetterbox } from '../visual/Letterbox';
import { installPhoneActiveTrim } from '../scene/phoneTrim';   // lane/owner-1016: a phone's active list leaves out the loaders' empty roots
import { hintRouteMode } from './webgpuRoute/modeAllow';   // quality pass 27
import { setRunningMode } from './runningMode';
import { noteEngineOnScene } from './webgpuRoute/engineNote';   // quality pass 27: the live engine's note, badge and proof recorder (all off by default)
import { installPhoneTextureCap } from '../scene/phoneTextureCap';   // phone-perf: model textures ≤ 1024² on a phone

export interface LookStackOpts {
  canvas: HTMLCanvasElement | null;
  /** An engine to build on (tests' NullEngine, a stage rebuilt on its engine): no canvas fit then. Else createEngine(canvas). */
  engine?: AbstractEngine;
  /** On the scene as `felModeId` (lookPolicy, kit defaults, the fixture / sky / decal gates) and the ink style's key. */
  modeId: string;
  /** A forced tier (the Studio's Phone switch). Else the device decides, as in a mode. */
  tier?: QualityTier;
  /** The mood, read ONCE after the camera — a mode's `mood` may be a per-venue getter and the harness resolves the place. */
  mood: () => VenueMood;
  /** The painted horizon's family; undefined = the mood's. Read once, at the backdrop. */
  backdrop?: () => BackdropFamily | undefined;
  camPreset: keyof typeof FOLLOW_PRESETS;
  /** Right after the scene exists and knows its tier and mode (the harness's perf guard and agent bridge ran here). */
  onScene?(scene: Scene, at: { engine: AbstractEngine; fit: FitResult | null; tier: QualityTier }): void;
  /** Right after the play camera ('cam'): make any other cameras here; return the one SSAO attaches to (default: 'cam'). */
  onCamera?(scene: Scene, camera: TargetCamera): Camera | void;
}

export interface LookStack {
  engine: AbstractEngine;
  fit: FitResult | null;
  tier: QualityTier;
  scene: Scene;
  /** The play camera ('cam'): the director drives it. */
  camera: TargetCamera;
  mood: VenueMood;
  lights: LightRigHandle;
  ssao: SsaoHandle | null;
  backdrop: ReturnType<typeof mountBackdrop>;
  unink: () => void;
  camDirector: CameraDirector;
  letterbox: ReturnType<typeof mountLetterbox>;
}

/**
 * lane/sharp-edges (render.highBackingMpx, 0 = as before): once the tier is known, the high tier's own backing budget — kept by every
 * later re-fit of the canvas (a resize, a rotation). Returns the fit to use (the same one when nothing changed).
 */
function refitForTier(engine: AbstractEngine, canvas: HTMLCanvasElement, tier: QualityTier, fit: FitResult): FitResult {
  const budget = backingBudget(tier, MAX_BACKING_PIXELS, readEdgeKnobs().highBackingMpx, typeof navigator !== 'undefined' ? navigator.userAgent ?? '' : '');   // owner-picks-1208: a TV browser keeps 2.1 M
  if (budget === MAX_BACKING_PIXELS) return fit;
  setCanvasBudget(canvas, budget);
  return applyCanvasFit(engine, canvas);
}

/** Mount the look stack. Each caller disposes the pieces in its own teardown order (the harness's is long and ordered). */
export async function mountLookStack(o: LookStackOpts): Promise<LookStack> {
  // DEMO-SPEED-2 (coordinator 2026-10-28): a parked exercise-demo stage gives its engine and body back before a mode builds
  releaseParkedStage();
  if (!o.engine) hintRouteMode(o.modeId);   // quality pass 27: the mode, for the WebGPU route's allow list (read by createEngine only when the route is wanted; gpu.webgpuRoute 0 = unread)
  const engine = o.engine ?? await createEngine(o.canvas!);
  // M95 (Pass 2): cap DPR + backing pixels; Ship pass: the tier is decided once, from the same fill-rate signal
  let fit = o.engine || !o.canvas ? null : applyCanvasFit(engine, o.canvas);
  const tier: QualityTier = o.tier ?? (o.canvas && fit ? detectRenderTier(o.canvas, fit, engine) : 'desktop');
  if (fit && o.canvas) fit = refitForTier(engine, o.canvas, tier, fit);   // lane/sharp-edges: render.highBackingMpx (0 = as before)
  const scene = new Scene(engine);
  (scene.metadata ??= {}).felTier = tier;   // read by CharacterLibrary for per-spawn quality
  // PHONE-PERF (2026-10-14): a phone uploads a glTF model's texture at 1024² at most (phoneTextureCap.ts); desktop untouched.
  // In the shared look stack so the Studio's phone preview counts the same texture memory a mode does.
  installPhoneTextureCap(engine, tier, undefined, o.modeId);   // hoops-p08: + the mode, for the far vehicles' cap
  installPhoneActiveTrim(scene, tier);   // lane/owner-1016 (2026-10-16): empty `__root__` meshes leave the active list on a phone; no pixel changes (phoneTrim.ts)
  setRunningMode(o.modeId);
  scene.metadata.felModeId = o.modeId;      // read by kit.applyKit for the sport's default kit (owner decision 2026-09-05)
  noteEngineOnScene(scene, engine, o.modeId, tier);   // quality pass 27: which engine is live (nothing unless the WebGPU route, its badge or a proof run asked)
  o.onScene?.(scene, { engine, fit, tier });
  const camera = new TargetCamera('cam', new Vector3(0, 3, -8), scene);
  const ssaoCamera = o.onCamera?.(scene, camera) ?? camera;
  const mood = o.mood();
  const lights = mountLightRig(scene, mood, tier);
  // Desktop tier only: SSAO grounds feet and darkens the crease between close bodies.
  const ssao: SsaoHandle | null = tierRigSettings(tier, mood).ssao ? mountSsao(scene, ssaoCamera) : null;
  // M61: painted sky + horizon backdrop (2 meshes, unlit, auto-rotating)
  const backdrop = mountBackdrop(scene, o.backdrop?.() ?? MOOD_TO_FAMILY[mood] ?? 'park', mood);
  // M59 / A9.6: the ink outlines (the anime line for the party modes, a distance-true contour for the sports)
  noteInkMood(scene, mood);   // T1.7 (art.inkDaylightSoft, 0 = the same line in every mood): the mood autoInk picks its line by
  const unink = autoInk(scene, inkStyleFor(o.modeId));
  const camDirector = new CameraDirector(scene, camera, o.camPreset);
  const letterbox = mountLetterbox(scene, o.canvas, () => camDirector.cinematic01);   // A9.12: the intro's and the replays' bars
  return { engine, fit, tier, scene, camera, mood, lights, ssao, backdrop, unink, camDirector, letterbox };
}
