/**
 * #27 Cohesive skies, distance haze, and procedural palms
 * (behind `look.p5SkyHaze`, default 0).
 * Q-1: matches real `prop_palm_<x>_<z>` TransformNodes (plus legacy stub names).
 * Q-2: builds procedural gradient sky dome (`p5_sky_dome`) for uncovered modes.
 * Q-6 & N-2: removes DojoSkyBandPlugin, restores `applyFog`, restores hidden palms, and disposes materials.
 */
import { Color3, MaterialPluginBase, Matrix, Mesh, Scene, StandardMaterial, VertexData } from '@babylonjs/core';
import type { AbstractMesh, Material, TransformNode } from '@babylonjs/core';
import { glslOnlyBlocked } from '../core/webgpuRoute/glslGuard';
import { feel } from '@/lib/feel-panel/feel';
import type { VenueMood } from './moods';
import { felLookFirstWave, sceneModeId } from './lookPolicy';
import { oneLookOn } from './oneLook';
import { phase5Allowed } from './phase5Guard';

export const P5_SKY_HAZE = 0;

export function p5SkyHazeOn(modeId: string | null | undefined): boolean {
  if (!phase5Allowed(modeId)) return false;
  try {
    return feel('look.p5SkyHaze', P5_SKY_HAZE) >= 0.5;
  } catch {
    return P5_SKY_HAZE >= 0.5;
  }
}

export const PHASE5_HAZE_TABLE: Partial<Record<VenueMood, { color: string; density: number }>> = {
  goldenHour: { color: '#e8b98c', density: 0.0028 },
  daylight: { color: '#c8dceb', density: 0.0022 },
  dojoWarm: { color: '#d8b691', density: 0.0024 },
  nightGame: { color: '#1a2334', density: 0.0032 },
  alpine: { color: '#c6d8ea', density: 0.0025 },
  overcast: { color: '#b4c0ca', density: 0.0030 },
  dusk: { color: '#9e8270', density: 0.0029 },
  indoorArena: { color: '#242b38', density: 0.0018 },
};

const SKY_GRADIENT_BY_MOOD: Record<VenueMood, { horizon: string; zenith: string }> = {
  goldenHour: { horizon: '#f3be87', zenith: '#4a76a8' },
  daylight: { horizon: '#d6eaf8', zenith: '#4e89c4' },
  dojoWarm: { horizon: '#ebd0ac', zenith: '#6e84a3' },
  nightGame: { horizon: '#24314a', zenith: '#0b1020' },
  alpine: { horizon: '#d8e7f4', zenith: '#3c73ad' },
  overcast: { horizon: '#c2ccd4', zenith: '#7d8a96' },
  dusk: { horizon: '#c48ea6', zenith: '#2c365a' },
  indoorArena: { horizon: '#2d3646', zenith: '#141923' },
};

class DojoSkyBandPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, 'Phase5DojoSkyBand', 210);
    this._enable(true);
  }
  override getClassName(): string {
    return 'Phase5DojoSkyBand';
  }
  override getCustomCode(shaderType: string, shaderLanguage?: number): { [pointName: string]: string } | null {
    if (shaderLanguage === 1) return null;   // no WGSL twin yet: no code, so a WGSL material still compiles (webgpuRoute)
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_MAIN_END: `
        float p5Band = smoothstep(0.05, 0.35, vPositionW.y / max(1.0, length(vPositionW)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.86, 0.72, 0.56), (1.0 - p5Band) * 0.22);
      `,
    };
  }
}

function buildUncoveredSkyDome(scene: Scene, mood: VenueMood): Mesh {
  const { horizon, zenith } = SKY_GRADIENT_BY_MOOD[mood] ?? SKY_GRADIENT_BY_MOOD.daylight;
  const hCol = Color3.FromHexString(horizon);
  const zCol = Color3.FromHexString(zenith);
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const R = 160;
  const RINGS = 6;
  const SEGS = 16;

  for (let r = 0; r <= RINGS; r++) {
    const phi = (r / RINGS) * (Math.PI * 0.5);
    const y = Math.sin(phi) * R;
    const rad = Math.cos(phi) * R;
    const t = Math.sin(phi);
    const cr = hCol.r + (zCol.r - hCol.r) * t;
    const cg = hCol.g + (zCol.g - hCol.g) * t;
    const cb = hCol.b + (zCol.b - hCol.b) * t;
    for (let s = 0; s <= SEGS; s++) {
      const th = (s / SEGS) * Math.PI * 2;
      const x = Math.cos(th) * rad;
      const z = Math.sin(th) * rad;
      positions.push(x, y, z);
      normals.push(-Math.cos(th), -Math.sin(phi), -Math.sin(th));
      colors.push(cr, cg, cb, 1);
    }
  }
  const stride = SEGS + 1;
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SEGS; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const dome = new Mesh('p5_sky_dome', scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(dome);
  const mat = new StandardMaterial('p5_sky_dome_mat', scene);
  mat.disableLighting = true;
  mat.emissiveColor = Color3.White();
  mat.backFaceCulling = false;
  mat.fogEnabled = false;
  dome.material = mat;
  dome.isPickable = false;
  dome.receiveShadows = false;
  return dome;
}

function buildProceduralPalmMaster(scene: Scene): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const trunkCol = Color3.FromHexString('#7a5b3e');
  const frondCol = Color3.FromHexString('#3f7a44');

  // Curved segmented trunk (5 rings, 6 sides)
  const SIDES = 6;
  const RINGS = 5;
  for (let r = 0; r <= RINGS; r++) {
    const t = r / RINGS;
    const y = t * 6.2;
    const bendX = Math.sin(t * Math.PI * 0.65) * 0.45;
    const rad = 0.22 * (1 - t * 0.55);
    for (let s = 0; s < SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2;
      positions.push(bendX + Math.cos(a) * rad, y, Math.sin(a) * rad);
      normals.push(Math.cos(a), 0.1, Math.sin(a));
      colors.push(trunkCol.r, trunkCol.g, trunkCol.b, 1);
    }
  }
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SIDES; s++) {
      const n = (s + 1) % SIDES;
      const a = r * SIDES + s;
      const b = r * SIDES + n;
      const c = (r + 1) * SIDES + s;
      const d = (r + 1) * SIDES + n;
      indices.push(a, b, d, a, d, c);
    }
  }

  // 6 radiating fronds at crown
  const crownX = Math.sin(Math.PI * 0.65) * 0.45;
  const crownY = 6.15;
  for (let f = 0; f < 6; f++) {
    const a = (f / 6) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const px = -dz * 0.35;
    const pz = dx * 0.35;
    const base = positions.length / 3;
    positions.push(
      crownX, crownY, 0,
      crownX + dx * 1.1 + px, crownY + 0.35, dz * 1.1 + pz,
      crownX + dx * 2.4, crownY - 0.55, dz * 2.4,
      crownX + dx * 1.1 - px, crownY + 0.35, dz * 1.1 - pz,
    );
    for (let k = 0; k < 4; k++) {
      normals.push(0, 1, 0);
      colors.push(frondCol.r, frondCol.g, frondCol.b, 1);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const mesh = new Mesh('p5_palms', scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  const mat = new StandardMaterial('p5_palms_mat', scene);
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.isPickable = false;
  return mesh;
}

const KNOWN_SKY_DOME_NAMES: ReadonlySet<string> = new Set([
  'bk_dome',
  'nexus_sky',
  'fel_sky',
  'sky_dome',
  'skydome',
]);

function isKnownSkyDomeName(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (KNOWN_SKY_DOME_NAMES.has(n)) return true;
  for (const k of KNOWN_SKY_DOME_NAMES) {
    if (n.startsWith(k + '_') || n.startsWith(k + '-')) return true;
  }
  return false;
}

function isPalmStubName(name: string): boolean {
  const n = name.toLowerCase();
  return (
    n.startsWith('prop_palm_') ||
    n.startsWith('stub_palm') ||
    n.startsWith('palm_stub') ||
    n.startsWith('nexus_palm_stub')
  );
}

export interface Phase5SkyHazeHandle {
  readonly dojoPluginAttached: boolean;
  readonly skyDome: Mesh | null;
  readonly fogApplied: boolean;
  readonly palmsMesh: Mesh | null;
  readonly replacedPalmCount: number;
  dispose(): void;
}

export function mountPhase5SkyHaze(scene: Scene, mood: VenueMood): Phase5SkyHazeHandle | null {
  const modeId = sceneModeId(scene);
  if (!p5SkyHazeOn(modeId)) return null;

  let dojoPluginAttached = false;
  const attachedPlugins: Array<{ mat: Material; plugin: DojoSkyBandPlugin }> = [];
  const savedApplyFog: Array<{ mat: StandardMaterial; prev: boolean }> = [];

  for (const m of scene.meshes) {
    const meta = (m.metadata ?? {}) as Record<string, unknown>;
    if (meta.felBake === 'dojo' && m.material && !glslOnlyBlocked(scene, 'the dojo sky band')) {
      const plugin = new DojoSkyBandPlugin(m.material);
      attachedPlugins.push({ mat: m.material, plugin });
      dojoPluginAttached = true;
    }
    if (isKnownSkyDomeName(m.name) || meta.felBake === 'dojo') {
      const std = m.material as StandardMaterial | null;
      if (std && typeof std.fogEnabled === 'boolean') {
        savedApplyFog.push({ mat: std, prev: std.fogEnabled });
        std.fogEnabled = false;
      }
    }
  }

  // R3-Q-2 & R3-N-1: In uncovered modes (outside one-look, felLookFirstWave & no dojo sky plugin),
  // mount p5_sky_dome and cleanly hide only known sky dome names (never loc_orbit_dome), restoring on dispose.
  let skyDome: Mesh | null = null;
  const hiddenSkyMeshes: AbstractMesh[] = [];
  if (!oneLookOn(modeId) && !felLookFirstWave(modeId) && !dojoPluginAttached) {
    for (const m of scene.meshes) {
      if (m.isEnabled() && isKnownSkyDomeName(m.name)) {
        m.setEnabled(false);
        hiddenSkyMeshes.push(m);
      }
    }
    skyDome = buildUncoveredSkyDome(scene, mood);
  }

  // Distance haze: apply EXP2 only when scene has no fog yet
  let fogApplied = false;
  const prevFogMode = scene.fogMode;
  const prevFogDensity = scene.fogDensity;
  const prevFogColor = scene.fogColor ? scene.fogColor.clone() : null;
  const haze = PHASE5_HAZE_TABLE[mood];
  if (scene.fogMode === Scene.FOGMODE_NONE && haze) {
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = haze.density;
    scene.fogColor = Color3.FromHexString(haze.color);
    fogApplied = true;
  }

  // Q-1: Match real `prop_palm_<x>_<z>` TransformNodes AND legacy stub meshes, skipping disabled nodes
  const hiddenNodes: Array<TransformNode | AbstractMesh> = [];
  const palmPositions: Array<{ x: number; y: number; z: number }> = [];
  const seen = new Set<unknown>();

  for (const tn of scene.transformNodes) {
    if (!tn.isEnabled()) continue;
    const meta = (tn.metadata ?? {}) as Record<string, unknown>;
    if (!isPalmStubName(tn.name) && !meta.felPalmStub) continue;
    seen.add(tn);
    tn.computeWorldMatrix(true);
    const p = tn.getAbsolutePosition();
    palmPositions.push({ x: p.x, y: p.y, z: p.z });
    tn.setEnabled(false);
    hiddenNodes.push(tn);
  }
  for (const m of scene.meshes) {
    if (!m.isEnabled() || seen.has(m)) continue;
    if (m.parent && seen.has(m.parent)) continue;
    const meta = (m.metadata ?? {}) as Record<string, unknown>;
    if (!isPalmStubName(m.name) && !meta.felPalmStub) continue;
    seen.add(m);
    m.computeWorldMatrix(true);
    const p = m.getAbsolutePosition();
    palmPositions.push({ x: p.x, y: p.y, z: p.z });
    m.setEnabled(false);
    hiddenNodes.push(m);
  }

  let palmsMesh: Mesh | null = null;
  if (palmPositions.length > 0) {
    palmsMesh = buildProceduralPalmMaster(scene);
    const buf = new Float32Array(palmPositions.length * 16);
    palmPositions.forEach((p, idx) => {
      Matrix.Translation(p.x, p.y, p.z).copyToArray(buf, idx * 16);
    });
    palmsMesh.thinInstanceSetBuffer('matrix', buf, 16, true);
  }

  return {
    dojoPluginAttached,
    skyDome,
    fogApplied,
    palmsMesh,
    replacedPalmCount: palmPositions.length,
    dispose() {
      for (const { mat, plugin } of attachedPlugins) {
        (plugin as unknown as { _enable(v: boolean): void })._enable(false);
        const pm = mat.pluginManager as unknown as { _plugins?: unknown[] } | null | undefined;
        if (pm && Array.isArray(pm._plugins)) {
          const idx = pm._plugins.indexOf(plugin);
          if (idx >= 0) pm._plugins.splice(idx, 1);
        }
      }
      for (const { mat, prev } of savedApplyFog) {
        mat.fogEnabled = prev;
      }
      if (skyDome && !skyDome.isDisposed()) skyDome.dispose(false, true);
      for (const sm of hiddenSkyMeshes) {
        if (!sm.isDisposed()) sm.setEnabled(true);
      }
      if (fogApplied) {
        scene.fogMode = prevFogMode;
        scene.fogDensity = prevFogDensity;
        if (prevFogColor) scene.fogColor = prevFogColor;
      }
      if (palmsMesh && !palmsMesh.isDisposed()) palmsMesh.dispose(false, true);
      for (const n of hiddenNodes) {
        if (!n.isDisposed()) n.setEnabled(true);
      }
    },
  };
}
