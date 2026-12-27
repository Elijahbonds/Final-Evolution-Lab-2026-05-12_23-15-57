// GLASS BACKBOARD (lane/art-courts, art plan phase 5, 2026-12-04; docs/PLAN-ART-10PHASE.md "Phase 5 — Courts in-engine").
//
// The hoops courts dress every hoop with the owner's scan (meshyProps.dressHoop: `meshy/hoop.glb`, one mesh and one material, the
// pole, the board, the rim and the net together), so the board is a painted, opaque slab. A real board is glass: you see the court,
// the sky and the crowd through it, with a white border and the shooter's square painted on it, and it throws back the light.
// No new art file: the scan stays, and its board turns to glass in the shader.
//
//   · THE CUT (every tier the knob reaches): a material plugin on the scan's material leaves out the board's inside — a box in the
//     scan's own coordinates (measured on the file: the slab spans x ±1.084, y 2.678–3.95, z 0.06–0.14; the ring's back sits at
//     z 0.15) — except its painted lines (the border round the glass and the shooter's square, drawn here in the scan's units) and the
//     plate the rim is bolted to. The scan's own outer edge (FRAME) stays as the board's frame. Every hoop shares the one plugin: the
//     box is in the mesh's own space, so it needs no uniform and no per-hoop state.
//   · DESKTOP / TV: a glass pane where the slab was — the Physics Arena's glass (arenaCourt GLASS: 16 % of the light, roughness 0.04,
//     the slab's own pale tint), see-through, reflecting the venue capture where the rig took one. One plane per hoop, one draw.
//   · PHONE (the knob at 2): no pane — no new mesh, no new draw. The glass is a screen-door instead: 3 pixels in 16 of the slab keep a
//     glass tint (a 4×4 ordered dither), the rest show what is behind. At a phone's 2–3 device pixels per CSS pixel the pattern is
//     below what the eye resolves; the rim stays opaque in front of it.
//
// The rim's readability is the gameplay rule: the square's bottom line sits on the ring's height behind the rim, so the orange ring
// keeps a white line behind its back half, and the rim's plate stays. The court probe measures the rim against what is behind it,
// on and off, in the same frozen frame (scripts/probes/art-courts/court-shots.mjs).
//
// The shadow map draws the scan with its own depth shader, so the board still throws its (solid) shadow: a finding, left as is.

import { Color3, MaterialPluginBase, Mesh, MeshBuilder, PBRMaterial, RegisterClass, ShaderLanguage } from '@babylonjs/core';
import type { AbstractMesh, BaseTexture, Material, Nullable, Scene, TransformNode } from '@babylonjs/core';

/** The Physics Arena's glass (arena/arenaCourt.ts GLASS), copied so the court bundle does not pull the arena in; a test holds them equal. */
export const PANE_GLASS = Object.freeze({ alpha: 0.16, roughness: 0.04, emissive: 0.03 });
/** The board's slab in the scan's own units (hoop.glb, measured: scripts/probes/art-courts, lane notes in docs/FEEL-PANEL.md). */
export const BOARD_SLAB = Object.freeze({ x0: -1.084, x1: 1.084, y0: 2.678, y1: 3.95, z0: 0.02, z1: 0.145 });
/** The scan's own edge kept round the glass as its frame (scan units). */
export const FRAME = 0.06;
/** The paint on the glass, scan units (a real board's 2 in border and its 24 × 18 in square at 2 in lines, ÷ the scan's 1.034 scale),
 *  the square's bottom line on the ring's height (the scan's ring centre: 2.95). */
export const BOARD_LINES = Object.freeze({ border: 0.048, squareW: 0.571, squareH: 0.435, line: 0.048, squareY0: 2.95 });
/** The plate the rim is bolted to: kept opaque (scan units: |x| under this, below the square). */
export const RIM_PLATE = Object.freeze({ halfW: 0.16, yTop: 2.94 });
/** Phone screen-door: the share of the slab's pixels that keep the glass tint (a 4×4 ordered dither: 3 of 16). */
export const DITHER_KEEP = 0.1875;
/** The paint's colour and the phone glass pixels' tint (linear). */
export const PAINT_RGB = [0.95, 0.95, 0.95] as const;
/** The paint's own lift (emissive, linear): a painted line on glass catches the light and reads as bright as the scan's printed white
 *  did (first frames: albedo alone read grey against the scan's own border). New look number. */
export const PAINT_GLOW = 0.16;
export const DITHER_TINT_RGB = [0.62, 0.72, 0.78] as const;

export type BoardPart = 'outside' | 'frame' | 'plate' | 'paint' | 'glass';

/** Pure: what the cut makes of a point of the scan (its own coordinates). The GLSL below is this function, line for line. */
export function boardPart(x: number, y: number, z: number): BoardPart {
  const S = BOARD_SLAB;
  if (x < S.x0 || x > S.x1 || y < S.y0 || y > S.y1 || z < S.z0 || z > S.z1) return 'outside';
  const ix0 = S.x0 + FRAME, ix1 = S.x1 - FRAME, iy0 = S.y0 + FRAME, iy1 = S.y1 - FRAME;
  if (x < ix0 || x > ix1 || y < iy0 || y > iy1) return 'frame';
  if (Math.abs(x) < RIM_PLATE.halfW && y < RIM_PLATE.yTop) return 'plate';
  const L = BOARD_LINES;
  const border = x < ix0 + L.border || x > ix1 - L.border || y < iy0 + L.border || y > iy1 - L.border;
  const hw = L.squareW / 2, sy1 = L.squareY0 + L.squareH;
  const inSq = Math.abs(x) <= hw && y >= L.squareY0 && y <= sy1;
  const sqLine = inSq && (Math.abs(x) >= hw - L.line || y <= L.squareY0 + L.line || y >= sy1 - L.line);
  return border || sqLine ? 'paint' : 'glass';
}

const f = (v: number): string => (Number.isInteger(v) ? `${v}.0` : String(v));

/** The fragment test, generated from the same numbers as boardPart. artMark: 0 untouched, 1 phone glass pixel, 2 paint. */
export function glassCutGlsl(): string {
  const S = BOARD_SLAB, L = BOARD_LINES;
  const ix0 = S.x0 + FRAME, ix1 = S.x1 - FRAME, iy0 = S.y0 + FRAME, iy1 = S.y1 - FRAME;
  return `
    float artMark = 0.0;
    #ifdef ART_GLASS_CUT
    {
      vec3 ap = vArtLocal;
      if (ap.x > ${f(ix0)} && ap.x < ${f(ix1)} && ap.y > ${f(iy0)} && ap.y < ${f(iy1)} && ap.z > ${f(S.z0)} && ap.z < ${f(S.z1)}
          && !(abs(ap.x) < ${f(RIM_PLATE.halfW)} && ap.y < ${f(RIM_PLATE.yTop)})) {
        bool border = ap.x < ${f(ix0 + L.border)} || ap.x > ${f(ix1 - L.border)} || ap.y < ${f(iy0 + L.border)} || ap.y > ${f(iy1 - L.border)};
        bool inSq = abs(ap.x) <= ${f(L.squareW / 2)} && ap.y >= ${f(L.squareY0)} && ap.y <= ${f(L.squareY0 + L.squareH)};
        bool sqLine = inSq && (abs(ap.x) >= ${f(L.squareW / 2 - L.line)} || ap.y <= ${f(L.squareY0 + L.line)} || ap.y >= ${f(L.squareY0 + L.squareH - L.line)});
        if (border || sqLine) { artMark = 2.0; }
        else {
          #ifdef ART_GLASS_DITHER
            vec2 ab = floor(gl_FragCoord.xy);
            vec2 ah = floor(ab * 0.5);
            float b2a = fract(ab.x * 0.5 + ab.y * ab.y * 0.75);
            float b2b = fract(ah.x * 0.5 + ah.y * ah.y * 0.75);
            if (b2b * 0.25 + b2a >= ${f(DITHER_KEEP)}) discard;
            artMark = 1.0;
          #else
            discard;
          #endif
        }
      }
    }
    #endif
  `;
}

/** Pure: the 4×4 ordered-dither value the GLSL computes for a pixel (0 ≤ v < 1); a pixel keeps the tint below DITHER_KEEP. */
export function bayer4(px: number, py: number): number {
  const fr = (v: number): number => v - Math.floor(v);
  const ax = Math.floor(px), ay = Math.floor(py), hx = Math.floor(ax * 0.5), hy = Math.floor(ay * 0.5);
  return fr(hx * 0.5 + hy * hy * 0.75) * 0.25 + fr(ax * 0.5 + ay * ay * 0.75);
}

const PLUGIN = 'FELArtGlassCut';
export class GlassCutPlugin extends MaterialPluginBase {
  private on = false;
  private dither = false;
  constructor(material: Material) { super(material, PLUGIN, 280, { ART_GLASS_CUT: false, ART_GLASS_DITHER: false }); }
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  get phoneDither(): boolean { return this.dither; }
  set phoneDither(v: boolean) { if (this.dither === v) return; this.dither = v; this.markAllDefinesAsDirty(); }
  getClassName(): string { return 'GlassCutPlugin'; }
  copyTo(plugin: MaterialPluginBase): void { super.copyTo(plugin); if (plugin instanceof GlassCutPlugin) { plugin.phoneDither = this.dither; plugin.isEnabled = this.on; } }   // the copy is glass too
  isCompatible(): boolean { return true; }
  prepareDefines(defines: Record<string, unknown>): void { defines.ART_GLASS_CUT = this.on; defines.ART_GLASS_DITHER = this.on && this.dither; }
  getCustomCode(shaderType: string, shaderLanguage?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderLanguage === ShaderLanguage.WGSL) return null;   // WebGPU trial: the board stays the scan's (no cut)
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: `#ifdef ART_GLASS_CUT\nvarying vec3 vArtLocal;\n#endif\n`,
        CUSTOM_VERTEX_MAIN_END: `#ifdef ART_GLASS_CUT\nvArtLocal = positionUpdated;\n#endif\n`,
      };
    }
    const P = PAINT_RGB, T = DITHER_TINT_RGB;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef ART_GLASS_CUT\nvarying vec3 vArtLocal;\n#endif\n`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: glassCutGlsl(),
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #ifdef ART_GLASS_CUT
        if (artMark > 1.5) finalEmissive += vec3(${f(PAINT_GLOW)});
        #endif
      `,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
        #ifdef ART_GLASS_CUT
        if (artMark > 1.5) surfaceAlbedo = vec3(${f(P[0])}, ${f(P[1])}, ${f(P[2])});
        else if (artMark > 0.5) surfaceAlbedo = vec3(${f(T[0])}, ${f(T[1])}, ${f(T[2])});
        #endif
      `,
    };
  }
}

RegisterClass('BABYLON.GlassCutPlugin', GlassCutPlugin);   // Material.clone builds plugins by this name: without it a made shot (HoopJuice copies the hoop's materials) threw and stopped the frame loop

export function glassCutOf(mat: Material): GlassCutPlugin {
  return (mat.pluginManager?.getPlugin(PLUGIN) as GlassCutPlugin | null) ?? new GlassCutPlugin(mat);
}

/** The pane's material: the Physics Arena's glass (arenaCourt.ts glassMaterial: the same tint, light share, gloss). */
export function glassPaneMaterial(scene: Scene): PBRMaterial {
  const m = new PBRMaterial('hoops_glass_mat', scene);
  m.albedoColor = Color3.FromHexString('#d8f3ff');
  m.emissiveColor = Color3.FromHexString('#d8f3ff').scale(PANE_GLASS.emissive);
  m.metallic = 0; m.roughness = PANE_GLASS.roughness;
  m.alpha = PANE_GLASS.alpha; m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  m.backFaceCulling = false;   // seen from behind as well
  return m;
}

/** The scan's hoop meshes under the venue (dressHoop names its copies `meshy_hoop_<n>_…`). */
export function isHoopScanMesh(m: { name: string; material?: unknown }): boolean { return /^meshy_hoop_\d+_/.test(m.name) && !!m.material; }

export interface GlassBackboardHandle {
  /** Hoops glazed so far. */
  readonly hoops: number;
  /** Runtime switch for the same-frame A/B (the knob's off is the scan exactly as before: the plugin off, the panes hidden). */
  setEnabled(on: boolean): void;
  /** The pane's share of the light (the probes' same-frame sweep of the glass's density; the shipped value is PANE_GLASS.alpha). */
  setPaneAlpha(a: number): void;
  /** Point the panes at the venue capture once the rig has one (desktop / TV). */
  setReflection(tex: BaseTexture | null): void;
  dispose(): void;
}

/**
 * Glaze every scanned hoop board, now and as the scans land (dressHoop is asynchronous). `pane`: a glass plane per hoop (desktop /
 * TV); otherwise the phone's screen-door.
 */
export function mountGlassBackboard(scene: Scene, opts: { pane: boolean }): GlassBackboardHandle {
  const plugins = new Set<GlassCutPlugin>();
  const panes: Mesh[] = [];
  const done = new WeakSet<AbstractMesh>();
  let paneMat: PBRMaterial | null = null;
  let on = true;
  let refl: BaseTexture | null = null;
  const S = BOARD_SLAB;
  const glaze = (m: AbstractMesh): void => {
    if (done.has(m) || !isHoopScanMesh(m) || !m.material) return;
    done.add(m);
    const pl = glassCutOf(m.material);
    pl.phoneDither = !opts.pane;
    pl.isEnabled = on;
    plugins.add(pl);
    if (opts.pane) {
      paneMat ??= glassPaneMaterial(scene);
      if (refl) paneMat.reflectionTexture = refl;
      const w = S.x1 - S.x0 - 2 * FRAME, h = S.y1 - S.y0 - 2 * FRAME;
      const p = MeshBuilder.CreatePlane(`hoops_glass_${panes.length}`, { width: w, height: h, sideOrientation: Mesh.DOUBLESIDE }, scene);
      p.material = paneMat; p.isPickable = false; p.receiveShadows = false;
      p.parent = m as unknown as TransformNode;   // the scan mesh carries the scan's own space (dressHoop scales and slides its root)
      p.position.set(0, (S.y0 + S.y1) / 2, 0.10);
      p.setEnabled(on);
      panes.push(p);
    }
  };
  for (const m of scene.meshes) glaze(m);
  const added = scene.onNewMeshAddedObservable.add((m) => { scene.onBeforeRenderObservable.addOnce(() => { if (!m.isDisposed()) glaze(m); }); });
  console.info(`[FEL-ART] glass backboard: ${plugins.size ? 'glazed' : 'waiting for the hoop scan'} (${opts.pane ? 'pane' : 'phone screen-door'})`);
  return {
    get hoops() { return panes.length || plugins.size; },
    setEnabled(v: boolean) { on = v; for (const pl of plugins) pl.isEnabled = v; for (const p of panes) p.setEnabled(v); },
    setPaneAlpha(a: number) { if (paneMat) paneMat.alpha = a; },
    setReflection(tex: BaseTexture | null) { refl = tex; if (paneMat) paneMat.reflectionTexture = tex; },
    dispose() {
      scene.onNewMeshAddedObservable.remove(added);
      for (const pl of plugins) pl.isEnabled = false;
      for (const p of panes) p.dispose();
      paneMat?.dispose();
    },
  };
}
