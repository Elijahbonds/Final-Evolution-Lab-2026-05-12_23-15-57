// LightRig (Babylon) — standard lighting per venue mood + black-material rescue.
// Fixes: black skatepark, dark football field, mid-dunk sky collapse.

import { skinTrueColour } from '../core/skinTrue';
import {
  CascadedShadowGenerator, Color3, Color4, ColorCurves, DefaultRenderingPipeline, DirectionalLight,
  HemisphericLight, ImageProcessingConfiguration, NullEngine, Scene, ShadowGenerator, Vector3,
} from '@babylonjs/core';
import type { AbstractMesh, PBRMaterial, StandardMaterial } from '@babylonjs/core';
import { MOODS, type VenueMood, type MoodCurves } from './moods';
import { tierRigSettings, legacyRig, legacyMobilePost, phoneAARig, readPhoneAA, venueProbeSize, readVenueProbeTiers, urlLook, type QualityTier } from './QualityTier';
import { isLegacyLook, readShadowCacheParam, readMobilePostParam, lookFeatureOff } from './graphicsSetting';
import { mountShadowCache, shadowCacheWanted, gpuCanCopyShadowMap, type ShadowCacheHandle } from './ShadowCache';
import { mountKickerLight, type KickerHandle } from './KickerLight';
import { courtLand, courtMood, mountOneCourt, oneLookCourt, type OneCourtHandle } from './oneLookCourt';
import { pickedPlaceLight } from './placeLight';   // owner 2026-12-26: the Night Rooftop at night brings its whole light (court.rooftopNight; 0 = null)
import { hourMood, pickedCourtHour } from './courtHours';   // owner 2026-12-25: each picked court lit by its own hour (court.ownLight, 0 = as before)
import { mountBodyFill, bodyFormDefault, type BodyFillHandle } from './bodyFill';   // depth pass phase 2
import { mountEmissiveGlow, type GlowHandle } from './EmissiveGlow';
import { ONE_MOODS, ONE_NIGHT, oneLookMood, oneNight, sceneOneLook } from './oneLook';
import { pickedPlace } from './moodResolver';
import { onePlace } from './oneLookSky';
import { mountOneSurfaces, type OneSurfacesHandle } from './oneLookSurfaces';
import { captureVenueReflection, type VenueReflectionHandle } from './VenueReflection';
import { mountFixtureLights, type FixtureLightsHandle } from './FixtureLights';
import { mountSkyDome, type SkyDomeHandle } from './SkyDome';
import { mountAtmosphere, type AtmosphereHandle } from './Atmosphere';
import { scenePhase5Allowed } from './phase5Guard';
import { p5KeyLightOn, phase5KeyMood, phase5ShadowDarkness } from './phase5KeyLight';
import { v2LightRigOn, v2PhoneAutoTierOn, v2SkyHazeOn, v2TierProfileForScene } from './visualV2Switches';
import { enforceSingleAcesGradeOwner, mountV2EnvironmentIBL, v2LightMood } from './visualV2LightRig';
import { mountV2SkyHaze, type V2SkyHazeHandle } from './visualV2SkyHaze';
import { mountPhase5SkyHaze, type Phase5SkyHazeHandle } from './phase5SkyHaze';
import { mountPhase5NightArena, type Phase5NightArenaHandle } from './phase5NightArena';
import { mountPhase5ContactGround, type Phase5ContactHandle } from '../visual/phase5ContactGround';
import { mountPhase5CourtSurfaces, type Phase5SurfaceHandle } from '../visual/phase5CourtSurfaces';
import { mountPhase5LivingArena, type Phase5LivingArenaHandle } from '../visual/phase5LivingArena';
import { mountGlossyFloor, type GlossyFloorHandle } from './GlossyFloor';
import { mountHeatHaze, type HeatHazeHandle } from './HeatHaze';
import { mountSunShafts, type SunShaftsHandle } from './SunShafts';
import { mountSceneDecals, type GroundDecalsHandle } from '../visual/GroundDecals';
import { mountEnvironmentIBL } from './EnvironmentIBL';
import { mountVenueIBL } from './venueQualityV1';   // look pass B2: venue.iblEnvV1 reaches the rig
import { edgeRig, mountRenderEdges, readEdgeKnobs } from './renderEdges';   // lane/sharp-edges: the "Render · edges" knobs
import { mountArtCourts, artCourtProbeSize, readCourtLight, type ArtCourtsHandle } from './artCourts';   // art plan phase 5 (lane/art-courts)
import { mountArtBake, type ArtBake } from './artBake';   // lane/env-bake: the worlds' baked light and area reflections (art.bake*; 0 = nothing)
import { mountEnvScaleLazy, type EnvScaleSlot } from './envScaleMount';   // lane/env-scale: horizon, grass, decals, LOD, occlusion (art.env*; 0 = nothing)
import { sceneModeId } from './lookPolicy';
import { showcaseOf } from './showcaseHook';   // lane/rich-look (art.showcaseCourt; 0 = no such scene)
import { isStoryMark } from './storyMarks';   // lane/monster-bar
import { felGoldenRigOn, goldenMood, GOLDEN_RIG } from './felGoldenRig';
import { felCharRampOn, mountFelCharRamp, type FelCharRampHandle } from './felCharRamp';   // FEL Look slice 3 (look.felCharRamp, 0 = today)
import { felBloomForMood, felBloomOn } from './felBloom';   // FEL Look slice 8 (look.felBloom, 0 = today)
import { felGradeForMood, felGradeOn } from './felGrade';   // FEL Look slice 7 (look.felGrade, 0 = today)
import { felNightRigOn, nightMood, NIGHT_RIG } from './felNightRig';   // FEL Look slice 5 (look.felNightRig, 0 = today)
import { felCyanRimOn, mountFelCyanRim, type FelCyanRimHandle } from './felCyanRim';   // FEL Look slice 4 (look.felCyanRim, 0 = today)
import { motionPolicy } from '../../a11y/reducedMotion';
import { FLASH_GAIN, stepFlashLevel } from '../core/ImpactFrame';
import { phoneSkipsCaster, phoneSkipsCasterMaterial, PHONE_SOCK_CAST, phoneFitDrops, PHONE_SHADOW_FIT, PHONE_SHADOW_DEPTH } from './phoneCasters';   // phone-perf (2026-10-14); depth pass phase 1
import { feel } from '@/lib/feel-panel/feel';   // hoops-p08: perf.phoneSockCast
import { setGradeExposure } from './gradeUniform';   // perf-lag: the flash beat's exposure without a scene-wide define pass

export interface LightRigHandle {
  hemi: HemisphericLight; sun: DirectionalLight;
  shadows: ShadowGenerator;
  /** The mounted post pipeline (ACES, bloom, FXAA, sharpen, vignette). */
  pipeline: DefaultRenderingPipeline;
  tier: QualityTier;
  /** The mood this rig lit — after the place resolver (A9.4), so a mode can read the light it actually got. */
  mood: VenueMood;
  /** A9.6: the players-only rim light (KickerLight.ts); null under ?look=legacy. */
  kicker: KickerHandle | null;
  /** Depth pass phase 2: the bodies' own share of the hemisphere (bodyFill.ts); null unless look.bodyFormLight is on. */
  bodyFill: BodyFillHandle | null;
  /** A9.5: the include-list glow on light fixtures (EmissiveGlow.ts); null on mobile and under ?look=legacy. */
  glow: GlowHandle | null;
  /** M44: brief exposure pulse for a highlight beat (dunk flush, TD, KO,
   *  goal) — reads as a camera-flash without a hard cut. Self-reverts. */
  flashBeat(): void;
  /**
   * w3-atmos: the flash beat's level, 0 (none) .. 1 (just fired), decaying on the rig's own clock. The harness composes it
   * into the frame it paints (ImpactFrame.stepFrameGrade) after calling `composeFlashInHarness()`; until then the rig paints
   * the flash itself (a scene with a rig and no harness).
   */
  readonly flash01: number;
  /** The harness takes over painting the flash: the rig keeps the level and stops writing the exposure. */
  composeFlashInHarness(): void;
  /**
   * ONE OWNER FOR THE GRADE (A9.3). The resting exposure and vignette every pulse returns to — the impact frame and the
   * speed vignette (ModeHarness composes over this object, by reference) and the flash beat. Starts at the mood's.
   */
  rest: { exposure: number; vignette: number };
  /** Take the pipeline's current exposure/vignette as the new rest — the harness calls it once load() is done, so a
   *  deliberate load-time grade (WeatherFx's time of day) is kept instead of being undone by the first impact. */
  adoptRest(): void;
  /** A9.7: after load(), capture the venue once for the glossy materials (high tier; false elsewhere). `at` = the play
   *  area. The capture waits for the scene to be ready, so a scanned venue map still streaming in is in the picture. */
  captureVenue(at?: Vector3 | null): boolean;
  /** finish-p9 (Nexus Studio play-and-edit, docs/NEXUS-STUDIO.md §16): re-mount ONLY the fixtures' clustered lights (the
   *  captureVenue line, desktop/high), after the Studio swapped a running round's fixtures. No mode calls it; optional so a
   *  stand-in rig need not carry it. */
  recaptureFixtures?(at?: Vector3 | null): void;
  /** The venue capture, once taken (high tier). */
  readonly venueProbe: VenueReflectionHandle | null;
  /** A9.10: the cached static shadows (ShadowCache.ts) — the phones' single map; null elsewhere. Armed by
   *  captureVenue (the harness calls it once load() is done). Its setRefreshEvery is the perf governor's shadow lever. */
  shadowCache: ShadowCacheHandle | null;
  /** A9.5 second half (vis-foundation-2): the fixtures' clustered lights, mounted by captureVenue on desktop/high. */
  readonly fixtureLights: FixtureLightsHandle | null;
  /** A9.11 (vis-foundation-2): the live sky on the domes (desktop/high) and the procedural worlds' haze (every tier). */
  readonly sky: SkyDomeHandle | null;
  readonly atmosphere: AtmosphereHandle | null;
  /** A9.7 second half (vis-foundation-2): the named glossy floor's planar mirror (desktop/high). */
  readonly glossyFloor: GlossyFloorHandle | null;
  /** w3-atmos: the heat-haze pass (HeatHaze.ts) - only when a source (a fire pit, a lava lake) registered itself during load() on a desktop/high tier. */
  readonly heat: HeatHazeHandle | null;
  /** w3-atmos: the goldenHour sun shafts (SunShafts.ts) - tv tier, and only for a mode whose measured share of sun-in-frame earned them (none yet; `?lookon=sunshafts` shows them). */
  readonly sunShafts: SunShaftsHandle | null;
  /** A9.14 (vis-foundation-2): the shared ground-decal pool, also on scene.metadata.felDecals for the modes to stamp. */
  readonly decals: GroundDecalsHandle | null;
  dispose(): void;
}

/** The mood's split-tone grade as Babylon ColorCurves (moods.ts MoodDef.curves). */
export function moodColorCurves(c: MoodCurves): ColorCurves {
  const cc = new ColorCurves();
  cc.globalSaturation = c.globalSat;
  cc.highlightsHue = c.highlightsHue; cc.highlightsDensity = c.highlightsDensity; cc.highlightsSaturation = c.highlightsSat;
  cc.shadowsHue = c.shadowsHue; cc.shadowsDensity = c.shadowsDensity; cc.shadowsSaturation = c.shadowsSat;
  return cc;
}

/**
 * Depth bias for the cascaded (outdoor) shadow map.
 *
 * `bias` moves the comparison along the light ray and `normalBias` moves the sample along the surface normal; the
 * second is the one that fixes a grazing sun, because the error it corrects grows with the angle between the surface
 * and the light. Kept modest: push either too far and the shadow detaches from the feet that cast it (peter-panning),
 * which looks worse than the acne did.
 */
export const CSM_BIAS = 0.002, CSM_NORMAL_BIAS = 0.022;

/**
 * DEPTH PASS PHASE 4b (lane depth-light, 2026-11-25; docs/DEPTH-PASS-AUDIT.md finding 10): `look.desktopPcss`, 0 = today (PCF medium:
 * a shadow as soft at the shoe as a metre away). Above 0: Babylon's contact-hardening (PCSS) on the cascades, the value its light-size
 * ratio (how fast the shadow softens away from the caster). Desktop and high only — the mobile tier draws no cascades.
 */
export const DESKTOP_PCSS = 0;

/** Names that read as ground/floor — auto-receivers, never auto-casters (M44). */
const RECEIVER_HINTS = /floor|ground|piste|water|court|pitch|green|plate|mound|shore|park_floor|tatami|snow|sky|horizon|swell/i;

/** The GPU's multisampling limit for the edge plan. A NullEngine (tests, the headless rig) has no GPU to ask: it reads as unlimited. */
function gpuMsaa(scene: Scene): number {
  const e = scene.getEngine();
  if (e instanceof NullEngine) return Infinity;
  return e.getCaps().maxMSAASamples ?? 1;
}

export function mountLightRig(scene: Scene, mood: VenueMood, tier: QualityTier = 'desktop'): LightRigHandle {
  const one = sceneOneLook(scene);   // lane/one-look (look.oneLook, 0 = as before): the moods the FEL Look had no numbers for
  const court = oneLookCourt(sceneModeId(scene));   // lane/one-look-b: the sunset courts keep their sky, grade and bloom
  const place = pickedPlaceLight(sceneModeId(scene));   // a place that brings its whole light: the golden hour's and the night's own passes stand down for it
  const golden = !place && felGoldenRigOn(sceneModeId(scene)) && (!one || mood === 'goldenHour');   // FEL Look slice 1 (look.felGoldenRig, 0 = today)
  const night = !place && mood === 'nightGame' && !isLegacyLook() && felNightRigOn(sceneModeId(scene));
  const hour = place ?? (court && !night && !golden ? pickedCourtHour() : null);   // the picked court's own hour: numbers on this rig's own lights, nothing added (null on Venice and with court.ownLight 0)
  const p5Key = !place && !night && !golden && !court && !one && p5KeyLightOn(sceneModeId(scene));
  const v2Key = !isLegacyLook() && v2LightRigOn(sceneModeId(scene));
  const v2Profile = v2PhoneAutoTierOn(sceneModeId(scene)) ? v2TierProfileForScene(scene) : undefined;
  const M = v2Key ? v2LightMood(mood, MOODS[mood]) : place ? hourMood(MOODS[mood], place) : night ? (one ? oneNight(nightMood(MOODS[mood])) : nightMood(MOODS[mood])) : golden ? goldenMood(MOODS[mood]) : court ? courtMood(MOODS[mood], undefined, hour ?? undefined) : one ? oneLookMood(mood, MOODS[mood]) : p5Key ? phase5KeyMood(mood, MOODS[mood]) : MOODS[mood];
  // Ship pass (2026-09-02): desktop 60 fps / mobile 30 fps. The tier decides
  // shadow map size, cascades on outdoor moods, sharpen and bloom weight.
  const legacy = isLegacyLook();   // ?look=legacy: the shared look as it shipped before 2026-10-06 (before/after shots)
  const T0 = legacy ? legacyRig(tierRigSettings(tier, mood), tier) : tierRigSettings(tier, mood);
  const T1 = tier === 'mobile' && readMobilePostParam() === '0' ? legacyMobilePost(T0) : T0;   // the phase-2 A/B
  // look pass B1: the phones' edge smoothing (look.phoneAA / ?aa=; 0 = as before). Set once here, at mount, like the rest.
  const T = tier === 'mobile' && !legacy ? phoneAARig(T1, readPhoneAA()) : T1;

  // A9.3: the rig owns the scene's grade. A spec venue built after this (NexusWebScene.applyVenueGrade) stands down
  // instead of overwriting the mood — the pipeline reads the SAME scene.imageProcessingConfiguration it would write.
  if (!legacy) (scene.metadata ??= {}).felGradeOwner = 'rig';

  scene.clearColor = Color4.FromHexString(M.clearColor + 'ff');
  scene.fogMode = Scene.FOGMODE_NONE;          // fog was blacking out high cameras

  const hemi = new HemisphericLight('fel_hemi', Vector3.Up(), scene);
  hemi.intensity = M.hemiIntensity;
  hemi.diffuse = Color3.FromHexString(M.sky);
  hemi.groundColor = Color3.FromHexString(M.ground);

  // Image-based lighting, built from this same mood palette. Without it every
  // PBRMaterial reflects nothing and metals read as flat plastic — see
  // EnvironmentIBL.ts. Mounted before the lights so materials compiled during
  // venue load already see an environment.
  // look pass B2 (2026-11-24): venue.iblEnvV1 / ?vq=ibl was defined (2026-11-03) but never mounted, so the knob did nothing. It
  // now reaches the rig; off (the default) runs exactly the procedural cube as before. On, a mood with a prefiltered .env lights
  // from it once it loads — the files (public/env/*.env) are not in the repo yet, so on today it keeps the procedural cube.
  const disposeEnv = v2Key
    ? mountV2EnvironmentIBL(scene, mood, v2Profile)
    : mountVenueIBL(scene, mood, () => mountEnvironmentIBL(scene, mood));

  const sun = new DirectionalLight('fel_sun', new Vector3(...M.sunDir).normalize(), scene);
  sun.intensity = M.sunIntensity;
  sun.diffuse = Color3.FromHexString(M.sun);
  sun.position = new Vector3(-M.sunDir[0], -M.sunDir[1], -M.sunDir[2]).scale(30);

  // depth pass phase 1 (phoneCasters.ts): the phone map fitted to the play area, and its depth range. Read once, at mount; 0 = today.
  const phone = tier === 'mobile' && !legacy;
  const fitM = phone ? Math.max(0, urlLook('look.phoneShadowFit') ?? feel('look.phoneShadowFit', PHONE_SHADOW_FIT)) : 0;
  const phoneDepth = phone && (urlLook('look.phoneShadowDepth') ?? feel('look.phoneShadowDepth', PHONE_SHADOW_DEPTH)) >= 0.5;
  let playAt: Vector3 | null = null;   // the play area, once captureVenue names it (the fit's centre)
  const fitDrops = (mesh: AbstractMesh): boolean => {
    if (!playAt) return false;
    const b = mesh.getBoundingInfo().boundingSphere;
    return phoneFitDrops(tier, fitM, b.centerWorld.x - playAt.x, b.centerWorld.z - playAt.z, b.radiusWorld);
  };

  let shadows: ShadowGenerator;
  if (T.cascaded) {
    // Desktop, outdoor: three cascades keep the near shadow crisp on a
    // 60-90 m field without a 4k map. Stabilized so the edge does not swim
    // as the follow camera moves; PCF for the soft edge the blur gave us.
    const csm = new CascadedShadowGenerator(T.shadowMapSize, sun);
    csm.numCascades = 4;   // four bands over the same 90 m: the near cascade tightens around the players (2026-09-19)
    csm.lambda = 0.85;
    csm.shadowMaxZ = 90;
    csm.stabilizeCascades = true;
    csm.cascadeBlendPercentage = 0.1;
    csm.usePercentageCloserFiltering = true;
    csm.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    csm.darkness = M.shadowDarkness ?? 0.35;   // overcast joined the cascades 2026-10-06 (A9.4) with its own weak shadow
    // SHADOW ACNE AT A GRAZING SUN (dunk visuals pass, 2026-09-16). Caught under the dunker's feet on the Venice court:
    // not a body shadow but four hard black WEDGES radiating out of her shoes, the shape a shadow map makes when a
    // surface shadows itself. Every outdoor mood here puts the sun low (it is a sunset look), and a low sun is the worst
    // case for it — the depth slope across one texel is enormous, so a bias that is fine at noon is nothing at dusk.
    // Babylon ships bias 0.00005 and normalBias 0, i.e. essentially none of either.
    csm.bias = CSM_BIAS; csm.normalBias = CSM_NORMAL_BIAS;
    // depth pass phase 4b (look.desktopPcss, 0 = today's PCF medium): contact-hardening — sharp where the shadow meets what casts it
    // (a shoe on the court), softer a metre away. Desktop and high only (the cascades); the phones' single map never reads it.
    const pcss = legacy ? 0 : urlLook('look.desktopPcss') ?? feel('look.desktopPcss', DESKTOP_PCSS);
    if (pcss > 0) { csm.useContactHardeningShadow = true; csm.contactHardeningLightSizeUVRatio = pcss; }
    shadows = csm;
  } else {
    shadows = new ShadowGenerator(T.shadowMapSize, sun);
    shadows.useBlurExponentialShadowMap = true;   // M44: soft, cheap shadows
    shadows.blurKernel = tier === 'mobile' ? 12 : 24;   //TUNE(elijah)
    const p5Dark = p5Key ? phase5ShadowDarkness(mood) : null;
    shadows.darkness = night ? NIGHT_RIG.shadowDarkness : (p5Dark ?? 0.35);                        //TUNE(elijah) shadows read, never pitch black
    // depth pass phase 1 (look.phoneShadowDepth, 0 = today): the phone map's depth range from its casters, not the camera's 10 km
    if (phoneDepth) sun.autoCalcShadowZBounds = true;
  }

  // M44: auto-classify casters/receivers by mesh name so shadows appear in
  // every mode WITHOUT any mode file calling addShadowCasters (which nothing
  // ever did — so shadows were silently absent everywhere).
  // Pass 7 follow-up (2026-09-06): the engine's real draw counter showed ~8 draws per active mesh — every caster is drawn
  // again into each cascade. Scenery that can never throw a useful shadow stays out of the map: the scanned venue maps and
  // seas (bounding radius > 25 m), the sky and backdrop domes, the boardwalk flats, the gulls, the contact-shadow discs.
  // A9.10 (2026-10-06): HUD-in-the-world and light sprites joined the list. The shadow cache's per-frame breakdown on
  // the dunk named them: 24 phone-flash discs, the 5 shot-meter planes, the player ring and its glyph tag, the 4 gulls —
  // 35 draws into the shadow map every frame, for a camera flash throwing a shadow (it is light), a gauge shadowing the
  // court and a ring shadowing the floor it lies on.
  // vis-foundation-2: + ProxyMesh, the clustered-light container's own tile-pass plane (FixtureLights), and the ground
  // decals (GroundDecals: marks lying on the floor) — not scenery
  // vis-hoops-dunk: + the hoops set's light and cards, which are light or flat (the rim's net glow / flame / halo, the rack's apron and pools
  // of light, the LED strips, the boards' faces, the judges' cards) and the shock-ring discs — none of them is a thing that throws a shadow
  const NEVER_CAST = /^(vb_|bk_|nexus_sky|sky|fel_ground|fel_decal_|venue_props_|phone_flash_|shot_meter|player_ring|player_tag|gull_\d|ProxyMesh$|hoops_|tp_aprons|tp_rack\d_(?:led|pool)|tp_board_led|dd_tower_led|jt_card_|fr_shock_|aero_fx_|sky_sun_shaft)|_contact$|_gull_|nexus_venue_map/i;
  // FOLIAGE DOES NOT CAST (2026-09-12). Measured on 1v1 with SceneInstrumentation: 377 shadow
  // casters against 150 active meshes, and 377 x 3 cascades accounts for essentially all 1136 draw
  // calls — the draw budget IS the shadow pass. Grouping the casters by name showed the bulk is
  // decorative planting, not characters: palms 45, leaves 24, grass 12, bushes 17, against roughly
  // 30 for every rig part on the court combined.
  // Leaves and grass throw a shadow that is noise at the camera distances these modes use, while
  // costing one draw per cascade each. Trunks, crowns, lamp posts and fences KEEP casting, because
  // those are the silhouettes a player actually reads on the ground.
  const FOLIAGE_NO_CAST = /^(leafs|grass|plant_bush|plant_grass|flower)/i;
  // INSTANCES AND SHADOWS — A FIX THAT WAS WRONG, RECORDED SO IT IS NOT RETRIED (2026-09-12).
  // VenueProps places scenery with createInstance, and Babylon draws all enabled instances of one
  // source in a SINGLE instanced draw — so registering the SOURCE once instead of each instance
  // looks like a free 50% cut, and measured like one: casters 321 -> 158, draws 1016 -> 504.
  // It was not free. Those sources are hidden TEMPLATES and are disabled; measured directly, 59 of
  // the 158 casters were disabled and they were exactly the 59 instanced sources, covering 187
  // instances. A disabled source renders nothing into the shadow map, so the "optimisation" was
  // scenery shadows quietly vanishing. Reverted: instances are registered individually again.
  // The real fix is thin instances (one draw including shadows) in VenueProps, not a change here.
  const classify = (mesh: AbstractMesh): void => {
    if (!mesh.name || mesh.name.startsWith('__')) return;
    if (RECEIVER_HINTS.test(mesh.name)) { mesh.receiveShadows = true; return; }
    if (NEVER_CAST.test(mesh.name) || isStoryMark(mesh.name, sceneModeId(scene))) return;
    if (phoneSkipsCaster(mesh.name, tier)) return;   // phone-perf: a phone's map skips parts hidden in a bigger part's shadow, and HUD pieces (phoneCasters.ts)
    // hoops-p08: and the sock (phoneCasters.ts), by its material — a cloned part is added before its material is set, so it is asked
    // again on the next frame and taken back out
    const sockOut = (): boolean => phoneSkipsCasterMaterial(mesh.material?.name, tier, feel('perf.phoneSockCast', PHONE_SOCK_CAST));
    if (sockOut()) return;
    if (tier === 'mobile' && !mesh.material) scene.onBeforeRenderObservable.addOnce(() => { if (!mesh.isDisposed() && sockOut()) shadows.removeShadowCaster(mesh, true); });
    if (FOLIAGE_NO_CAST.test(mesh.name)) { mesh.receiveShadows = true; return; }   // still RECEIVES
    const cast = (): void => {
      try {
        const r = mesh.getBoundingInfo().boundingSphere.radiusWorld;
        if (r > 25) return;                       // a scan, a sea, a dome: receives at most, never casts
        if (fitDrops(mesh)) return;               // depth pass phase 1: far from the play area, on a phone with the fit on
        shadows.addShadowCaster(mesh, true);
      } catch { /* non-renderable */ }
    };
    // a mesh added after the play area is known is placed after it is added: judge its distance on the next frame
    if (fitM > 0 && playAt) { scene.onBeforeRenderObservable.addOnce(() => { if (!mesh.isDisposed()) cast(); }); return; }
    cast();
  };
  for (const m of scene.meshes as AbstractMesh[]) classify(m);
  const autoObserver = scene.onNewMeshAddedObservable.add((m) => classify(m as AbstractMesh));

  // A9.10: the static scenery's shadow is drawn once, not every frame (ShadowCache.ts). Mounted now, armed after load.
  const shadowCache = shadowCacheWanted({
    tierWants: T.shadowCache, cascaded: T.cascaded, legacy, param: readShadowCacheParam(),
    gpuCanCopy: gpuCanCopyShadowMap(scene.getEngine()),
  }) ? mountShadowCache(scene, shadows, sun) : null;

  const pipeline = new DefaultRenderingPipeline('fel_pipeline', true, scene, scene.cameras);
  pipeline.imageProcessing.toneMappingEnabled = true;
  pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipeline.imageProcessing.exposure = M.exposure;
  pipeline.imageProcessing.contrast = M.contrast;                 // M44 grade
  // M44: bloom on bright surfaces (backboard/floodlights/lanterns)
  pipeline.bloomEnabled = true;
  const felBloom = !place && felBloomOn(sceneModeId(scene)) ? felBloomForMood(mood, one) : null;
  pipeline.bloomThreshold = felBloom?.threshold ?? M.bloomThreshold;
  pipeline.bloomWeight = felBloom?.weight ?? M.bloomWeight;
  pipeline.bloomScale = M.bloomScale * T.bloomScaleMul;
  pipeline.bloomKernel = T.bloomKernel;
  // A9.2 (2026-10-06): real anti-aliasing. MSAA on the pipeline's first target where the tier can pay for it; FXAA stays
  // as the phones' only AA (M44). Set once here, at mount — never toggled at runtime (a rebuild compiles shaders).
  // lane/sharp-edges (render.edgesAA, 0 = as before): the tier's edge plan — desktop MSAA on every path (FXAA where the GPU has none),
  // the phones' light sharpen. `?look=legacy` keeps the old rig.
  const edgeKnobs = readEdgeKnobs();
  const E = legacy ? { ...T, sharpenEdge: null } : edgeRig(tier, T, { aa: edgeKnobs.aa, phoneSharpen: edgeKnobs.phoneSharpen, maxMSAA: gpuMsaa(scene) });
  pipeline.samples = E.msaaSamples;
  // the backing density the canvas fit chose (the harness fits the canvas before it mounts the rig)
  const backingDpr = 1 / Math.max(1e-3, scene.getEngine().getHardwareScalingLevel());
  pipeline.fxaaEnabled = E.fxaa && backingDpr < E.fxaaMaxDpr;
  // look pass B1: what edge smoothing this mount got, so a probe (or the owner's console) can prove the A/B was applied
  console.info(`[FEL-TIER] edges: msaa ${pipeline.samples}, fxaa ${pipeline.fxaaEnabled ? 'on' : 'off'}${E.sharpenEdge !== null ? `, sharpen ${E.sharpenEdge}` : ''} (backing dpr ${backingDpr.toFixed(2)}, ${tier})`);
  pipeline.sharpenEnabled = E.sharpen;               // mobile skips the full-screen pass (unless render.edgesAA gives it the light sharpen)
  pipeline.sharpen.edgeAmount = E.sharpenEdge ?? 0.25;            //TUNE(elijah) 0.25; render.phoneSharpen on a phone only
  // lane/sharp-edges: the hair's coverage and the ground's anisotropy on every material the load makes (render.hairCoverage, render.groundAniso)
  const edges = legacy ? null : mountRenderEdges(scene, pipeline, tier, edgeKnobs);
  // M44: mood-tinted vignette so the grade reads on the whole frame
  pipeline.imageProcessing.vignetteEnabled = true;
  pipeline.imageProcessing.vignetteColor.set(...M.vignetteColor);
  pipeline.imageProcessing.vignetteWeight = M.vignetteWeight;
  // A9.3: the mood's colour grade, mounted with the pipeline (one define on a pass that already runs; never toggled).
  if (!legacy) {
    pipeline.imageProcessing.colorCurvesEnabled = true;
    pipeline.imageProcessing.colorCurves = moodColorCurves((!place && felGradeOn(sceneModeId(scene)) ? felGradeForMood(mood, one) : null) ?? M.curves);
    if (v2Key) {
      enforceSingleAcesGradeOwner(scene, pipeline, mood);
      if (v2Profile?.bloomMode === 'glow-cards') pipeline.bloomEnabled = false;
    }
  }
  const rest = { exposure: M.exposure, vignette: M.vignetteWeight };
  // A9.6: a rim light on the players only — every tier (one shadowless light on a handful of bodies costs no draws)
  // depth pass phase 2 (look.bodyFormLight, 0 = today): the bodies take `share` of the hemisphere's fill, and the kicker follows their backs
  const bodyForm = legacy ? 0 : urlLook('look.bodyFormLight') ?? feel('look.bodyFormLight', bodyFormDefault(sceneModeId(scene)));
  const kicker = legacy ? null : mountKickerLight(scene, mood, { followBacks: bodyForm > 0, ...(night ? { override: one ? ONE_NIGHT.kicker : NIGHT_RIG.kicker } : golden ? { override: GOLDEN_RIG.kicker } : hour ? { override: hour.kicker } : one && ONE_MOODS[mood] ? { override: ONE_MOODS[mood]!.kicker } : {}) });
  const bodyFill = legacy ? null : mountBodyFill(scene, hemi, bodyForm);
  const charRamp: FelCharRampHandle | null = !legacy && felCharRampOn(sceneModeId(scene)) ? mountFelCharRamp(scene, sun) : null;
  const cyanRim: FelCyanRimHandle | null = !legacy && felCyanRimOn(sceneModeId(scene)) ? mountFelCyanRim(scene, sun, mood) : null;
  // A9.5: lamp heads, floods, LED strips and neon glow on the tiers that can pay for it; mounted now, before load()
  // builds the venue, so every fixture's glow shader compiles during the load and never mid-play
  const glow = T.glow ? mountEmissiveGlow(scene, tier, mood) : null;
  let venueProbe: VenueReflectionHandle | null = null;
  let artCourts: ArtCourtsHandle | null = null;   // art plan phase 5
  let artBake: ArtBake | null = null;   // lane/env-bake
  let envScale: EnvScaleSlot | null = null;   // lane/env-scale
  let p5Contact: Phase5ContactHandle | null = null;
  let p5Sky: Phase5SkyHazeHandle | null = null;
  let v2Sky: V2SkyHazeHandle | null = null;
  let p5Surfaces: Phase5SurfaceHandle | null = null;
  let p5Night: Phase5NightArenaHandle | null = null;
  let p5Living: Phase5LivingArenaHandle | null = null;
  let fixtureLights: FixtureLightsHandle | null = null;
  let sky: SkyDomeHandle | null = null;
  let atmosphere: AtmosphereHandle | null = null;
  let oneSurfaces: OneSurfacesHandle | null = null;
  let oneCourt: OneCourtHandle | null = null;   // at sunset the court's murals and shop signs keep their own glow (dimBoards)
  const land = () => onePlace(sceneModeId(scene), pickedPlace(sceneModeId(scene))).horizon;
  let glossyFloor: GlossyFloorHandle | null = null;
  let heat: HeatHazeHandle | null = null;
  let sunShafts: SunShaftsHandle | null = null;
  let decals: GroundDecalsHandle | null = null;

  liftBlackMaterials(scene);

  let flashObs: ReturnType<Scene['onBeforeRenderObservable']['add']> | null = null;
  let flashLevel = 0;
  let harnessPaints = false;
  // perf-lag: the flash's per-frame exposure as a uniform write (gradeUniform.ts), not the setter that re-prepared every material
  const paintFlash = (): void => { setGradeExposure(pipeline.imageProcessing, rest.exposure * (1 + (FLASH_GAIN - 1) * flashLevel)); };
  return {
    hemi, sun, shadows, pipeline, tier, mood, kicker, bodyFill, glow, rest, shadowCache,
    adoptRest() {
      if (legacy) return;   // the pre-pass harness kept the mood's grade as its rest, whatever load() wrote
      rest.exposure = pipeline.imageProcessing.exposure;
      rest.vignette = pipeline.imageProcessing.vignetteWeight;
    },
    captureVenue(at) {
      // depth pass phase 1: the phone map keeps only the casters near the play area (look.phoneShadowFit; 0 = every caster)
      if (fitM > 0 && at) {
        playAt = at.clone();
        const list = shadows.getShadowMap()?.renderList ?? [];
        const far = list.filter((m) => { try { return fitDrops(m); } catch { return false; } });
        for (const m of far) shadows.removeShadowCaster(m, false);
        console.info(`[FEL-FIT] phone shadow map fitted to ${fitM} m of the play area: ${list.length} casters, ${far.length} far ones left out (they still receive)`);
      }
      shadowCache?.arm();   // load() is done: the venue's casters are in — watch, then bake the still ones once
      // A9.5 second half: the fixtures light the place (desktop/high; mounted once here, at the load→ready boundary, so the
      // materials' one recompile for the new light happens behind the splash)
      if (!legacy && tier !== 'mobile' && !lookFeatureOff('fixtures')) { fixtureLights?.dispose(); fixtureLights = mountFixtureLights(scene, tier, mood, at ?? null); }
      // A9.11: the sky on the domes the venue left (desktop/high), and air over a world nobody else fogs (every tier)
      if (!legacy) {
        sky?.dispose(); sky = mountSkyDome(scene, mood, tier, lookFeatureOff('sky'), hour, !!place);
        oneSurfaces?.dispose(); oneSurfaces = one ? place ? mountOneSurfaces(scene, 0, false, undefined, false) : mountOneSurfaces(scene, 0, !/night|dusk|indoor/i.test(mood), court ? courtLand(land()) : land(), !court && !/night|dusk|indoor/i.test(mood)) : null; if (one) (scene.metadata ??= {}).felOneLook = { surfaces: oneSurfaces, sky: sky?.keys ?? [] };   // lane/one-look: before the phone's still set merges (a task later)
        oneCourt?.dispose(); atmosphere?.dispose(); atmosphere = place ? null : mountAtmosphere(scene, mood, lookFeatureOff('air'));
        oneCourt = court ? mountOneCourt(scene) : null;
        // A9.7 second half: the gym's / the stage's floor reflects the players (before the probe: a mirrored floor keeps it)
        glossyFloor?.dispose(); glossyFloor = mountGlossyFloor(scene, tier, at ?? null, lookFeatureOff('mirror'));
        decals?.dispose(); decals = mountSceneDecals(scene, tier);   // A9.14: scuffs and footprints for the modes to stamp
        // w3-atmos: the air over a fire pit / a lava lake (a source registered itself in load(); after it, so the pipeline's own rebuilds are over)
        heat?.dispose(); heat = mountHeatHaze(scene, tier);
        sunShafts?.dispose(); sunShafts = mountSunShafts(scene, tier, mood);   // w3-atmos: mounted once, never toggled; null unless this mode earned it
      }
      // depth pass phase 3 (look.venueProbeTiers, 0 = high only as before): the capture's size on this tier, 0 = none
      const probeBase = legacy ? 0 : venueProbeSize(tier, T.venueProbe, readVenueProbeTiers());
      // art plan phase 5 (art.courtLight, 0 = as before): the hoops courts ask for the capture on desktop (and phones at 2); the larger ask wins
      const probeArt = legacy ? 0 : artCourtProbeSize(sceneModeId(scene), tier, readCourtLight());
      const probeSize = Math.max(probeBase, probeArt);
      // art plan phase 5: the courts' light, varnish and glass (artCourts.ts; each knob 0 = as before; never under ?look=legacy)
      if (!legacy) { artCourts?.dispose(); artCourts = mountArtCourts(scene, tier, mood, { probe: () => venueProbe, probeIsOurs: !probeBase && probeArt > 0 }); }
      // lane/env-bake (art.bakeAo, art.bakeReflect; 0 = as before): the Venice hub's, World 1's and the Sanctuary's baked light and reflections
      if (!legacy) { artBake?.dispose(); artBake = mountArtBake(scene, tier); }
      // lane/env-scale (art.envHorizon, art.envFoliage, art.envDecals, art.envLod, art.envOcclusion; 0 = nothing loaded): the three worlds' scale
      if (!legacy) { envScale?.dispose(); envScale = mountEnvScaleLazy(scene, tier); }
      // Q-6: always dispose prior Phase 5 handles before guard check so a failed capture never leaks
      p5Contact?.dispose(); p5Contact = null;
      p5Sky?.dispose(); p5Sky = null;
      p5Surfaces?.dispose(); p5Surfaces = null;
      p5Night?.dispose(); p5Night = null;
      p5Living?.dispose(); p5Living = null;
      v2Sky?.dispose(); v2Sky = null;
      if (!legacy && scenePhase5Allowed(scene)) {
        const meta = (scene.metadata ?? {}) as { felLocation?: string; location?: string };
        const venueLoc = meta.felLocation ?? meta.location ?? null;
        p5Contact = mountPhase5ContactGround(scene, tier, at ?? null);
        p5Sky = mountPhase5SkyHaze(scene, mood);
        p5Surfaces = mountPhase5CourtSurfaces(scene, tier);
        p5Night = mountPhase5NightArena(scene, mood, tier);
        p5Living = mountPhase5LivingArena(scene, tier, { location: venueLoc });
      }
      if (!legacy && v2SkyHazeOn(sceneModeId(scene))) {
        v2Sky = mountV2SkyHaze(scene, mood, { profile: v2Profile });
      }
      showcaseOf(scene)?.light({ tier, sun, hemi, pipeline, rest });   // lane/rich-look: last, so the showcase court's own evening stands
      if (!probeSize) return false;
      const where = at?.clone() ?? null;
      scene.executeWhenReady(() => {
        if (scene.isDisposed) return;
        venueProbe?.dispose();   // a retried load captures again
        venueProbe = captureVenueReflection(scene, where, probeSize);
      });
      return true;
    },
    recaptureFixtures(at) {
      // finish-p9: the same line captureVenue runs, alone — a live fixture swap must not re-arm the shadow cache, re-mount the
      // sky or the decal pool the mode stamps, or take a new reflection probe mid-round
      if (!legacy && tier !== 'mobile' && !lookFeatureOff('fixtures')) { fixtureLights?.dispose(); fixtureLights = mountFixtureLights(scene, tier, mood, at ?? playAt ?? null); }
    },
    get venueProbe() { return venueProbe; },
    get fixtureLights() { return fixtureLights; },
    get sky() { return sky; },
    get atmosphere() { return atmosphere; },
    get glossyFloor() { return glossyFloor; },
    get heat() { return heat; },
    get sunShafts() { return sunShafts; },
    get decals() { return decals; },
    flashBeat() {
      // HOTFIX (2026-09-24): reduced motion — no exposure flash (a made three, a momentum tier, the storm's lightning:
      // the thunder still rolls, the sky just does not strobe)
      if (!motionPolicy().flash) return;
      // w3-atmos: the rig keeps the LEVEL; the exposure is rest * (1 + 0.35 * level), painted by whoever owns the frame.
      // (It used to write `exposure = rest * 1.35` here and ease it back from an observer - and the harness repainted the
      // rest exposure over that every frame while a mode reported a speed vignette, so the flash never reached the screen.)
      flashLevel = 1;                                            //TUNE(elijah) 1.35x, 0.85 a frame: as before
      if (!harnessPaints) paintFlash();
      if (flashObs) return;
      flashObs = scene.onBeforeRenderObservable.add(() => {
        flashLevel = stepFlashLevel(flashLevel, scene.getEngine().getDeltaTime(), rest.exposure);
        if (!harnessPaints) paintFlash();
        if (flashLevel <= 0 && flashObs) { scene.onBeforeRenderObservable.remove(flashObs); flashObs = null; }
      });
    },
    get flash01() { return flashLevel; },
    composeFlashInHarness() { harnessPaints = true; },
    dispose() {
      if (autoObserver) scene.onNewMeshAddedObservable.remove(autoObserver);
      if (flashObs) scene.onBeforeRenderObservable.remove(flashObs);
      if ((scene.metadata as { felGradeOwner?: string } | null)?.felGradeOwner === 'rig') delete scene.metadata.felGradeOwner;
      shadowCache?.dispose();
      kicker?.dispose();
      bodyFill?.dispose();
      charRamp?.dispose();
      cyanRim?.dispose();
      glow?.dispose();
      venueProbe?.dispose();
      artCourts?.dispose();
      edges?.dispose();
      artBake?.dispose(); artBake = null;
      envScale?.dispose(); envScale = null;   // lane/env-scale
      p5Contact?.dispose(); p5Contact = null;
      p5Sky?.dispose(); p5Sky = null;
      p5Surfaces?.dispose(); p5Surfaces = null;
      p5Night?.dispose(); p5Night = null;
      p5Living?.dispose(); p5Living = null;
      v2Sky?.dispose(); v2Sky = null;
      fixtureLights?.dispose();
      oneCourt?.dispose(); sky?.dispose(); atmosphere?.dispose(); glossyFloor?.dispose(); decals?.dispose(); heat?.dispose(); sunShafts?.dispose(); oneSurfaces?.dispose();
      hemi.dispose(); sun.dispose(); shadows.dispose(); pipeline.dispose();
      disposeEnv();
    },
  };
}

/** Floor materials that would render black. Run once after each model load. */
export function liftBlackMaterials(scene: Scene): number {
  return liftBlackMaterialsOf(scene, scene.meshes as AbstractMesh[]);
}

/** The same lift, for the meshes named and no others (quality pass 30, #55: dressing that a pilot mode builds after READY
 *  missed the harness's one pass over the scene, so it is given the same pass as it lands; lateDressing.ts). */
export function liftBlackMaterialsOf(scene: Scene, meshes: readonly AbstractMesh[]): number {
  let fixed = 0;
  for (const mesh of meshes) {
    const m = mesh.material as (PBRMaterial & StandardMaterial) | null;
    if (!m) continue;
    const albedo: Color3 | undefined = (m as PBRMaterial).albedoColor ?? (m as StandardMaterial).diffuseColor;
    const hasTex = !!((m as PBRMaterial).albedoTexture ?? (m as StandardMaterial).diffuseTexture);
    if (albedo && !hasTex && albedo.r < 0.04 && albedo.g < 0.04 && albedo.b < 0.04) {
      albedo.set(0.22, 0.22, 0.25); fixed++;
    }
    // A fully-metallic PBR material with nothing to reflect renders near-black,
    // so this used to clamp metalness down to fake a lit look. Now that the
    // scene carries a real IBL environment (EnvironmentIBL.ts) that reflection
    // exists, and clamping here would quietly cancel it out — leaving every
    // metal in the game a dull 0.25 no matter how good the environment is.
    // Keep the rescue only for scenes that genuinely have no environment.
    const hasEnv = !!(scene.environmentTexture ?? (m as PBRMaterial).reflectionTexture);
    const metallic = (m as PBRMaterial).metallic;
    if (typeof metallic === 'number' && metallic > 0.95 && !hasTex && !hasEnv) {
      (m as PBRMaterial).metallic = 0.25;
      (m as PBRMaterial).roughness = Math.max((m as PBRMaterial).roughness ?? 1, 0.6);
      fixed++;
    }
    // ambient floor: nothing may render below ~6% brightness
    const emissive: Color3 | undefined = (m as PBRMaterial).emissiveColor;
    if (emissive && emissive.r === 0 && emissive.g === 0 && emissive.b === 0 && albedo) {
      emissive.copyFrom(skinTrueColour(m) ?? albedo).scaleInPlace(0.06);   // (lane/skin-true: a skin true to its swatch glows with itself, not with its tint)
    }
  }
  if (fixed) console.warn(`[FEL-LIGHT] liftBlackMaterials fixed ${fixed} materials`);
  return fixed;
}

/** Register a character/venue root's meshes as shadow casters. */
export function addShadowCasters(handle: LightRigHandle, meshes: AbstractMesh[]): void {
  for (const m of meshes) handle.shadows.addShadowCaster(m, true);
}
