/**
 * #28 Court and floor materials (behind `look.p5CourtSurfaces`, default 0).
 * Q-3: preserves r1 dojo plank/graffiti/PBR roughness contracts AND attaches world-position
 * `Phase5SurfaceGrainPlugin` on unbumped materials + wires `paintPhase5DojoFloor`/`paintPhase5DojoWall`
 * into `lib/babylon/combat/arenaPaint.ts`.
 */
import { MaterialPluginBase, PBRMaterial } from '@babylonjs/core';
import type { Material, Scene, StandardMaterial } from '@babylonjs/core';
import { glslOnlyBlocked } from '../core/webgpuRoute/glslGuard';
import { feel } from '@/lib/feel-panel/feel';
import type { QualityTier } from '../scene/QualityTier';
import { sceneModeId } from '../scene/lookPolicy';
import { phase5Allowed } from '../scene/phase5Guard';

export const P5_COURT_SURFACES = 0;
export const DOJO_PLANK_WIDTH_M = 0.12;

export function p5CourtSurfacesOn(modeId: string | null | undefined): boolean {
  if (!phase5Allowed(modeId)) return false;
  try {
    return feel('look.p5CourtSurfaces', P5_COURT_SURFACES) >= 0.5;
  } catch {
    return P5_COURT_SURFACES >= 0.5;
  }
}

export interface SurfaceSpec {
  readonly kind: 'asphalt' | 'hardwood' | 'tatami' | 'stone' | 'turf' | 'steel';
  readonly tileM: number;
  readonly bumpLevel: number;
  readonly roughness: number;
}

export const PHASE5_SURFACE_TABLE: Readonly<Record<SurfaceSpec['kind'], SurfaceSpec>> = {
  asphalt: { kind: 'asphalt', tileM: 3.0, bumpLevel: 0.45, roughness: 0.88 },
  hardwood: { kind: 'hardwood', tileM: 2.0, bumpLevel: 0.35, roughness: 0.38 },
  tatami: { kind: 'tatami', tileM: 1.8, bumpLevel: 0.40, roughness: 0.78 },
  stone: { kind: 'stone', tileM: 2.5, bumpLevel: 0.50, roughness: 0.82 },
  turf: { kind: 'turf', tileM: 2.0, bumpLevel: 0.35, roughness: 0.90 },
  steel: { kind: 'steel', tileM: 2.0, bumpLevel: 0.40, roughness: 0.46 },
};

export function pickSurfaceKind(name: string): SurfaceSpec['kind'] | null {
  const n = name.toLowerCase();
  if (n.includes('dojo') || n.includes('tatami')) return 'tatami';
  if (n.includes('asphalt') || n.includes('street') || n.includes('blacktop')) return 'asphalt';
  if (n.includes('hardwood') || n.includes('court') || n.includes('floor') || n.includes('ground')) return 'hardwood';
  if (n.includes('stone') || n.includes('plaza') || n.includes('wall')) return 'stone';
  if (n.includes('turf') || n.includes('grass') || n.includes('field')) return 'turf';
  if (n.includes('steel') || n.includes('foundry') || n.includes('cage')) return 'steel';
  return null;
}

class Phase5SurfaceGrainPlugin extends MaterialPluginBase {
  readonly tileM: number;
  readonly bumpLevel: number;
  constructor(material: Material, tileM: number, bumpLevel: number) {
    super(material, 'Phase5SurfaceGrain', 205);
    this.tileM = tileM;
    this.bumpLevel = bumpLevel;
    this._enable(true);
  }
  override getClassName(): string {
    return 'Phase5SurfaceGrain';
  }
  override getCustomCode(shaderType: string, shaderLanguage?: number): { [pointName: string]: string } | null {
    if (shaderLanguage === 1) return null;   // no WGSL twin yet: no code, so a WGSL material still compiles (webgpuRoute)
    if (shaderType !== 'fragment') return null;
    const invTile = (1 / Math.max(0.25, this.tileM)).toFixed(4);
    const amp = (this.bumpLevel * 0.08).toFixed(4);
    return {
      CUSTOM_FRAGMENT_MAIN_END: `
        vec2 p5Uv = vPositionW.xz * ${invTile};
        float p5Grain = fract(sin(dot(floor(p5Uv * 12.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        gl_FragColor.rgb = clamp(gl_FragColor.rgb + vec3(p5Grain * ${amp}), 0.0, 1.0);
      `,
    };
  }
}

export interface DojoFloorPaintResult {
  readonly plankCount: number;
  readonly plankWidthM: number;
}

export function paintPhase5DojoFloor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  worldW = 12,
  _worldH = 12,
): DojoFloorPaintResult {
  const plankCount = Math.max(1, Math.round(worldW / DOJO_PLANK_WIDTH_M));
  const plankWidthM = worldW / plankCount;
  const pxStep = w / plankCount;
  ctx.fillStyle = 'rgba(136, 98, 62, 0.14)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(58, 40, 24, 0.24)';
  ctx.lineWidth = 1;
  for (let i = 0; i < plankCount; i++) {
    const x = i * pxStep;
    ctx.strokeRect(x, 0, pxStep, h);
  }
  return { plankCount, plankWidthM };
}

export function paintPhase5DojoWall(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  ctx.fillStyle = 'rgba(54, 36, 22, 0.45)';
  const postW = Math.max(6, Math.round(w * 0.035));
  const beamH = Math.max(8, Math.round(h * 0.055));
  ctx.fillRect(0, 0, w, beamH);
  for (let i = 0; i < 4; i++) {
    const x = Math.round((i / 3) * (w - postW));
    ctx.fillRect(x, 0, postW, h);
  }
}

export interface GraffitiBBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface GraffitiStroke {
  readonly color: string;
  readonly bbox: GraffitiBBox;
  readonly angle: number;
}

export function bboxOverlapRatio(a: GraffitiBBox, b: GraffitiBBox): number {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inter = ix * iy;
  const minArea = Math.max(1e-6, Math.min(a.w * a.h, b.w * b.h));
  return inter / minArea;
}

export function planPhase5GraffitiStrokes(w: number, h: number, seed = 1207): GraffitiStroke[] {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const palette = ['#00E5FF', '#FFD700', '#e86a3a', '#f43f5e'];
  const cols = 4;
  const cellW = w / cols;
  const strokes: GraffitiStroke[] = [];
  for (let i = 0; i < cols; i++) {
    const sw = cellW * (0.55 + rnd() * 0.25);
    const sh = h * (0.28 + rnd() * 0.24);
    const sx = i * cellW + (cellW - sw) * 0.5;
    const sy = h * (0.22 + rnd() * 0.35);
    strokes.push({
      color: palette[i % palette.length],
      bbox: { x: sx, y: sy, w: sw, h: sh },
      angle: (rnd() - 0.5) * 0.24,
    });
  }
  return strokes;
}

export function paintPhase5Graffiti(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed = 1207,
): void {
  const strokes = planPhase5GraffitiStrokes(w, h, seed);
  for (const st of strokes) {
    ctx.fillStyle = st.color;
    ctx.fillRect(st.bbox.x, st.bbox.y, st.bbox.w, st.bbox.h);
  }
}

export interface Phase5SurfaceHandle {
  readonly enhancedCount: number;
  readonly plugins: readonly Phase5SurfaceGrainPlugin[];
  dispose(): void;
}

export function mountPhase5CourtSurfaces(scene: Scene, _tier?: QualityTier): Phase5SurfaceHandle | null {
  const modeId = sceneModeId(scene);
  if (!p5CourtSurfacesOn(modeId)) return null;
  if (glslOnlyBlocked(scene, 'the court surface grain')) return null;

  const touched: Array<{
    mat: Material;
    prevRoughness?: number;
    prevSpec?: number;
    plugin: Phase5SurfaceGrainPlugin;
  }> = [];

  for (const mat of scene.materials) {
    const kind = pickSurfaceKind(mat.name);
    if (!kind) continue;
    const anyMat = mat as unknown as {
      bumpTexture?: unknown;
      detailMap?: { isEnabled?: boolean };
      roughness?: number;
      specularPower?: number;
    };
    if (anyMat.bumpTexture || anyMat.detailMap?.isEnabled) continue;
    const spec = PHASE5_SURFACE_TABLE[kind];
    let prevRoughness: number | undefined;
    let prevSpec: number | undefined;
    if (mat instanceof PBRMaterial) {
      prevRoughness = mat.roughness ?? 0.5;
      mat.roughness = spec.roughness;
    } else if (typeof (mat as StandardMaterial).specularPower === 'number') {
      prevSpec = (mat as StandardMaterial).specularPower;
      (mat as StandardMaterial).specularPower = Math.max(24, Math.min(96, Math.round(64 * (1 - spec.bumpLevel * 0.3))));
    }
    const plugin = new Phase5SurfaceGrainPlugin(mat, spec.tileM, spec.bumpLevel);
    touched.push({ mat, prevRoughness, prevSpec, plugin });
  }

  return {
    enhancedCount: touched.length,
    plugins: touched.map((t) => t.plugin),
    dispose() {
      for (const { mat, prevRoughness, prevSpec, plugin } of touched) {
        if (mat instanceof PBRMaterial && prevRoughness !== undefined) mat.roughness = prevRoughness;
        if (prevSpec !== undefined) (mat as StandardMaterial).specularPower = prevSpec;
        (plugin as unknown as { _enable(v: boolean): void })._enable(false);
        const pm = mat.pluginManager as unknown as { _plugins?: unknown[] } | null | undefined;
        if (pm && Array.isArray(pm._plugins)) {
          const idx = pm._plugins.indexOf(plugin);
          if (idx >= 0) pm._plugins.splice(idx, 1);
        }
      }
    },
  };
}
