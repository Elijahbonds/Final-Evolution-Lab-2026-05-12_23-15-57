/**
 * ENV · SCALE, DRAWN (lane/env-scale, 2026-12-15; the plan and its reasons: ./envScalePlan.ts). Babylon. VIEW ONLY: nothing here is a
 * piece, a collider, a sight line or a trigger, and no mode's logic reads it.
 *
 * Mounted once per load by the light rig (LightRig.captureVenue, beside the bake), loaded on demand (./envScaleMount.ts) only in the
 * three worlds and only when a switch reaches the tier. Each part is built only when its knob reaches the tier; 0 builds nothing.
 *
 *   horizon    `sky_envs_horizon`: one mesh, every layer of the world's silhouettes, vertex-coloured; it rides with the eye like the sky
 *              (infiniteDistance) inside the sky's own radius, so it stands in front of the sky and behind everything nearer. The air
 *              between is baked into its colours and the world's haze colour (its fog, read every frame) is laid over its foot.
 *              Stonerise: shown as the camera crosses into World 1 (the art lane's own blend, stoneriseWeight), never over the hub.
 *   foliage    `grass_envs`: one blade cluster drawn as GPU thin instances (one draw). A small vertex plugin thins the far tufts by
 *              distance (each tuft kept while its own hash is under the plan's keep curve; a dropped one collapses to a point: no
 *              pixel) and sways the blades by their height. It casts nothing (the rig's foliage rule) and receives the sun's shadow.
 *   decals     `fel_decal_envs_marks` (cracks and leaves, matte, vertex-coloured) and, on desktop and TV, `fel_decal_envs_puddles`
 *              (wet, glossy, soft-edged); a phone draws its puddles as dark wet patches in the marks' own draw. No texture, no
 *              letters, no brand.
 *   lod        the world's small still scenery gets an engine LOD level to nothing at the distance where it covers LOD.propPx pixels.
 *   occlusion  the world's big still scenery asks the GPU whether it is hidden (occlusion queries, optimistic).
 *
 * THE SAME-FRAME A/B: on a probe's run (dev, or an agent run on a loopback host) `window.__FEL_ENV_SCALE__.live` (setAll / set /
 * state) shows or hides each part in the same frozen frame; off puts back exactly what was there (scripts/probes/env-scale/rig.mts).
 */

import {
  AbstractMesh, Color3, MaterialPluginBase, Matrix, Mesh, PBRMaterial, Quaternion, StandardMaterial, Vector3, VertexData,
  type Material, type Observer, type Scene, type UniformBuffer,
} from '@babylonjs/core';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { stoneriseWeight } from '../adventure/world/art/stonerisePlan';
import { buildWorld1 } from '../adventure/world/ch1/world1';
import type { StoryWorldSpec } from '../adventure/world/story/spec';
import { NOT_SCENERY_RE, bakeWorldFor } from './artBakePlan';
import { sceneModeId } from './lookPolicy';
import {
  ENV_PARTS, HORIZON, HORIZON_STEP, LOD, decalSpots, horizonGeometry, envWorldOf, foliageSpots, propDropDistance, type Decal, type EnvPart, type EnvWorld,
} from './envScalePlan';
import { envKnob, envReaches } from './envScaleKnobs';

export interface EnvScale {
  readonly world: EnvWorld;
  /** The parts built on this tier. */
  readonly parts: readonly EnvPart[];
  /** Probe: one part (or all) on or off in the same frame. */
  set(part: EnvPart, on: boolean): void;
  setAll(on: boolean): void;
  state(): Record<string, unknown>;
  dispose(): void;
}

interface Part { on: boolean; set(on: boolean): void; info(): Record<string, unknown>; dispose(): void }

/** Our own meshes' names (never scenery to the LOD, the occlusion or the bake). */
export const ENV_MESH_RE = /^(sky_envs_|grass_envs|fel_decal_envs_)/;

// ── the shader plugins ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** ShaderLanguage.WGSL (1). quality pass 27: both plugins below hand Babylon GLSL; on a WGSL (WebGPU) material they hand it nothing. */
const WGSL = 1;

/** The grass: far tufts thinned by distance (each by its own hash), the blades swayed by their height above the tuft's root. */
class GrassPlugin extends MaterialPluginBase {
  eye = new Vector3(); t = 0; full = 26; gone = 60; sway = 0.12;
  constructor(material: Material) { super(material, 'EnvsGrass', 205, {}, true, true); }
  getClassName(): string { return 'EnvsGrassPlugin'; }
  isCompatible(): boolean { return true; }
  getUniforms() {
    return { ubo: [{ name: 'envsEye', size: 3, type: 'vec3' }, { name: 'envsT', size: 1, type: 'float' }, { name: 'envsLod', size: 2, type: 'vec2' }, { name: 'envsSway', size: 1, type: 'float' }] };
  }
  bindForSubMesh(ubo: UniformBuffer): void {
    ubo.updateFloat3('envsEye', this.eye.x, this.eye.y, this.eye.z); ubo.updateFloat('envsT', this.t);
    ubo.updateFloat2('envsLod', this.full, this.gone); ubo.updateFloat('envsSway', this.sway);
  }
  getCustomCode(shaderType: string, shaderLanguage?: number): Record<string, string> | null {
    if (shaderType !== 'vertex' || shaderLanguage === WGSL) return null;   // quality pass 27: GLSL only; a WGSL material gets no code (still grass, no sway or thinning)
    return {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `{
        vec3 envsO = finalWorld[3].xyz;
        float envsD = distance(envsO.xz, envsEye.xz);
        float envsU = clamp((envsD - envsLod.x) / max(0.001, envsLod.y - envsLod.x), 0.0, 1.0);
        float envsKeep = 1.0 - envsU * envsU * (3.0 - 2.0 * envsU);
        float envsH = fract(sin(dot(envsO.xz, vec2(12.9898, 78.233))) * 43758.5453);
        float envsY = max(0.0, worldPos.y - envsO.y);
        float envsP = envsO.x * 0.37 + envsO.z * 0.23;
        float envsS = sin(envsT * 1.55 + envsP) * 0.75 + sin(envsT * 3.1 + envsP * 1.7) * 0.25;
        worldPos.xz += vec2(0.8, 0.6) * envsS * envsSway * envsY;
        worldPos.xyz = envsH < envsKeep ? worldPos.xyz : envsO;
      }`,
    };
  }
}

/** The horizon: the world's haze laid over each vertex by its own share (the colour's alpha: 1 at the foot). */
class HazePlugin extends MaterialPluginBase {
  haze = new Color3(0.8, 0.85, 0.9);
  constructor(material: Material) { super(material, 'EnvsHaze', 205, {}, true, true); }
  getClassName(): string { return 'EnvsHazePlugin'; }
  isCompatible(): boolean { return true; }
  getUniforms() { return { ubo: [{ name: 'envsHaze', size: 3, type: 'vec3' }] }; }
  bindForSubMesh(ubo: UniformBuffer): void { ubo.updateFloat3('envsHaze', this.haze.r, this.haze.g, this.haze.b); }
  getCustomCode(shaderType: string, shaderLanguage?: number): Record<string, string> | null {
    if (shaderType !== 'fragment' || shaderLanguage === WGSL) return null;   // quality pass 27: GLSL only; a WGSL material gets no code (the ring without the haze)
    return { CUSTOM_FRAGMENT_BEFORE_FOG: '#ifdef VERTEXCOLOR\n color.rgb = mix(color.rgb, envsHaze, clamp(vColor.a, 0.0, 1.0));\n#endif' };
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
function rand(seed: number): () => number { let t = (seed >>> 0) || 1; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

/** Each world's grass (root, tip) and decal colours (sRGB). New look numbers, `assumption:`: Venice's dune grass pale olive and straw;
 *  Stonerise's moss green under its calmed grass tint; the Sanctuary's lawn a fresh green. */
const PALETTE: Record<EnvWorld, { root: string; tip: string; tip2: string; crack: string; leaves: string[]; wet: string }> = {
  venice: { root: '#5d6640', tip: '#b9b27a', tip2: '#9aa064', crack: '#8c867c', leaves: ['#8a6a3e', '#a6844c', '#6e5a36', '#b59a62'], wet: '#4a4a48' },
  stonerise: { root: '#3f5232', tip: '#9fb27a', tip2: '#7d9a5a', crack: '#6e6659', leaves: ['#8d5a2b', '#b07a32', '#6f4d2a', '#a7963f'], wet: '#4d4a44' },
  sanctuary: { root: '#2f5a2a', tip: '#8fc261', tip2: '#6faa4a', crack: '#6f6a5f', leaves: ['#b8733a', '#d39a3a', '#8e5a2e', '#c8b048'], wet: '#3e4a40' },
};

// ── the parts ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The skies that write depth (a far wall the ring must stand in front of): their centre and radius, read each frame (the story moves
 *  the harness's dome with the camera; the Venice hub's stands round the origin; an infinite-distance sky rides with the eye). */
interface SkyWall { mesh: AbstractMesh; r: number }
function skyWalls(scene: Scene): SkyWall[] {
  const out: SkyWall[] = [];
  for (const m of scene.meshes) {
    if (!m.infiniteDistance && !/(sky|dome)/i.test(m.name)) continue;
    if (ENV_MESH_RE.test(m.name) || !m.material || m.material.disableDepthWrite) continue;
    // the dome's own radius: its box's half-width (its bounding SPHERE is the box's half-diagonal, √3 too big for a sphere: the first
    // rig run put the ring outside the hub's dome, where the dome hid it)
    const e = m.getBoundingInfo().boundingBox.extendSize;
    const r = Math.min(e.x * Math.abs(m.scaling.x), e.z * Math.abs(m.scaling.z));
    if (r > 40) out.push({ mesh: m, r });
  }
  return out;
}

/** Pure: how far from `o` along the horizontal unit direction (dx, dz) the inside of a sphere (centre c, radius r) is (Infinity if
 *  `o` is outside it). */
export function insideSphereDist(ox: number, oy: number, oz: number, dx: number, dz: number, cx: number, cy: number, cz: number, r: number): number {
  const px = ox - cx, py = oy - cy, pz = oz - cz;
  const b = px * dx + pz * dz, c = px * px + py * py + pz * pz - r * r;
  if (c > 0) return Infinity;
  return -b + Math.sqrt(b * b - c);
}

function buildHorizon(scene: Scene, world: EnvWorld, tier: string): Part {
  const g = horizonGeometryFor(world, tier);
  const n = g.positions.length / 3;
  // each vertex's direction on the ground and its rise per metre (the unit ring: |xz| = the layer's share, y = tan(angle) × share)
  const dir = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = g.positions[i * 3], y = g.positions[i * 3 + 1], z = g.positions[i * 3 + 2], l = Math.hypot(x, z) || 1;
    dir[i * 3] = x / l; dir[i * 3 + 1] = y / l; dir[i * 3 + 2] = z / l;
  }
  const share = new Float32Array(n); for (let i = 0; i < n; i++) share[i] = Math.hypot(g.positions[i * 3], g.positions[i * 3 + 2]);
  const pos = new Float32Array(n * 3);
  const mesh = new Mesh('sky_envs_horizon', scene);
  const vd = new VertexData();
  vd.positions = Array.from(g.positions); vd.indices = g.indices; vd.colors = g.colors;
  const nor: number[] = []; for (let i = 0; i < n; i++) nor.push(0, 1, 0);
  vd.normals = nor;
  vd.applyToMesh(mesh, true);
  const mat = new StandardMaterial('sky_envs_horizon_m', scene);
  mat.disableLighting = true; mat.diffuseColor = Color3.White(); mat.emissiveColor = Color3.Black(); mat.specularColor = Color3.Black();
  mat.backFaceCulling = false; mat.fogEnabled = false;
  const haze = new HazePlugin(mat);
  mesh.material = mat; mesh.useVertexColors = true; mesh.hasVertexAlpha = false;
  mesh.isPickable = false; mesh.applyFog = false; mesh.receiveShadows = false; mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  const fallback = Color3.FromHexString(world === 'venice' ? '#c9d3da' : world === 'stonerise' ? '#c9d8ea' : '#cfdbe2');
  let on = true, walls = skyWalls(scene), lastKey = '', rMin = Infinity, rMax = 0, rescan = 0;
  /** The ring stands, in every direction, just inside the nearest sky wall (and the far plane): in front of the sky, behind everything
   *  nearer. It moves with the eye and keeps its angles, so it reads as far land whatever its distance. */
  const place = (): void => {
    const cam = scene.activeCamera;
    if (!cam) return;
    const o = cam.globalPosition;
    if (++rescan > 120) { rescan = 0; walls = skyWalls(scene); }
    const live = walls.filter((w) => !w.mesh.isDisposed() && w.mesh.isEnabled());
    const key = `${o.x.toFixed(1)}|${o.y.toFixed(1)}|${o.z.toFixed(1)}|${live.map((w) => `${w.mesh.absolutePosition.x.toFixed(1)},${w.mesh.absolutePosition.z.toFixed(1)}`).join(';')}`;
    if (key === lastKey) return;
    lastKey = key;
    const far = cam.maxZ > 0 ? cam.maxZ * 0.85 : 1e9;
    rMin = Infinity; rMax = 0;
    for (let i = 0; i < n; i++) {
      const dx = dir[i * 3], dz = dir[i * 3 + 2];
      let r = Math.min(far, 600);
      for (const w of live) {
        const c = w.mesh.infiniteDistance ? o : w.mesh.absolutePosition;
        r = Math.min(r, insideSphereDist(o.x, o.y, o.z, dx, dz, c.x, c.y, c.z, w.r) * 0.94);
      }
      r *= share[i];
      pos[i * 3] = dx * r; pos[i * 3 + 1] = dir[i * 3 + 1] * r; pos[i * 3 + 2] = dz * r;
      if (r < rMin) rMin = r; if (r > rMax) rMax = r;
    }
    mesh.position.copyFrom(o);
    mesh.updateVerticesData('position', pos as unknown as number[], false, false);
  };
  const obs = scene.onBeforeRenderObservable.add(() => {
    if (!on) return;
    haze.haze.copyFrom(scene.fogMode !== 0 ? scene.fogColor : fallback);
    if (world === 'stonerise') {
      const cam = scene.activeCamera;
      const k = cam ? stoneriseWeight(cam.globalPosition.z) : 1;
      mesh.setEnabled(k > 0.01);
      mat.alpha = k > 0.995 ? 1 : k;
      if (k <= 0.01) return;
    }
    place();
  });
  place();
  return {
    get on() { return on; },
    set(v) { on = v; mesh.setEnabled(v); if (v) { lastKey = ''; place(); } },
    info: () => ({ rMin: Math.round(rMin), rMax: Math.round(rMax), walls: walls.map((w) => `${w.mesh.name}:${Math.round(w.r)}`).join(','), verts: n, tris: g.indices.length / 3 }),
    dispose() { scene.onBeforeRenderObservable.remove(obs); mesh.dispose(); mat.dispose(); },
  };
}

function horizonGeometryFor(world: EnvWorld, tier: string) {
  return horizonGeometry(HORIZON[world], tier === 'mobile' ? HORIZON_STEP.mobile : HORIZON_STEP.desktop);
}


/** One tuft: `blades` tapered blades round the root (local metres; a tuft of scale 1 is ~0.3 m tall), coloured root → tip. */
function tuftGeometry(blades: number, segs: number, world: EnvWorld): VertexData {
  const P = PALETTE[world];
  const root = hexRgb(P.root), tip = hexRgb(P.tip), tip2 = hexRgb(P.tip2);
  const pos: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [];
  const R = rand(7 + blades);
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + R() * 0.8, off = 0.03 + R() * 0.07;
    const ox = Math.cos(a) * off, oz = Math.sin(a) * off;
    const h = 0.2 + R() * 0.17, w = 0.022 + R() * 0.012, lean = 0.05 + R() * 0.09;
    const fx = Math.cos(a + Math.PI / 2), fz = Math.sin(a + Math.PI / 2);   // the blade's face across
    const t2 = R() > 0.5 ? tip : tip2;
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs, ww = w * (1 - u) * (s === segs ? 0 : 1);
      const cx = ox + Math.cos(a) * lean * u * u, cz = oz + Math.sin(a) * lean * u * u, cy = h * u;
      const c = [root[0] + (t2[0] - root[0]) * u, root[1] + (t2[1] - root[1]) * u, root[2] + (t2[2] - root[2]) * u];
      if (s < segs) {
        pos.push(cx - fx * ww, cy, cz - fz * ww, cx + fx * ww, cy, cz + fz * ww);
        col.push(c[0], c[1], c[2], 1, c[0], c[1], c[2], 1); nor.push(0, 1, 0, 0, 1, 0);
      } else { pos.push(cx, cy, cz); col.push(c[0], c[1], c[2], 1); nor.push(0, 1, 0); }
    }
    for (let s = 0; s < segs; s++) {
      const a0 = base + s * 2;
      if (s < segs - 1) idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3);
      else idx.push(a0, a0 + 2, a0 + 1);
    }
  }
  const vd = new VertexData(); vd.positions = pos; vd.colors = col; vd.normals = nor; vd.indices = idx;
  return vd;
}

function buildFoliage(scene: Scene, world: EnvWorld, tier: string, w1: StoryWorldSpec | null): Part {
  const phone = tier === 'mobile';
  const spots = foliageSpots(world, tier, w1);
  const mesh = new Mesh('grass_envs', scene);
  tuftGeometry(phone ? 4 : 6, phone ? 2 : 3, world).applyToMesh(mesh);
  const mat = new StandardMaterial('grass_envs_m', scene);
  mat.diffuseColor = Color3.White(); mat.specularColor = Color3.Black(); mat.backFaceCulling = false;
  // a floor under the light, times the tuft's own colour: this material gets no image light, so in shadow the PBR ground stays
  // mid-green while bare tufts went near black (dark specks on the far hills on the frozen frame, 2026-12-15). assumption: 0.22
  mat.emissiveColor = new Color3(0.22, 0.22, 0.22);
  const plug = new GrassPlugin(mat);
  const t = phone ? 'mobile' : 'desktop';
  plug.full = LOD.grassFull[t]; plug.gone = LOD.grassGone[t];
  mesh.material = mat; mesh.useVertexColors = true; mesh.isPickable = false;
  const buf = new Float32Array(spots.length * 16);
  const M = new Matrix(), q = new Quaternion(), sc = new Vector3(), p = new Vector3();
  spots.forEach((s, i) => {
    Quaternion.RotationYawPitchRollToRef(s.yaw, 0, 0, q);
    Matrix.ComposeToRef(sc.set(s.s, s.s * (0.85 + 0.3 * ((i * 0.618) % 1)), s.s), q, p.set(s.x, s.y, s.z), M);
    M.copyToArray(buf, i * 16);
  });
  mesh.thinInstanceSetBuffer('matrix', buf, 16, true);
  mesh.thinInstanceRefreshBoundingInfo(false);
  mesh.freezeWorldMatrix();
  let on = true, clock = 0;
  const obs = scene.onBeforeRenderObservable.add(() => {
    if (!on) return;
    const cam = scene.activeCamera;
    if (cam) plug.eye.copyFrom(cam.globalPosition);
    if (scene.animationsEnabled) clock += scene.getEngine().getDeltaTime() / 1000;
    plug.t = clock;
  });
  return {
    get on() { return on; },
    set(v) { on = v; mesh.setEnabled(v); },
    info: () => ({ tufts: spots.length, trisPerTuft: (mesh.getTotalIndices() / 3) }),
    dispose() { scene.onBeforeRenderObservable.remove(obs); mesh.dispose(); mat.dispose(); },
  };
}

/** The decals' geometry: cracks and leaves (and a phone's puddles as dark wet patches) in one buffer; desktop's puddles in another. */
function decalGeometry(decals: Decal[], world: EnvWorld, wetInMarks: boolean): { marks: VertexData; puddles: VertexData | null } {
  const P = PALETTE[world];
  const crack = hexRgb(P.crack), wet = hexRgb(P.wet);
  const m = { pos: [] as number[], col: [] as number[], idx: [] as number[] };
  const w = { pos: [] as number[], col: [] as number[], idx: [] as number[] };
  const quad = (o: typeof m, a: number[], b: number[], c: number[], d: number[], ca: number[], cb: number[] = ca) => {
    const k = o.pos.length / 3;
    o.pos.push(...a, ...b, ...c, ...d); o.col.push(...ca, ...ca, ...cb, ...cb); o.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  };
  const disc = (o: typeof m, d: Decal, rgb: number[], aIn: number, aOut: number) => {
    const R = rand(d.seed), n = 18, k = o.pos.length / 3;
    o.pos.push(d.x, d.y, d.z); o.col.push(rgb[0], rgb[1], rgb[2], aIn);
    const rs: number[] = []; for (let i = 0; i < n; i++) rs.push(0.65 + 0.45 * R());
    for (let i = 0; i < n; i++) {
      const a = d.yaw + (i / n) * Math.PI * 2, r = d.size * 0.5 * (rs[i] * 0.6 + rs[(i + 1) % n] * 0.2 + rs[(i + n - 1) % n] * 0.2);
      o.pos.push(d.x + Math.cos(a) * r * 1.25, d.y, d.z + Math.sin(a) * r * 0.85); o.col.push(rgb[0], rgb[1], rgb[2], aOut);
    }
    for (let i = 0; i < n; i++) o.idx.push(k, k + 1 + ((i + 1) % n), k + 1 + i);
  };
  for (const d of decals) {
    const R = rand(d.seed);
    if (d.kind === 'crack') {
      // a wandering line with a branch or two, tapering, dark
      // hairline: 6–9 mm at the widest, tapering to 2 mm (a wider strip read as a black snake on the frozen frame, 2026-12-15)
      const lines: Array<{ x: number; z: number; a: number; len: number; w: number }> = [{ x: d.x, z: d.z, a: d.yaw, len: d.size, w: 0.006 + 0.003 * R() }];
      if (R() > 0.4) lines.push({ x: d.x, z: d.z, a: d.yaw + 1.6 + R() * 1.2, len: d.size * (0.3 + 0.3 * R()), w: 0.004 });
      for (const L of lines) {
        const segs = 6;
        let x = L.x, z = L.z, a = L.a;
        for (let s = 0; s < segs; s++) {
          const step = L.len / segs, w0 = L.w * (1 - s / segs) + 0.002, w1 = L.w * (1 - (s + 1) / segs) + 0.002;
          a += (R() - 0.5) * 0.9;
          const x1 = x + Math.cos(a) * step, z1 = z + Math.sin(a) * step;
          const nx = -Math.sin(a), nz = Math.cos(a);
          quad(m, [x - nx * w0, d.y, z - nz * w0], [x + nx * w0, d.y, z + nz * w0], [x1 - nx * w1, d.y, z1 - nz * w1], [x1 + nx * w1, d.y, z1 + nz * w1], [crack[0], crack[1], crack[2], 1]);
          x = x1; z = z1;
        }
      }
    } else if (d.kind === 'leaf') {
      const c = hexRgb(P.leaves[Math.floor(R() * P.leaves.length)]);
      const L = d.size, W = L * (0.35 + 0.2 * R()), ca = Math.cos(d.yaw), sa = Math.sin(d.yaw);
      const at = (u: number, v: number) => [d.x + ca * u - sa * v, d.y + 0.002 * R(), d.z + sa * u + ca * v];
      const k = m.pos.length / 3;
      // a leaf: stem end, two shoulders, the tip (a kite), a touch lighter at the tip
      m.pos.push(...at(-L / 2, 0), ...at(-L * 0.05, -W / 2), ...at(-L * 0.05, W / 2), ...at(L / 2, 0));
      const hi = c.map((v) => Math.min(1, v * 1.12));
      m.col.push(c[0], c[1], c[2], 1, c[0], c[1], c[2], 1, c[0], c[1], c[2], 1, hi[0], hi[1], hi[2], 1);
      m.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    } else if (wetInMarks) disc(m, d, wet, 1, 1);
    else disc(w, d, [0.045, 0.05, 0.055], 0.82, 0);
  }
  const toVd = (o: typeof m): VertexData => {
    const vd = new VertexData(); vd.positions = o.pos; vd.colors = o.col; vd.indices = o.idx;
    const nor: number[] = []; for (let i = 0; i < o.pos.length / 3; i++) nor.push(0, 1, 0);
    vd.normals = nor; return vd;
  };
  return { marks: toVd(m), puddles: w.pos.length ? toVd(w) : null };
}

function buildDecals(scene: Scene, world: EnvWorld, tier: string, w1: StoryWorldSpec | null): Part {
  const phone = tier === 'mobile';
  const decals = decalSpots(world, tier, w1);
  const g = decalGeometry(decals, world, phone);
  const marks = new Mesh('fel_decal_envs_marks', scene);
  g.marks.applyToMesh(marks);
  const mm = new StandardMaterial('fel_decal_envs_marks_m', scene);
  mm.diffuseColor = Color3.White(); mm.specularColor = new Color3(0.04, 0.04, 0.04); mm.zOffset = -2; mm.backFaceCulling = false;
  marks.material = mm; marks.useVertexColors = true; marks.hasVertexAlpha = false; marks.isPickable = false; marks.receiveShadows = true;
  marks.freezeWorldMatrix();
  const owned: Array<{ dispose(): void }> = [marks, mm];
  let puddles: Mesh | null = null;
  if (g.puddles) {
    puddles = new Mesh('fel_decal_envs_puddles', scene);
    g.puddles.applyToMesh(puddles);
    const pm = new PBRMaterial('fel_decal_envs_puddles_m', scene);
    pm.albedoColor = Color3.White(); pm.metallic = 0; pm.roughness = 0.06; pm.zOffset = -3; pm.backFaceCulling = false;
    pm.environmentIntensity = 1; pm.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    puddles.material = pm; puddles.useVertexColors = true; puddles.hasVertexAlpha = true; puddles.isPickable = false; puddles.receiveShadows = true;
    puddles.freezeWorldMatrix();
    owned.push(puddles, pm);
  }
  let on = true;
  const count = (k: string) => decals.filter((d) => d.kind === k).length;
  return {
    get on() { return on; },
    set(v) { on = v; marks.setEnabled(v); puddles?.setEnabled(v); },
    info: () => ({ cracks: count('crack'), leaves: count('leaf'), puddles: count('puddle'), glossy: !!puddles, tris: (marks.getTotalIndices() + (puddles?.getTotalIndices() ?? 0)) / 3 }),
    dispose() { for (const o of owned) o.dispose(); },
  };
}

/** The world's own still scenery (never a body, an effect, a sky, the sea, or one of ours): the bake's rule for what is scenery. */
function sceneryOf(scene: Scene): AbstractMesh[] {
  const spec = bakeWorldFor(sceneModeId(scene));
  const out: AbstractMesh[] = [];
  for (const m of scene.meshes) {
    if (m.skeleton || (m as AbstractMesh & { bakedVertexAnimationManager?: unknown }).bakedVertexAnimationManager) continue;
    if (ENV_MESH_RE.test(m.name) || NOT_SCENERY_RE.test(m.name) || m.infiniteDistance) continue;
    if (spec && (spec.skipRe.test(m.name) || (spec.keepRe && !spec.keepRe.test(m.name)))) continue;
    if (m.getClassName() !== 'Mesh' || !m.isEnabled() || m.getTotalVertices() === 0) continue;
    if ((m as Mesh).thinInstanceCount > 0 || (m as Mesh).hasInstances) continue;
    out.push(m);
  }
  return out;
}

/** The distance (m) past which the scene's fog leaves under 2 % of a thing (Infinity without fog). */
export function fogHides(scene: Scene): number {
  const k = Math.log(50);   // −ln(0.02)
  if (scene.fogMode === 2 && scene.fogDensity > 0) return Math.sqrt(k) / scene.fogDensity;   // EXP2
  if (scene.fogMode === 1 && scene.fogDensity > 0) return k / scene.fogDensity;              // EXP
  if (scene.fogMode === 3 && scene.fogEnd > 0) return scene.fogEnd;                          // LINEAR
  return Infinity;
}

function buildLod(scene: Scene): Part {
  const applied = new Map<Mesh, number>();
  let on = true, scans = 0;
  const scan = () => {
    const cam = scene.activeCamera;
    if (!cam || !on) return;
    const h = scene.getEngine().getRenderHeight(), fov = (cam as { fov?: number }).fov ?? 0.8;
    for (const m of sceneryOf(scene)) {
      const mesh = m as Mesh;
      if (applied.has(mesh) || mesh.hasLODLevels || (mesh as Mesh & { getLODLevels?: () => unknown[] }).getLODLevels?.().length) continue;
      const r = mesh.getBoundingInfo().boundingSphere.radiusWorld;
      if (!(r > 0.05) || r > LOD.propMaxR) continue;
      // past where it covers LOD.propPx pixels, or where the air hides 98 % of it (the scene's own fog), whichever is nearer
      const d = Math.min(propDropDistance(r, h, fov), fogHides(scene));
      mesh.addLODLevel(d, null);
      applied.set(mesh, d);
    }
  };
  // the deferred scenery lands after the load: look again every 2 s for the first 40 s
  const timer = setInterval(() => { if (++scans > 20 || scene.isDisposed) clearInterval(timer); else scan(); }, 2000);
  scan();
  const undo = () => { for (const m of applied.keys()) { try { m.removeLODLevel(null as unknown as Mesh); } catch { /* gone */ } } applied.clear(); };
  return {
    get on() { return on; },
    set(v) { on = v; if (v) scan(); else undo(); },
    info: () => ({ props: applied.size, minDropM: applied.size ? Math.round(Math.min(...applied.values())) : null }),
    dispose() { clearInterval(timer); undo(); },
  };
}

function buildOcclusion(scene: Scene): Part {
  const applied = new Set<AbstractMesh>();
  let on = true, scans = 0;
  const scan = () => {
    if (!on) return;
    for (const m of sceneryOf(scene)) {
      if (applied.has(m) || m.occlusionType !== AbstractMesh.OCCLUSION_TYPE_NONE) continue;
      const r = m.getBoundingInfo().boundingSphere.radiusWorld;
      if (r < LOD.occluderMinR || r > 60) continue;
      m.occlusionType = AbstractMesh.OCCLUSION_TYPE_OPTIMISTIC;
      m.occlusionQueryAlgorithmType = AbstractMesh.OCCLUSION_ALGORITHM_TYPE_CONSERVATIVE;
      m.occlusionRetryCount = -1;
      applied.add(m);
    }
  };
  const timer = setInterval(() => { if (++scans > 20 || scene.isDisposed) clearInterval(timer); else scan(); }, 2000);
  scan();
  const undo = () => { for (const m of applied) { try { m.occlusionType = AbstractMesh.OCCLUSION_TYPE_NONE; m.isOccluded = false; } catch { /* gone */ } } applied.clear(); };
  return {
    get on() { return on; },
    set(v) { on = v; if (v) scan(); else undo(); },
    info: () => ({ meshes: applied.size, hidden: [...applied].filter((m) => m.isOccluded).length }),
    dispose() { clearInterval(timer); undo(); },
  };
}

// ── the mount ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

interface Hook { live: EnvScale | null }
function publishHook(live: EnvScale | null): void {
  if (typeof window === 'undefined' || !devOrAgentHooks()) return;
  (window as unknown as { __FEL_ENV_SCALE__?: Hook }).__FEL_ENV_SCALE__ = { live };
}

/** Mount the world's parts for this tier (null: not one of the three worlds, or no switch reaches the tier). */
export function mountEnvScale(scene: Scene, tier: string): EnvScale | null {
  const world = envWorldOf(sceneModeId(scene));
  const want = world ? ENV_PARTS.filter((p) => envReaches(envKnob(p), tier)) : [];
  // Stonerise lives in the story only (the Adventure's sandbox has no World 1)
  const story = (scene.metadata as { adventure?: { face?: string } } | null)?.adventure?.face === 'story';
  if (!world || !want.length || (world === 'stonerise' && !story)) { publishHook(null); return null; }
  const w1 = world === 'stonerise' ? buildWorld1() : null;
  const parts = new Map<EnvPart, Part>();
  for (const p of want) {
    try {
      const built = p === 'horizon' ? buildHorizon(scene, world, tier) : p === 'foliage' ? buildFoliage(scene, world, tier, w1)
        : p === 'decals' ? buildDecals(scene, world, tier, w1) : p === 'lod' ? buildLod(scene) : buildOcclusion(scene);
      parts.set(p, built);
    } catch (e) { console.warn(`[FEL-ENV-SCALE] ${p} not built: ${(e as Error).message}`); }
  }
  console.info(`[FEL-ENV-SCALE] ${world} (${tier}): ${[...parts.keys()].join(', ') || 'nothing'}`);
  const h: EnvScale = {
    world,
    parts: [...parts.keys()],
    set(part, on) { parts.get(part)?.set(on); },
    setAll(on) { for (const p of parts.values()) p.set(on); },
    state() { const o: Record<string, unknown> = { world, tier }; for (const [k, p] of parts) o[k] = { on: p.on, ...p.info() }; return o; },
    dispose() { for (const p of parts.values()) { try { p.dispose(); } catch { /* scene gone */ } } parts.clear(); publishHook(null); },
  };
  publishHook(h);
  return h;
}

