// SKIN THAT SCATTERS LIGHT (art phase 1, lane/art-p1, owner 2026-12-04: "The models should be console grade"; docs/PLAN-ART-10PHASE.md
// phase 1 "Skin: desktop/high scattering on the `skin` material"). Knob `art.skinScatter` (0 = as before).
//
// Skin is not painted plastic because light goes INTO it: it enters, wanders a few millimetres (red furthest, blue least) and comes
// out somewhere else, which softens the light's edge on a face and warms it. Until now the skin had translucency only (the sun through
// an ear or a finger, skinShading.ts). This turns on the real thing on the desktop and TV tiers: Babylon's screen-space subsurface
// scattering — the pre-pass renderer writes the skin's lit diffuse, its depth and its albedo to extra targets, and one post pass blurs
// the diffuse by a skin diffusion profile, sized in millimetres on screen (a body far away is a few pixels and costs no samples; a
// close-up is where it shows). Translucency stays on as well. A phone keeps exactly today's skin: the pre-pass is a full-screen cost
// a phone cannot pay (PLAN-ART's phone bar).
//
// When: the pre-pass renderer is switched on for the scene the first time a skin material is shaded on a desktop or high tier (a
// spawn: inside the load), so every material's pre-pass variant compiles at load and nothing compiles mid-play.

import '@babylonjs/core/Rendering/prePassRendererSceneComponent';
import '@babylonjs/core/Rendering/subSurfaceSceneComponent';
import { Color3, PBRMaterial } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';

/** Skin's diffusion profile: how far each of red, green and blue travels under the skin, in millimetres (the scene is in metres).
 *  assumption: a look number between measured skin (Jimenez: ~3.7 / 1.4 / 0.7 mm) and what reads as skin rather than wax on a
 *  game face at 0.75 m; the owner's eye is the judge. */
export const SKIN_SCATTER_MM = { r: 1.8, g: 0.7, b: 0.4 } as const;

/** Pure: is scattering wanted on this tier at this knob value? Desktop and high only. */
export const scatterWanted = (tier: string | undefined, on: number): boolean => on >= 0.5 && (tier === 'desktop' || tier === 'high');

/** Switch the scene's pre-pass scattering on (idempotent). Returns the profile index skin materials use, or -1 when the engine cannot
 *  (WebGL1, a NullEngine, WebGPU's trial: left as today). */
export function ensureSkinScatter(scene: Scene): number {
  const meta = (scene.metadata ??= {}) as { felSkinScatter?: number };
  if (meta.felSkinScatter !== undefined) return meta.felSkinScatter;
  let idx = -1;
  try {
    const engine = scene.getEngine() as { isWebGPU?: boolean; webGLVersion?: number; getClassName?(): string };
    if (!engine.isWebGPU && (engine.webGLVersion ?? 0) >= 2 && engine.getClassName?.() !== 'NullEngine') {
      const cfg = scene.enableSubSurfaceForPrePass();
      if (cfg) {
        cfg.metersPerUnit = 1;
        idx = cfg.addDiffusionProfile(new Color3(SKIN_SCATTER_MM.r, SKIN_SCATTER_MM.g, SKIN_SCATTER_MM.b));
        // MSAA: the pre-pass draws the scene into its own targets, so the pipeline's samples (QualityTier: 4 on desktop) go there
        const pp = scene.prePassRenderer;
        // THE SSAO KEEPS ITS OWN GEOMETRY BUFFER. QualityTier.mountSsao forces a standalone geometry buffer (the ink and plugin shaders
        // do not write a pre-pass's outputs). A pre-pass, when it updates, either links that buffer to itself as a "fallback" or —
        // its default — DISPOSES it (scene.disableGeometryBufferRenderer): measured on the rig, the SSAO then read a dead buffer and
        // the whole frame came out blotched. So this pre-pass never touches the geometry buffer (an instance override of Babylon
        // 9.23's private `_refreshGeometryBufferRendererLink`; prePassRenderer.pure.js): the SSAO renders its depth and normals as
        // before, and the scattering takes only what it asked for (depth, albedo, irradiance, colour).
        const internal = pp as unknown as { _refreshGeometryBufferRendererLink?: () => void; _geometryBuffer?: unknown };
        if (pp && typeof internal._refreshGeometryBufferRendererLink === 'function') {
          internal._refreshGeometryBufferRendererLink = () => { internal._geometryBuffer = null; };
          internal._geometryBuffer = null;
        }
        // (the most any pipeline asks: the SSAO's pipeline is listed too, at 1 — reading the first one left the frame un-antialiased:
        // seen on the rig as stair-stepped hairlines and brows)
        const samples = Math.max(1, ...scene.postProcessRenderPipelineManager.supportedPipelines.map((p) => (p as { samples?: number }).samples ?? 1));
        if (pp && samples > 1) pp.samples = samples;
        // measured on the rig: even so, the frame came out without MSAA (stair-stepped edges) — so the pipeline's FXAA runs while the
        // pre-pass does (one full-screen pass; desktop and TV only). It softened the silhouettes but not the brows' steps: the switch
        // ships 0 (artPlayers.SKIN_SCATTER) until a real screen says otherwise
        for (const p of scene.postProcessRenderPipelineManager.supportedPipelines) {
          const d = p as { fxaaEnabled?: boolean; samples?: number };
          if (typeof d.fxaaEnabled === 'boolean' && (d.samples ?? 1) > 1) d.fxaaEnabled = true;
        }
      }
    }
  } catch (e) {
    console.warn('[FEL-SKIN] scattering unavailable, the skin keeps its translucency:', e);
    idx = -1;
  }
  meta.felSkinScatter = idx;
  if (idx >= 0) console.info(`[FEL-SKIN] subsurface scattering on (profile ${idx}, ${SKIN_SCATTER_MM.r}/${SKIN_SCATTER_MM.g}/${SKIN_SCATTER_MM.b} mm)`);
  return idx;
}

/** Turn scattering on for one shaded skin material (skinShading's `skin*`). True when it took. */
export function scatterSkin(mat: PBRMaterial, scene: Scene): boolean {
  const idx = ensureSkinScatter(scene);
  if (idx < 0) return false;
  mat.subSurface.isScatteringEnabled = true;
  mat.subSurface.scatteringDiffusionProfile = scene.subSurfaceConfiguration?.ssDiffusionProfileColors[idx] ?? null;
  return true;
}
