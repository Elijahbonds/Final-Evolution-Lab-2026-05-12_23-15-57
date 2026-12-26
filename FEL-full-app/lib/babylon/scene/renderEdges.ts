// SHARPER EDGES (lane/sharp-edges; owner pick 2026-12-07, closing the gap to a console basketball game: "Sharper edges: smooth the
// jagged edges on hair, jerseys and outlines (better anti-aliasing), and sharper textures on phones using the new compression").
//
// The render pipeline's edge handling, per tier, behind the "Render · edges" knobs. Every knob at 0 is the frame before this lane
// exactly. What the frame did before (QualityTier.tierRigSettings, LightRig, look.phoneAA):
//   desktop / high  4x MSAA on the HDR pipeline's first target, a sharpen (edge 0.25), no FXAA;
//   phone           FXAA at every density (look.phoneAA 1), no sharpen, no MSAA; the canvas at most 2 backing px per CSS px.
// What each knob adds:
//   render.edgesAA       desktop / high: the 4x MSAA reaches the frame on EVERY path — when the GPU has no multisampling, FXAA takes
//                        its place instead of nothing, and while the skin's pre-pass draws the scene (art.skinScatter) the samples go
//                        to the pre-pass's own targets, which then resolve (prePassMsaa below). Phones: a light sharpen after the
//                        tone map (render.phoneSharpen), so the FXAA's softening does not take the jersey prints and the court's
//                        paint with it.
//   render.hairCoverage  the alpha-tested hair cards (the kit body's and the rivals' MakeHuman hair, the Creator's code-built hair):
//                        (a) their coverage held as they shrink with distance (the mip chain averages a strand's alpha away, the
//                        cut then deletes it, and the hair thins and shimmers as a player moves) — every tier; (b) where the frame
//                        is multisampled (desktop / TV), alpha-to-coverage: the cut becomes a sharpened coverage of the samples, so
//                        a strand's edge is antialiased like geometry instead of stair-stepped. The lashes and brows are
//                        alpha-BLENDED (smooth already), so they are left as they are.
//   render.groundAniso   every floor and ground surface's maps sampled at the GPU's best anisotropy (≤ 16) on every tier; the court
//                        and the Venice ground already are (venue.courtDetailV2), this reaches the other venues' floors.
//   render.highBackingMpx  the high tier (a desktop-class GPU) may draw more backing pixels than canvasFit's 2.1 M (a 1440p monitor
//                        draws 1440p, not an upscaled 1080p). 0 = the 2.1 M cap for every tier, as before.
// Everything is read once, when a game mounts (a pipeline rebuild or a new material variant compiles shaders, which never happens
// mid-play). A development build publishes `window.__FEL_EDGES__` (apply / state) so a probe can draw the SAME frozen frame both ways.

import { MaterialPluginBase, PBRMaterial, RegisterClass, ShaderLanguage, Texture } from '@babylonjs/core';
import type { AbstractEngine, Material, Nullable, Scene, SubMesh, UniformBuffer, DefaultRenderingPipeline } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { TV_UA } from '../../controller-link/tvMode';   // owner-picks-1208: a TV browser keeps its backing budget
import type { QualityTier } from './tierRule';

// ── the knobs (feel-panel group "Render · edges"; 0 = as before) ────────────────────────────────────────────────────────────────

/** render.edgesAA: 1 = the tier's edge plan above (desktop MSAA on every path, FXAA where there is no MSAA; phones + the sharpen). */
export const EDGES_AA = 1;   // shipped ON (lane/sharp-edges, measured; 0 = as before)
/**
 * render.phoneSharpen: the phones' sharpen strength while render.edgesAA is on (0 = no sharpen pass). Desktop keeps its 0.25.
 * Measured, 0.15 gives the phone's frame back about 20 % of its detail, for one more full-screen pass and one more draw; the Venice
 * hub's sideways worst frame was at its 66-draw budget (66 → 67). Owner card v29 (2026-12-08, e-sharpen "Turn on (0.15) and raise
 * Venice by 1"): 0 → 0.15, and the venice_hub row's draws 66 → 67 (mobileBudget.json). `?render.phoneSharpen=0` shows the frame before.
 */
export const EDGES_PHONE_SHARPEN = 0.15;
/** render.hairCoverage: 1 = the hair cards keep their coverage with distance and, on a multisampled frame, alpha-to-coverage. */
export const EDGES_HAIR_COVERAGE = 1;   // shipped ON (lane/sharp-edges, measured; 0 = as before)
/** render.groundAniso: 1 = every floor / ground map at the GPU's best anisotropic filtering (≤ 16), every tier. */
export const EDGES_GROUND_ANISO = 1;   // shipped ON (lane/sharp-edges, measured; 0 = as before)
/** render.highBackingMpx: the high tier's backing-pixel budget in millions (0 = canvasFit's 2.1 M for every tier, as before).
 *  Owner card v29 (2026-12-08, e-retina "Turn on (3.7)"): 0 → 3.7. The high tier only (a desktop-class GPU, or Graphics: Quality):
 *  phones (mobile tier) and the desktop tier keep 2.1 M (backingBudget), and a TV browser never takes it (lookStack: TV_UA). */
export const EDGES_HIGH_BACKING_MPX = 3.7;

/** How much a hair card's alpha grows per mip level below the full map (Ben Golus's coverage-preserving cut-out: 0.25). */
export const HAIR_COVERAGE_PER_MIP = 0.25;
/** The ground's anisotropy at 1 (the GPU's cap binds below it). */
export const GROUND_ANISO_LEVEL = 16;

/** One load's URL value of a knob, `?<id>=` (as `?look.*` and `?art.*` are), for an A/B on any device; null when the page has none. */
export function urlKnob(id: string): number | null {
  try {
    if (typeof window === 'undefined') return null;
    const q = new URLSearchParams(window.location.search).get(id);
    return q !== null && q !== '' && Number.isFinite(Number(q)) ? Number(q) : null;
  } catch { return null; }
}

export interface EdgeKnobs { aa: number; phoneSharpen: number; hairCoverage: number; groundAniso: number; highBackingMpx: number }
/** This load's knob values: the URL's, else the feel panel's, else the shipped defaults. */
export function readEdgeKnobs(): EdgeKnobs {
  return {
    aa: urlKnob('render.edgesAA') ?? feel('render.edgesAA', EDGES_AA),
    phoneSharpen: urlKnob('render.phoneSharpen') ?? feel('render.phoneSharpen', EDGES_PHONE_SHARPEN),
    hairCoverage: urlKnob('render.hairCoverage') ?? feel('render.hairCoverage', EDGES_HAIR_COVERAGE),
    groundAniso: urlKnob('render.groundAniso') ?? feel('render.groundAniso', EDGES_GROUND_ANISO),
    highBackingMpx: urlKnob('render.highBackingMpx') ?? feel('render.highBackingMpx', EDGES_HIGH_BACKING_MPX),
  };
}

// ── the AA plan (pure) ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The pipeline's edge settings for one mount — the four fields LightRig writes onto the DefaultRenderingPipeline. */
export interface EdgeRig { msaaSamples: number; fxaa: boolean; fxaaMaxDpr: number; sharpen: boolean; sharpenEdge: number | null }

/**
 * Pure: the tier's edge plan. `base` is what the tier already decided (tierRigSettings + look.phoneAA); `maxMSAA` the GPU's
 * multisampling limit (`engine.getCaps().maxMSAASamples`; 1 on WebGL1). aa 0 returns `base` untouched (sharpenEdge null: the
 * rig's own 0.25 stands). The desktop's sharpen amount is never changed here (a tuned look number).
 */
export function edgeRig(tier: QualityTier, base: Omit<EdgeRig, 'sharpenEdge'>, o: { aa: number; phoneSharpen: number; maxMSAA: number }): EdgeRig {
  const out: EdgeRig = { ...base, sharpenEdge: null };
  if (!(o.aa >= 0.5)) return out;
  if (tier === 'mobile') {
    const s = Math.max(0, Math.min(1, o.phoneSharpen));
    if (s > 0) { out.sharpen = true; out.sharpenEdge = s; }
    return out;
  }
  // desktop / high: the multisampling the tier asks for, as far as the GPU goes; FXAA when it cannot multisample at all
  const samples = Math.max(1, Math.min(base.msaaSamples, Math.floor(o.maxMSAA) || 1));
  out.msaaSamples = samples;
  if (base.msaaSamples > 1 && samples < 2) { out.fxaa = true; out.fxaaMaxDpr = Infinity; }
  return out;
}

/** Pure: the backing-pixel budget for a tier (canvasFit's MAX_BACKING_PIXELS unless the high tier is given more). `ua`: the browser's
 *  user agent — a TV browser (controller-link's TV_UA: Tizen, webOS, Android TV, …) keeps the default whatever its tier (owner card
 *  v29, e-retina: "phones and TV unaffected"; a TV picked into Graphics: Quality would otherwise take it). */
export function backingBudget(tier: QualityTier, defaultBudget: number, highMpx: number, ua = ''): number {
  if (tier !== 'high' || !(highMpx > 0) || TV_UA.test(ua)) return defaultBudget;
  return Math.max(defaultBudget, Math.round(Math.min(highMpx, 8.3) * 1e6));   // never past 4K's 8.3 M, never below the default
}

// ── the pre-pass's multisampling (art.skinScatter) ──────────────────────────────────────────────────────────────────────────────

/**
 * Give an enabled pre-pass renderer the pipeline's samples on its scene target. Returns the samples it now has (1 when none).
 * See skinScatter.ts: with the pre-pass on, the scene is drawn into the pre-pass's own multi-target, not the pipeline's first
 * target, so the pipeline's samples no longer reach the geometry.
 */
export function prePassSamples(scene: Scene, want: number): number {
  const pp = scene.prePassRenderer as unknown as { samples: number; defaultRT?: unknown } | null | undefined;
  if (!pp || want < 2) return pp ? (pp.samples ?? 1) : 1;
  if (pp.samples !== want) pp.samples = want;
  return pp.samples;
}

// ── the samples on the pass the scene is really drawn into ──────────────────────────────────────────────────────────────────────

/**
 * MEASURED ON THE RIG (the 1v1, desktop tier, 2026-12-08): the camera's post-process chain read `SSAOOriginalSceneColor:1, ssao,
 * BlurH, BlurV, ssaoCombine, circleOfConfusion:4, …, imageProcessing, sharpen`. The default pipeline puts its samples on ITS first
 * pass — but the replay's depth of field (ReplayDirector.mountReplayDof, desktop and TV) rebuilds the pipeline after the SSAO has
 * attached, the rebuild re-attaches the pipeline behind the SSAO, and the scene is then drawn into the SSAO's first pass, which has
 * ONE sample. The 4x MSAA landed on the depth-of-field pass (a full-screen copy, nothing to antialias), and the frame had none.
 * This puts the samples on whichever pass is first on the camera, and takes them off any later pass (a later pass only copies a
 * resolved image: its samples are memory and a resolve for nothing). Returns the first pass's name, or null with no pass.
 */
export interface SampledPass { name: string; samples: number }
export function routeSamples(passes: readonly (SampledPass | null | undefined)[], want: number): string | null {
  const list = passes.filter((p): p is SampledPass => !!p);
  if (!list.length) return null;
  if (list[0].samples !== want) list[0].samples = want;
  for (let i = 1; i < list.length; i++) if (list[i].samples > 1) list[i].samples = 1;
  return list[0].name;
}

// ── the hair's coverage (a material plugin) ─────────────────────────────────────────────────────────────────────────────────────

const PLUGIN = 'FELEdgeCoverage';
/** The hair materials: the glTF hair (`hair.<style>`, the kit body's and the rivals'), and the Creator's code-built `felHair`. */
export const isHairMaterialName = (name: string | null | undefined): boolean => typeof name === 'string' && /^(hair\b|felHair)/i.test(name);

type GLish = { colorMask(r: boolean, g: boolean, b: boolean, a: boolean): void };
interface CoverageEngine { currentSampleCount?: number; setAlphaToCoverage?(on: boolean): void; getColorWrite?(): boolean; _gl?: GLish | null; webGLVersion?: number; isWebGPU?: boolean }

/** Per engine: is alpha-to-coverage switched on for the draw in flight (so the unbind knows to switch it off). */
const coverageLive = new WeakMap<object, boolean>();

function beginCoverage(engine: CoverageEngine): boolean {
  if ((engine.currentSampleCount ?? 1) < 2 || typeof engine.setAlphaToCoverage !== 'function' || !engine._gl) return false;
  if (engine.getColorWrite && !engine.getColorWrite()) return false;
  engine.setAlphaToCoverage(true);
  // the coverage is the fragment's alpha; it must not ALSO land in the target's alpha (the canvas would show through a strand)
  engine._gl.colorMask(true, true, true, false);
  coverageLive.set(engine, true);
  return true;
}
function endCoverage(engine: CoverageEngine): void {
  if (!coverageLive.get(engine)) return;
  coverageLive.set(engine, false);
  engine.setAlphaToCoverage?.(false);
  engine._gl?.colorMask(true, true, true, true);
}

export class EdgeCoveragePlugin extends MaterialPluginBase {
  private on = false;
  private a2c = true;
  /** Did the last define pass turn the code on (an alpha-tested, not blended, textured material on WebGL2)? */
  private live = false;
  constructor(material: Material) {
    super(material, PLUGIN, 310, { FEL_COVERAGE: false }, true, false);
    this.registerForExtraEvents = true;   // the hard bind: per draw, because the same material draws into a 4x target and a 1x one
  }
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this._enable(v); this.markAllDefinesAsDirty(); }
  /** May this material use alpha-to-coverage? (Only ever where the target in flight is multisampled; off = only the coverage held.) */
  get alphaToCoverage(): boolean { return this.a2c; }
  set alphaToCoverage(v: boolean) { this.a2c = v; }
  getClassName(): string { return 'EdgeCoveragePlugin'; }
  isCompatible(): boolean { return true; }   // WGSL (WebGPU trial): no code, the hair as before
  prepareDefines(defines: Record<string, unknown>, scene: Scene): void {
    const m = this._material as PBRMaterial;
    const e = scene.getEngine() as unknown as CoverageEngine;
    this.live = this.on && (e.webGLVersion ?? 1) >= 2 && !e.isWebGPU && !!m.albedoTexture && m.needAlphaTesting() && !m.needAlphaBlending();
    defines.FEL_COVERAGE = this.live;
  }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } {
    const ubo = [{ name: 'felCovTex', size: 4, type: 'vec4' }];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return { ubo, fragment: '#ifdef FEL_COVERAGE\n uniform vec4 felCovTex;\n#endif' };
  }
  hardBindForSubMesh(ubo: UniformBuffer, _scene: Scene, engine: AbstractEngine): void {
    if (!this.on || !this.live) return;
    const t = (this._material as PBRMaterial).albedoTexture as Texture | null;
    const size = t?.getSize?.() ?? { width: 1, height: 1 };
    const msaa = this.a2c && beginCoverage(engine as unknown as CoverageEngine);
    ubo.updateFloat4('felCovTex', size.width || 1, size.height || 1, HAIR_COVERAGE_PER_MIP, msaa ? 1 : 0);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef FEL_COVERAGE\nfloat felCovK = 1.0;\nfloat felCovA = 1.0;\n#endif\n',
      // the mip level the albedo is read at (from the UV's screen derivatives in texels): the alpha grows HAIR_COVERAGE_PER_MIP a level
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
#ifdef FEL_COVERAGE
{ vec2 felT = vAlbedoUV * felCovTex.xy; vec2 felDx = dFdx(felT), felDy = dFdy(felT);
  float felLod = 0.5 * log2(max(max(dot(felDx, felDx), dot(felDy, felDy)), 1e-8));
  felCovK = 1.0 + max(0.0, felLod) * felCovTex.z; }
#endif
`,
      // the cut (pbrBlockAlbedoOpacity): with coverage, a sharpened edge for the samples instead of a hard discard
      '!if \\(alpha<ALPHATESTVALUE\\)\\s*discard;': `
#ifdef FEL_COVERAGE
alpha *= felCovK;
if (felCovTex.w > 0.5) {
  float felS = (alpha - ALPHATESTVALUE) / max(fwidth(alpha), 0.0001) + 0.5;
  if (felS <= 0.0) discard;
  felCovA = clamp(felS, 0.0, 1.0);
} else if (alpha < ALPHATESTVALUE) discard;
#else
if (alpha<ALPHATESTVALUE) discard;
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: '#ifdef FEL_COVERAGE\nif (felCovTex.w > 0.5) finalColor.a = felCovA;\n#endif\n',
    };
  }
}

// models-q (2026-12-23): a material that carries the plugin may be CLONED later (a body spawned a second time in one scene: the identity
// clones the hair, a mirror copies everything). Babylon rebuilds a clone's plugins by class name; unregistered, the clone threw and the
// second body lost its look. Registered as clothSway, eyeLife and faceRig are.
RegisterClass('BABYLON.EdgeCoveragePlugin', EdgeCoveragePlugin);

/** The plugin on one material (made on first ask), and the unbind that switches the coverage off after the draw (a clone arrives with
 *  the plugin and without the unbind, so both are asked for). */
export function edgeCoverageOf(mat: Material): EdgeCoveragePlugin {
  const p = (mat.pluginManager?.getPlugin(PLUGIN) as EdgeCoveragePlugin | null | undefined) ?? new EdgeCoveragePlugin(mat);
  const m = mat as Material & { __felCovUnbind?: boolean };
  if (!m.__felCovUnbind) {
    m.__felCovUnbind = true;
    const orig = m.unbind;
    m.unbind = function unbindCoverage(this: Material) { endCoverage(this.getScene().getEngine() as unknown as CoverageEngine); return orig.call(this); };
  }
  return p;
}

// ── the mount ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Floors and grounds by name (LightRig's receiver hints, the surfaces a camera sees at a grazing angle). */
const GROUND_HINT = /floor|ground|court|pitch|piste|tatami|plaza|street|road|sand|concrete|deck|boardwalk|turf|grass|terrain/i;

export interface RenderEdgesHandle {
  readonly knobs: EdgeKnobs;
  /** Hair materials given the coverage so far. */
  readonly hair: number;
  /** Ground textures lifted to the anisotropy. */
  readonly ground: number;
  state(): Record<string, unknown>;
  dispose(): void;
}

/**
 * Mount the edge work that is not the pipeline's own settings (those are LightRig's, through edgeRig): the hair's coverage and
 * the ground's anisotropy, on every material the scene makes from now on. Called by LightRig right after the pipeline, before the
 * mode loads, so every hair variant compiles inside the load.
 */
export function mountRenderEdges(scene: Scene, pipeline: DefaultRenderingPipeline, tier: QualityTier, knobs: EdgeKnobs = readEdgeKnobs()): RenderEdgesHandle {
  const live = { hair: 0, ground: 0, hairOn: knobs.hairCoverage >= 0.5, aniso: knobs.groundAniso >= 0.5 ? GROUND_ANISO_LEVEL : 0 };
  const hairMats = new Set<Material>();
  const groundTex = new Map<Texture, number>();
  const engine = scene.getEngine();
  const maxAniso = Math.max(1, engine.getCaps().maxAnisotropy || 1);

  const hairify = (mat: Material): void => {
    if (!(mat instanceof PBRMaterial) || !isHairMaterialName(mat.name) || hairMats.has(mat)) return;
    hairMats.add(mat);
    edgeCoverageOf(mat).isEnabled = live.hairOn;
    live.hair++;
  };
  const lift = (t: Texture | null | undefined): void => {
    if (!t || groundTex.has(t) || t.isRenderTarget) return;
    groundTex.set(t, t.anisotropicFilteringLevel);
    if (live.aniso > 0) t.anisotropicFilteringLevel = Math.min(maxAniso, Math.max(t.anisotropicFilteringLevel, live.aniso));
    live.ground++;
  };
  const groundOf = (meshName: string, mat: Material | null | undefined): void => {
    if (!mat || !GROUND_HINT.test(meshName)) return;
    const m = mat as Material & { albedoTexture?: Texture | null; bumpTexture?: Texture | null; diffuseTexture?: Texture | null; metallicTexture?: Texture | null; ambientTexture?: Texture | null };
    for (const t of [m.albedoTexture, m.diffuseTexture, m.bumpTexture, m.metallicTexture, m.ambientTexture]) lift(t ?? null);
  };

  const cleanups: (() => void)[] = [];
  // render.edgesAA: the pipeline's samples follow the camera's real first pass (and the skin's pre-pass, when it draws the scene)
  let wantSamples = knobs.aa >= 0.5 ? pipeline.samples : 0;
  let routedFirst: unknown = null, routedTo: string | null = null;
  const route = (force = false): void => {
    if (wantSamples < 1) return;
    const cam = scene.activeCamera as unknown as { _postProcesses?: (SampledPass | null)[] } | null;
    const first = cam?._postProcesses?.find((p) => !!p) ?? null;
    if (!force && first === routedFirst) return;
    routedFirst = first;
    routedTo = routeSamples(cam?._postProcesses ?? [], wantSamples);
    if (scene.prePassRenderer?.enabled) prePassSamples(scene, wantSamples);
    if (routedTo) console.info(`[FEL-EDGES] msaa ${wantSamples} on the first pass "${routedTo}"`);
  };
  {
    const o = scene.onBeforeCameraRenderObservable.add(() => route());
    // a rebuild (the replay's depth of field) puts the samples back on the pipeline's own first pass: route again after it
    const b = pipeline.onBuildObservable.add(() => { routedFirst = null; });
    cleanups.push(() => { scene.onBeforeCameraRenderObservable.remove(o); pipeline.onBuildObservable.remove(b); });
  }
  if (live.hairOn || process.env.NODE_ENV === 'development') {
    // the dev build attaches the plugin (off) to every hair material too, so the probe's same-frame A/B can switch it on
    for (const m of scene.materials) hairify(m);
    const o = scene.onNewMaterialAddedObservable.add(hairify);
    // a safety net: whatever path drew last, the coverage is off when the frame ends
    const end = scene.onAfterRenderObservable.add(() => endCoverage(engine as unknown as CoverageEngine));
    cleanups.push(() => { scene.onNewMaterialAddedObservable.remove(o); scene.onAfterRenderObservable.remove(end); });
  }
  if (live.aniso > 0 || process.env.NODE_ENV === 'development') {
    // a ground's maps are known once its mesh has its material: at the first frame the mesh is drawn (no shader change, a sampler state)
    const seen = new WeakSet<object>();
    const o = scene.onBeforeRenderObservable.add(() => {
      for (const mesh of scene.getActiveMeshes().data) {
        if (!mesh || seen.has(mesh)) continue;
        seen.add(mesh);
        groundOf(mesh.name, mesh.material);
      }
    });
    cleanups.push(() => scene.onBeforeRenderObservable.remove(o));
  }

  const handle: RenderEdgesHandle = {
    knobs,
    get hair() { return live.hair; },
    get ground() { return live.ground; },
    state() {
      return {
        tier, knobs, hairMaterials: live.hair, hairOn: live.hairOn, groundTextures: live.ground, aniso: live.aniso, maxAniso,
        samples: pipeline.samples, fxaa: pipeline.fxaaEnabled, sharpen: pipeline.sharpenEnabled, sharpenEdge: pipeline.sharpen?.edgeAmount,
        prePassSamples: (scene.prePassRenderer as unknown as { samples?: number } | null)?.samples ?? null,
        routedTo, wantSamples,
      };
    },
    dispose() {
      for (const c of cleanups) c();
      if (devHook() === handle) delete (window as unknown as { __FEL_EDGES__?: unknown }).__FEL_EDGES__;
    },
  };
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    (window as unknown as { __FEL_EDGES__?: unknown }).__FEL_EDGES__ = Object.assign(handle, {
      /**
       * The probe's same-frame A/B: set the pipeline's samples / FXAA / sharpen, the hair's coverage and the ground's anisotropy at
       * runtime (a probe only: a rebuild compiles shaders, which a game never does mid-play). Returns the state after.
       */
      apply(v: { route?: boolean; samples?: number; fxaa?: boolean; sharpen?: boolean; sharpenEdge?: number; hair?: boolean; aniso?: number; prePassSamples?: number }) {
        if (v.samples !== undefined) pipeline.samples = v.samples;
        if (v.route !== undefined) { wantSamples = v.route ? pipeline.samples : 0; if (v.route) route(true); }
        if (v.fxaa !== undefined) pipeline.fxaaEnabled = v.fxaa;
        if (v.sharpen !== undefined) pipeline.sharpenEnabled = v.sharpen;
        if (v.sharpenEdge !== undefined) pipeline.sharpen.edgeAmount = v.sharpenEdge;
        if (v.prePassSamples !== undefined) prePassSamples(scene, v.prePassSamples);
        if (v.hair !== undefined) { live.hairOn = v.hair; for (const m of hairMats) edgeCoverageOf(m).isEnabled = v.hair; }
        if (v.aniso !== undefined) { live.aniso = v.aniso; for (const [t, was] of groundTex) t.anisotropicFilteringLevel = v.aniso > 0 ? Math.min(maxAniso, Math.max(was, v.aniso)) : was; }
        return handle.state();
      },
    });
  }
  if (live.hairOn || live.aniso > 0 || knobs.aa >= 0.5) console.info(`[FEL-EDGES] ${tier}: aa ${knobs.aa}, hair coverage ${live.hairOn ? 'on' : 'off'}, ground aniso ${live.aniso}`);
  return handle;
}

function devHook(): unknown { return typeof window === 'undefined' ? null : (window as unknown as { __FEL_EDGES__?: unknown }).__FEL_EDGES__; }
