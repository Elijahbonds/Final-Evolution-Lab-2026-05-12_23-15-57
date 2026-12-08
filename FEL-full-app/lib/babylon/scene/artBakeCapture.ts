/**
 * ART · BAKE — the capture (lane/env-bake). Runs ONLY in the offline bake (scripts/art/bake-light.mts drives the real scene on the rig
 * and calls it through window.__FEL_ART_BAKE__.capture); the game never loads this file (./artBake.ts imports it on demand, behind the
 * dev / agent-run gate).
 *
 * It renders the world's still scenery straight down into two height fields (every still thing, and the ground layer alone), and
 * takes each area's reflection picture (the venue capture's own rule, VenueReflection.probeCaptures: scenery only, from chest height),
 * prefiltered here (GGX) and packed as a Babylon .env. The tracing and the files are the Node script's.
 */

import {
  Camera, Color4, Constants, CreateEnvTextureAsync, FreeCamera, HDRFiltering, ReflectionProbe, RenderTargetTexture, ShaderMaterial, Texture, Vector3,
} from '@babylonjs/core';
import type { AbstractMesh, Material, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { PROBE_HEIGHT, probeCaptures } from './VenueReflection';
import { NOT_SCENERY_RE, isGroundShape, touchesRect, type BakeWorldSpec, type Rect } from './artBakePlan';

/** Materials that are never solid cover: fronds, grass and flowers on cards, water, glass. (A low-poly crown is solid: a tree's shade;
 *  leaves on alpha-tested cards are caught by the cut-out rule.) */
const SEE_THROUGH_RE = /frond|grass|tuft|flower|reed|water|glass|sea|ocean|surf|swash|cloud|sky/i;

export interface SceneryRow { name: string; cls: string; mat: string; matCls: string; rough: number | null; metal: number | null; size: [number, number, number]; min: [number, number, number]; still: boolean; why: string; ground: boolean; inst: number }

function bounds(m: AbstractMesh): { min: Vector3; max: Vector3 } {
  m.computeWorldMatrix(true);
  const b = m.getBoundingInfo().boundingBox;
  return { min: b.minimumWorld.clone(), max: b.maximumWorld.clone() };
}

/** Pure-ish: is this mesh still scenery the map should be traced from? (and why not) */
export function stillScenery(m: AbstractMesh, spec: BakeWorldSpec): { still: boolean; why: string } {
  if (!m.isEnabled() || !m.isVisible || m.visibility < 0.5) return { still: false, why: 'hidden' };
  if (m.skeleton || m.morphTargetManager) return { still: false, why: 'body' };
  if (NOT_SCENERY_RE.test(m.name)) return { still: false, why: 'effect' };
  if (spec.skipRe.test(m.name)) return { still: false, why: 'world skip' };
  if (spec.keepRe && !spec.keepRe.test(m.name)) return { still: false, why: 'not the world\'s scenery' };
  if (m.billboardMode) return { still: false, why: 'billboard' };
  if (!m.getTotalVertices()) return { still: false, why: 'empty' };
  const mt = m.material as (Material & { needAlphaBlending?(): boolean; needAlphaTesting?(): boolean }) | null;
  if (!mt) return { still: false, why: 'no material' };
  if (mt.alpha < 0.99 || mt.needAlphaBlending?.()) return { still: false, why: 'see-through' };
  if (mt.needAlphaTesting?.()) return { still: false, why: 'cut-out' };
  if (SEE_THROUGH_RE.test(mt.name) || SEE_THROUGH_RE.test(m.name)) return { still: false, why: 'leaves / water' };
  const b = bounds(m);
  const size = b.max.subtract(b.min);
  if (size.y > 150 || size.x > 1500 || size.z > 1500) return { still: false, why: 'too big (a backdrop)' };
  const hasThin = (m as unknown as { hasThinInstances?: boolean }).hasThinInstances;
  if (!hasThin && !touchesRect(spec.rect, { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z })) return { still: false, why: 'outside' };
  return { still: true, why: '' };
}

export function scanScenery(scene: Scene, spec: BakeWorldSpec): SceneryRow[] {
  return (scene.meshes as AbstractMesh[]).map((m) => {
    const b = bounds(m), size = b.max.subtract(b.min);
    const mt = m.material as (Material & { roughness?: number; metallic?: number }) | null;
    const s = stillScenery(m, spec);
    return {
      name: m.name, cls: m.getClassName(), mat: mt?.name ?? '', matCls: mt?.getClassName() ?? '', rough: typeof mt?.roughness === 'number' ? mt.roughness : null,
      metal: typeof mt?.metallic === 'number' ? mt.metallic : null, size: [size.x, size.y, size.z].map((v) => +v.toFixed(2)) as [number, number, number],
      min: [b.min.x, b.min.y, b.min.z].map((v) => +v.toFixed(2)) as [number, number, number], still: s.still, why: s.why,
      ground: s.still && (spec.groundRe.test(m.name) || (isGroundShape(size) && b.min.y < 1)), inst: (m as unknown as { thinInstanceCount?: number }).thinInstanceCount ?? 0,
    };
  });
}

const H_VERT = `precision highp float;
attribute vec3 position;
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying float vY;
void main(void) {
  #include<instancesVertex>
  vec4 wp = finalWorld * vec4(position, 1.0);
  vY = wp.y;
  gl_Position = viewProjection * wp;
}`;
const H_FRAG = `precision highp float;
varying float vY;
void main(void) { gl_FragColor = vec4(vY + 1000.0, 1.0, 0.0, 1.0); }`;

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 120));

/** Render the meshes straight down over the rect into a float field (the top's height; NaN where nothing is). Row 0 = minZ. */
async function heightField(scene: Scene, meshes: AbstractMesh[], rect: Rect, w: number, h: number): Promise<{ data: Float32Array; covered: number }> {
  const all = scene.meshes as AbstractMesh[];
  let top = -1e9, bot = 1e9;
  for (const m of meshes) { const b = bounds(m); top = Math.max(top, b.max.y); bot = Math.min(bot, b.min.y); }
  const cx = (rect.minX + rect.maxX) / 2, cz = (rect.minZ + rect.maxZ) / 2;
  const cam = new FreeCamera('fel_bake_cam', new Vector3(cx, top + 5, cz), scene, false);
  cam.rotation.set(Math.PI / 2, 0, 0);   // straight down: screen right = +x, screen up = +z
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.orthoLeft = rect.minX - cx; cam.orthoRight = rect.maxX - cx; cam.orthoBottom = rect.minZ - cz; cam.orthoTop = rect.maxZ - cz;
  cam.minZ = 0.05; cam.maxZ = top - bot + 20;
  const mat = new ShaderMaterial('fel_bake_hmat', scene, { vertexSource: H_VERT, fragmentSource: H_FRAG }, { attributes: ['position'], uniforms: ['world', 'viewProjection'] });
  mat.backFaceCulling = false;
  const rtt = new RenderTargetTexture('fel_bake_rt', { width: w, height: h }, scene, false, true, Constants.TEXTURETYPE_FLOAT, false, Texture.NEAREST_SAMPLINGMODE, true);
  rtt.activeCamera = cam;
  rtt.clearColor = new Color4(0, 0, 0, 0);
  rtt.renderList = meshes.slice();
  rtt.setMaterialForRendering(all, mat);   // LOD levels and instances draw through other meshes: every mesh takes the height shader
  rtt.renderParticles = false; rtt.renderSprites = false;
  let out = new Float32Array(w * h), covered = -1;
  for (let k = 0; k < 30; k++) {
    rtt.render(false);
    const px = (await rtt.readPixels()) as Float32Array | null;
    if (!px) { await nextFrame(); continue; }
    let n = 0;
    const d = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { if (px[i * 4 + 1] > 0.5) { d[i] = px[i * 4] - 1000; n++; } else d[i] = NaN; }
    if (n === covered && n > 0) { out = d; break; }   // two renders alike: every shader compiled
    covered = n; out = d;
    await nextFrame();
  }
  rtt.dispose(); mat.dispose(); cam.dispose();
  return { data: out, covered };
}

const b64 = (a: ArrayBufferView | ArrayBuffer): string => {
  const u = a instanceof ArrayBuffer ? new Uint8Array(a) : new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

/** One area's reflection picture: the scenery from chest height, prefiltered, packed as .env (base64). */
async function captureEnv(scene: Scene, at: Vector3, size: number): Promise<{ data: string; meshes: number }> {
  const probe = new ReflectionProbe('fel_bake_probe', size, scene, true, true, true);
  probe.position = at;
  probe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  const list = probe.renderList!;
  for (const m of scene.meshes as AbstractMesh[]) if (probeCaptures(m) && !/^fel_bake/.test(m.name)) list.push(m);
  const cube = probe.cubeTexture;
  // the game loop is stopped while the bake runs (./captureBake): the six faces are drawn here, once
  for (let k = 0; k < 3; k++) { cube.render(false); await nextFrame(); }   // again once every probe material has compiled
  console.info(`[FEL-BAKE] capture: probe faces drawn (${list.length} meshes)`);
  await new HDRFiltering(scene.getEngine(), { quality: Constants.TEXTURE_FILTERING_QUALITY_HIGH }).prefilter(cube);
  console.info('[FEL-BAKE] capture: probe prefiltered');
  const buf = await CreateEnvTextureAsync(cube, { imageType: 'image/png' });
  probe.dispose();
  return { data: b64(buf), meshes: list.length };
}

export interface BakeCaptureResult {
  world: string; tier: string; rect: Rect; res: [number, number];
  top: string; ground: string; coveredTop: number; coveredGround: number;
  meshes: string[]; groundMeshes: string[];
  /** a control: the meshes' own boxes (the script checks the field against them) */
  boxes: Array<{ name: string; min: [number, number, number]; max: [number, number, number]; ground: boolean }>;
  knobs: Record<string, number>;
  probes: Array<{ id: string; x: number; y: number; z: number; size: number; data: string; meshes: number }>;
  glossy: Array<{ name: string; cls: string; rough: number | null; metal: number | null }>;
}

/** The whole capture for one world on this tier. */
export async function captureBake(scene: Scene, spec: BakeWorldSpec, opts: { res?: [number, number]; probeSize?: number; probes?: boolean }): Promise<BakeCaptureResult> {
  const tier = (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' ? 'mobile' : 'desktop';
  // stop the game loop for the bake (a software-GL frame of the whole scene takes seconds and every readback waits behind it)
  const engine = scene.getEngine() as unknown as { _activeRenderLoops: Array<() => void>; stopRenderLoop(): void; runRenderLoop(f: () => void): void };
  const loops = engine._activeRenderLoops.slice();
  engine.stopRenderLoop();
  try { return await captureStill(scene, spec, opts, tier); } finally { for (const f of loops) engine.runRenderLoop(f); }
}

async function captureStill(scene: Scene, spec: BakeWorldSpec, opts: { res?: [number, number]; probeSize?: number; probes?: boolean }, tier: 'desktop' | 'mobile'): Promise<BakeCaptureResult> {
  const [w, h] = opts.res ?? spec.res[tier];
  const still = (scene.meshes as AbstractMesh[]).filter((m) => stillScenery(m, spec).still);
  // a big thin slab low down is a floor whatever its name (a merged row of lamp heads 7 m up is not)
  const isGround = (m: AbstractMesh) => { const b = bounds(m); return spec.groundRe.test(m.name) || (isGroundShape(b.max.subtract(b.min)) && b.min.y < 1); };
  const ground = still.filter(isGround);
  console.info(`[FEL-BAKE] capture: ${still.length} still meshes (${ground.length} ground), ${w}x${h}`);
  const topF = await heightField(scene, still, spec.rect, w, h);
  console.info(`[FEL-BAKE] capture: top field ${topF.covered} texels`);
  const groundF = await heightField(scene, ground, spec.rect, w, h);
  console.info(`[FEL-BAKE] capture: ground field ${groundF.covered} texels`);
  const knobs: Record<string, number> = {};
  for (const id of spec.knobs) knobs[id] = feel(id, FEEL_KNOB_BY_ID.get(id)?.def ?? 0);
  const probes: BakeCaptureResult['probes'] = [];
  if (opts.probes !== false) {
    const size = opts.probeSize ?? (tier === 'mobile' ? 64 : 128);
    for (const p of spec.probes) {
      // the floor under the probe from the ground field (the nearest covered texel), then chest height
      const i = Math.round(((p.x - spec.rect.minX) / (spec.rect.maxX - spec.rect.minX)) * w - 0.5), j = Math.round(((p.z - spec.rect.minZ) / (spec.rect.maxZ - spec.rect.minZ)) * h - 0.5);
      const fl = groundF.data[Math.max(0, Math.min(h - 1, j)) * w + Math.max(0, Math.min(w - 1, i))];
      const y = p.y ?? ((fl === fl ? fl : 0) + PROBE_HEIGHT);
      const env = await captureEnv(scene, new Vector3(p.x, y, p.z), size);
      probes.push({ id: p.id, x: p.x, y, z: p.z, size, ...env });
    }
  }
  const glossy: BakeCaptureResult['glossy'] = [];
  const seen = new Set<Material>();
  for (const m of scene.meshes as AbstractMesh[]) {
    const mt = m.material as (Material & { roughness?: number; metallic?: number }) | null;
    if (!mt || seen.has(mt) || m.skeleton) continue;
    seen.add(mt);
    const r = typeof mt.roughness === 'number' ? mt.roughness : null, me = typeof mt.metallic === 'number' ? mt.metallic : null;
    if (mt.getClassName() === 'PBRMaterial' && ((r ?? 1) <= 0.5 || (me ?? 0) >= 0.5)) glossy.push({ name: mt.name, cls: mt.getClassName(), rough: r, metal: me });
  }
  return {
    world: spec.id, tier, rect: spec.rect, res: [w, h],
    top: b64(topF.data), ground: b64(groundF.data), coveredTop: topF.covered, coveredGround: groundF.covered,
    meshes: [...new Set(still.map((m) => m.name))], groundMeshes: [...new Set(ground.map((m) => m.name))],
    boxes: still.map((m) => { const b = bounds(m); return { name: m.name, min: [b.min.x, b.min.y, b.min.z] as [number, number, number], max: [b.max.x, b.max.y, b.max.z] as [number, number, number], ground: isGround(m) }; }),
    knobs, probes, glossy,
  };
}
