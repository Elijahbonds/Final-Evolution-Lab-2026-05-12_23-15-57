// skinShading — the material pass that makes the forge hero read as a person
// instead of painted plastic. Runs once per GLB spawn, after the identity pipe
// has set colors, so it never fights the Closet.
//
// Ship pass, Phase 2 (owner decision 2026-09-02): PBR + a subsurface
// approximation on `skin`, cloth sheen on `jersey` / `shorts`, and a generated
// pore-noise normal map — the repo ships zero texture assets, so the map is
// authored in code like the rest of the forge.
//
// The material name contract (skin / jersey / shorts / shoes / hair) is the
// only thing this keys on. Procedural (StandardMaterial) spawns are ignored.

import { roughOver } from './heroOne';
import { Color3, DynamicTexture, PBRMaterial } from '@babylonjs/core';
import type { AbstractMesh, Observer, Scene, TransformNode } from '@babylonjs/core';
import type { QualityTier } from '../scene/QualityTier';
import { applyFabric, weaveFits } from './fabric';
import { allTailored } from './clothTailored';
import { readSkinScatter } from './artPlayers';
import { scatterSkin, scatterWanted } from './skinScatter';

const PORE_TEX_KEY = '__felSkinPoreNormal';
const PORE_SIZE = 256;

/** A tileable pore/grain normal map, generated once per scene. Small
 *  high-frequency bumps: the goal is to break specular into skin-like
 *  micro-highlights, not to sculpt features. */
function poreNormalMap(scene: Scene): DynamicTexture {
  const cached = (scene.metadata ??= {})[PORE_TEX_KEY] as DynamicTexture | undefined;
  // A spawn disposed with its textures (the Closet re-spawns on every look
  // change; React's dev double-effect spawns twice) takes the shared map
  // with it. Handing the dead texture to the next spawn leaves the skin
  // material never-ready and the body invisible, so rebuild in that case.
  if (cached && cached.getInternalTexture()) return cached;
  const tex = new DynamicTexture('fel_skin_pore_normal', { width: PORE_SIZE, height: PORE_SIZE }, scene, false);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(PORE_SIZE, PORE_SIZE);
  // height field: two octaves of value noise, tileable by construction
  const N = PORE_SIZE;
  const h = new Float32Array(N * N);
  let seed = 1337;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const octave = (cells: number, amp: number) => {
    const g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    const s = N / cells;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = x / s, gy = y / s;
      const x0 = Math.floor(gx) % cells, y0 = Math.floor(gy) % cells;
      const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      const fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
      h[y * N + x] += amp * ((a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy);
    }
  };
  octave(64, 0.6);
  octave(128, 0.4);
  // normals from the height field (tangent space, +z up), wrapping at the edges
  const H = (x: number, y: number) => h[((y + N) % N) * N + ((x + N) % N)];
  const strength = 2.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
    const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const len = Math.hypot(dx, dy, 1);
    const i = (y * N + x) * 4;
    img.data[i] = Math.round((-dx / len * 0.5 + 0.5) * 255);
    img.data[i + 1] = Math.round((-dy / len * 0.5 + 0.5) * 255);
    img.data[i + 2] = Math.round((1 / len * 0.5 + 0.5) * 255);
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  tex.update(false);
  tex.wrapU = tex.wrapV = 1;   // WRAP
  scene.metadata[PORE_TEX_KEY] = tex;
  return tex;
}

export interface SkinShadingResult { skin: number; cloth: number; other: number }

/**
 * Apply the Phase 2 material set to a spawned GLB hero. Idempotent — a second
 * call re-applies the same values. Returns counts so a probe can prove it ran.
 */
export function applySkinShading(meshes: AbstractMesh[], scene: Scene, tier: QualityTier = 'desktop'): SkinShadingResult {
  const seen = new Set<PBRMaterial>();
  const out: SkinShadingResult = { skin: 0, cloth: 0, other: 0 };
  // art-p1 (owner 2026-12-04): desktop and TV skin scatters light under the surface (skinScatter.ts; `art.skinScatter` 0 = as before)
  const scatter = scatterWanted(tier, readSkinScatter());
  // KIT-GLITCH: which meshes wear each material — a weave only goes where every one of them has authored UVs (fabric.weaveFits)
  const wearers = new Map<unknown, AbstractMesh[]>();
  for (const m of meshes) if (m.material) (wearers.get(m.material) ?? wearers.set(m.material, []).get(m.material)!).push(m);
  const weave = (mat: PBRMaterial) => ({ weave: weaveFits(wearers.get(mat) ?? []) });
  for (const m of meshes) {
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || seen.has(mat)) continue;
    seen.add(mat);
    (mat.metadata ??= {}).felShaded = true;   // AnimeInk leaves tuned materials alone
    const name = mat.name.toLowerCase();
    if (name.startsWith('skin')) {
      mat.metallic = 0;
      mat.roughness = SKIN_DRY.roughness;
      mat.specularIntensity = SKIN_DRY.specular;
      // Subsurface approximation: translucency lets the sun bleed through thin
      // parts (ears, fingers, nose) with a warm blood tint. Cheap — no prepass
      // scattering, which is the part that costs a full-screen blur.
      const ss = mat.subSurface;
      ss.isTranslucencyEnabled = true;
      ss.translucencyIntensity = tier === 'mobile' ? 0.35 : 0.55;
      ss.tintColor = new Color3(0.82, 0.36, 0.28);
      ss.minimumThickness = 0.4;
      ss.maximumThickness = 2.0;
      if (tier !== 'mobile') {
        // No 2D canvas (NullEngine, some workers): skin still gets the
        // subsurface and roughness, just no pores. Never throws.
        try {
          const bump = poreNormalMap(scene);
          bump.level = 0.35;
          bump.uScale = 6;
          bump.vScale = 6;
          mat.bumpTexture = bump;
        } catch { /* canvas-less runtime */ }
      }
      if (scatter) scatterSkin(mat, scene);
      out.skin++;
    } else if (name.startsWith('jersey') || name.startsWith('shorts')) {
      // CLOTH GETS A WEAVE (appearance pass, 2026-09-16). It used to get this sheen and nothing else, and a matte
      // surface with no normal is a silhouette filled in with a colour — which is what a close crop of the dunker
      // showed: a flat pink tee and a flat dark block of shorts. `applyFabric` keeps the sheen and adds the generated
      // weave map, at the tiling that fabric wants.
      const tailored = allTailored(wearers.get(mat) ?? []), own = tailored ? mat.bumpTexture : null;   // lane/cloth-bar: the tailor's own folds and seams stay (a phone's set has them painted in)
      applyFabric(mat, name.startsWith('jersey') ? 'jersey' : 'shorts', tailored ? { weave: false } : weave(mat));
      if (own) mat.bumpTexture = own;
      out.cloth++;
    } else if (name.startsWith('sock')) {
      applyFabric(mat, 'sock', weave(mat));
      out.cloth++;
    } else if (name.startsWith('shoes')) {
      // Was near-white albedo at roughness 0.85 — read as a glowing block
      // under the IBL. Darker, glossier: a sneaker, not a lamp. The canvas weave came later.
      applyFabric(mat, 'shoes', weave(mat));
      mat.albedoColor = mat.albedoColor.scale(0.82);
      out.other++;
    } else if (name.startsWith('hair')) {
      mat.roughness = 0.5;
      mat.metallic = 0;
      mat.anisotropy.isEnabled = tier !== 'mobile';
      mat.anisotropy.intensity = 0.6;
      out.other++;
    }
  }
  return out;
}

// ── SWEAT (vis-foundation-2 A9.14, 2026-10-13) ───────────────────────────────────────────────────────────────────────────
// A body that has been working shines: the skin's roughness falls and its specular rises as sweat builds, and a rest dries
// it again. The plan asked for "roughness driven by stamina"; no shared stamina channel exists across the modes, so the
// effort is read off the body itself — how fast the hero has been moving (assumption, flagged). Uniform-only: the skin
// material's own roughness and specular intensity, never a define, so nothing recompiles.

export const SKIN_DRY = { roughness: 0.58, specular: 0.7 } as const;
export const SKIN_SWEAT = { roughness: 0.34, specular: 1.05 } as const;
/** Seconds of flat-out effort to soak; seconds of rest to dry. */
export const SWEAT_RISE_S = 45, SWEAT_FALL_S = 120;
/** The speed (m/s) that counts as full effort. */
export const SWEAT_FULL_SPEED = 6.5;

/** Pure: sweat after `dt` seconds at `effort01` — rises toward the effort, decays slower than it builds. */
export function sweatStep(prev: number, effort01: number, dt: number): number {
  const e = Math.max(0, Math.min(1, effort01));
  const s = Math.max(0, Math.min(1, prev));
  return e > s ? Math.min(e, s + (dt / SWEAT_RISE_S) * (0.4 + e)) : Math.max(e * 0.5, s - dt / SWEAT_FALL_S);
}

/** Write a sweat level onto the shaded skin materials under `root` (the materials applySkinShading tuned). Returns how many. */
export function setSkinSweat(root: TransformNode, k01: number): number {
  const k = Math.max(0, Math.min(1, k01));
  const seen = new Set<PBRMaterial>();
  for (const m of root.getChildMeshes(false)) {
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || seen.has(mat) || !mat.metadata?.felShaded || !mat.name.toLowerCase().startsWith('skin')) continue;
    seen.add(mat);
    mat.roughness = roughOver(mat, SKIN_DRY.roughness + (SKIN_SWEAT.roughness - SKIN_DRY.roughness) * k, SKIN_DRY.roughness);   // (hero-one: a body with a roughness map)
    mat.specularIntensity = SKIN_DRY.specular + (SKIN_SWEAT.specular - SKIN_DRY.specular) * k;
  }
  return seen.size;
}

export interface SweatHandle { readonly level: number; dispose(): void }

/** Track the hero's effort while `live()` (the harness: phase 'playing') and sweat their skin to match. `floor` (lane/variety-presentation,
 *  optional): the game's sweat (visual/gameSweat.ts) the skin never dries below; absent = 0, the effort alone as before. */
export function mountSweat(scene: Scene, hero: () => TransformNode | null, live: () => boolean, floor?: () => number): SweatHandle {
  let level = 0, written = -1, last: { x: number; z: number } | null = null, acc = 0, dist = 0;
  const obs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    const h = hero(); if (!h || !live()) { last = null; return; }
    let root: TransformNode = h; while (root.parent) root = root.parent as TransformNode;
    const p = root.position;
    if (last) dist += Math.hypot(p.x - last.x, p.z - last.z);
    last = { x: p.x, z: p.z };
    acc += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    if (acc < 0.5) return;   // sample twice a second: an average speed, not a frame's jitter
    const speed = dist / acc; dist = 0;
    level = sweatStep(level, speed / SWEAT_FULL_SPEED, acc); acc = 0;
    const draw = floor ? Math.max(level, floor()) : level;
    if (Math.abs(draw - written) > 0.02) { written = draw; setSkinSweat(root, draw); }
  });
  return { get level() { return level; }, dispose() { scene.onBeforeRenderObservable.remove(obs); } };
}
