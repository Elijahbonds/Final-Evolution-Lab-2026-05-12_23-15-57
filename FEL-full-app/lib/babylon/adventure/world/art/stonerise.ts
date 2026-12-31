/**
 * STONERISE, DRAWN (lane/env-world1, 2026-12-05; the plan and its reasons are in world/art/stonerisePlan.ts). Babylon. VIEW ONLY:
 * nothing here is a piece, a collider, a sight line or a trigger, and the hub keeps today's look (the mood blends in by the camera's z).
 *
 *   light      the hemisphere, the sun and the air move to Stonerise's (warm stone bounce, a late-morning sun, a horizon haze) as the
 *              camera crosses into World 1, and back over the void on the flight home (stoneriseWeight). The sun's direction is not
 *              touched (the phone's cached shadow map stays baked).
 *   sky        a CC0 photograph of a cumulus morning (Poly Haven) on a dome of its own, the haze and a pale cloud-sea blue below the
 *              horizon (the islands float: there is no ground under them); the harness's dome is put away while it covers it.
 *   cloud sea  a drifting layer of cloud far below the decks (one draw), fogged into the haze at distance.
 *   surfaces   PBR from CC0 Poly Haven sets (KTX2): moss-and-rock grass on the tops, layered cliff rock down the islands' sides and
 *              the run-wall, dry-stone on the cover and the arena walls; a large-scale variation over the grass so 600 m of lane does
 *              not repeat. Desktop/TV: 2048² colour + normal + ORM; phones: 512² colour only.
 *   dressing   a flagstone causeway down every lane and the field, the arena's floor an old court with worn lines and a stone-slab
 *              rim hung off each side wall, tiered stands outside the arena walls, broken columns along the edges, an arch over the
 *              start, lanterns along the way, banners in the field and at the arena's mouth. (Floating rocks were tried from the
 *              nature kit's rocks and read as pale low-poly ghosts through the haze: they wait for the art agent's, docs/ART-BRIEF-WORLD1.md.)
 *              Merged by material: stone (one draw), iron + lantern glow (one draw: an atlas), paving with the court lines (one draw).
 *   life       (art.world1Life) the trees, bushes and grass sway (a vertex shader on the nature kit), banners stir, birds circle over
 *              the drops, the cloud sea drifts; desktop/TV adds light motes (Glints) round the party.
 *   phone      the dressing's World 1 props are merged into a few static meshes by material, its trims folded into the art's own
 *              meshes, the harness's dome put away: the phone pays fewer draws for the whole than it did for the dressing alone.
 *
 * A probe hook, `scene.metadata.felArtWorld1` (setOn / isOn / freeze), renders the same frozen frame with the art and without it.
 */

import {
  Color3, Color4, DynamicTexture, Mesh, MeshBuilder, MaterialPluginBase, Matrix, MultiMaterial, ParticleSystem, PBRMaterial, Quaternion,
  StandardMaterial, Texture, Vector3, VertexBuffer, VertexData,
  type AbstractMesh, type Material, type Scene, type SubMesh, type TargetCamera, type UniformBuffer,
} from '@babylonjs/core';
import type { LightRigHandle } from '../../../scene/LightRig';
import { RIM_RADIUS } from '../../../core/courtDims';
import { useSelfHostedKtx2 } from '../../../core/ktx2Decoder';
import { paintedCopy } from '../../../visual/paintedCopy';
import { boxProjectUVs, splitTopsAndSides, DRESS_MODELS } from '../dress';
import type { StoryWorldSpec } from '../story/spec';
import {
  COURT, DRESS_TILE_M, FLOCKS, STONERISE_MOOD, TILE_M, TINT, pavingOf, solidsOf, stoneriseWeight,
  type Rect,
} from './stonerisePlan';

export const STONERISE_URL = '/art/stonerise/';

export interface StoneriseOpts {
  world: StoryWorldSpec;
  lights: LightRigHandle | null;
  phone: boolean;
  /** art.world1Life on for this tier. */
  life: boolean;
  /** The mode's hook into its shadow generator (take a mesh out). */
  uncast?: (m: AbstractMesh) => void;
  /** Add a caster (desktop: the columns, the arch, the stands). */
  cast?: (m: AbstractMesh) => void;
}

export interface StoneriseArt {
  /** Once a frame: the mood by the camera's z, the sky and the cloud sea with the camera, the life. */
  update(dt: number, camera: TargetCamera): void;
  /** The dressing's props landed (dress.loadProps resolved): sway them, and on a phone fold World 1's into static meshes. */
  propsLanded(): void;
  /** Probe: the art on or off in the same frame (off = World 1 exactly as without it). */
  setOn(on: boolean): void;
  isOn(): boolean;
  /** Probe: hold the art's clock (a frozen frame). */
  freeze(f: boolean): void;
  /** Boxes the camera keeps out of (the stands, the columns, the arch), for the story camera's clear view. */
  readonly camBoxes: ReadonlyArray<{ minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }>;
  dispose(): void;
}

// ── small helpers ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const lin = (hex: string) => Color3.FromHexString(hex).toLinearSpace();
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function lerpColor(out: Color3, a: Color3, b: Color3, t: number): void { out.set(lerp(a.r, b.r, t), lerp(a.g, b.g, t), lerp(a.b, b.b, t)); }

/** A seeded value noise on a canvas (tileable): the grass's large variation, the cloud sea. */
function noiseCanvas(tex: DynamicTexture, size: number, paint: (n: (x: number, y: number) => number, x: number, y: number) => [number, number, number, number]): void {
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  if (!ctx || typeof ctx.createImageData !== 'function') return;
  const grid = (g: number, seed: number) => { const a: number[] = []; for (let i = 0; i < g * g; i++) { const s = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; a.push(s - Math.floor(s)); } return a; };
  const octs = [4, 8, 16, 32].map((g, k) => ({ g, v: grid(g, k + 1), w: 1 / (k + 1.4) }));
  const sm = (t: number) => t * t * (3 - 2 * t);
  const n = (x: number, y: number) => {
    let s = 0, wsum = 0;
    for (const o of octs) {
      const fx = (x / size) * o.g, fy = (y / size) * o.g, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
      const at = (i: number, j: number) => o.v[((j % o.g + o.g) % o.g) * o.g + ((i % o.g + o.g) % o.g)];
      s += o.w * lerp(lerp(at(x0, y0), at(x0 + 1, y0), tx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx), ty); wsum += o.w;
    }
    return s / wsum;
  };
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, a] = paint(n, x, y); const i = (y * size + x) * 4;
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  tex.update(false);
}

// ── the sway (life): a vertex shader plugin on the nature kit's materials ───────────────────────────────────────────────────

class SwayPlugin extends MaterialPluginBase {
  t = 0; amp = 0;
  constructor(material: Material, readonly height: number, readonly base: number) { super(material, 'W1Sway', 210, { FEL_W1_SWAY: false }, true, true); }
  /** Its own mark on the shader: the baked light is added after it, and the engine marks the plugin added last only. Without this a rock was handed a tree's shader, its buffer too small for the
   *  sway, and was not drawn (a phone, 2026-12-30). */
  prepareDefines(d: Record<string, unknown>): void { d.FEL_W1_SWAY = true; }
  getClassName(): string { return 'W1SwayPlugin'; }
  isCompatible(): boolean { return true; }
  getUniforms() { return { ubo: [{ name: 'w1SwayT', size: 1, type: 'float' }, { name: 'w1SwayAmp', size: 1, type: 'float' }, { name: 'w1SwayH', size: 1, type: 'float' }] }; }
  bindForSubMesh(ubo: UniformBuffer): void { ubo.updateFloat('w1SwayT', this.t); ubo.updateFloat('w1SwayAmp', this.amp); ubo.updateFloat('w1SwayH', this.height); }
  getCustomCode(shaderType: string, shaderLanguage?: number): Record<string, string> | null {
    if (shaderType !== 'vertex' || shaderLanguage === 1) return null;   // quality pass 27: GLSL only; 1 = ShaderLanguage.WGSL (WebGPU): no code, the kit stands still
    return {
      // the higher a vertex sits on the model, the further it moves (the trunk's base and a rock's foot stay put)
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `{
        float w1k = clamp(positionUpdated.y / w1SwayH, 0.0, 1.0); w1k *= w1k;
        float w1p = worldPos.x * 0.21 + worldPos.z * 0.17;
        float w1s = sin(w1SwayT * 1.35 + w1p) + 0.45 * sin(w1SwayT * 2.9 + w1p * 1.7);
        worldPos.x += w1s * w1SwayAmp * w1k; worldPos.z += 0.6 * cos(w1SwayT * 1.1 + w1p) * w1SwayAmp * w1k;
        vPositionW = vec3(worldPos);
      }`,
    };
  }
}

// ── the mount ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function mountStonerise(scene: Scene, o: StoneriseOpts): StoneriseArt {
  useSelfHostedKtx2();
  const w = o.world, phone = o.phone;
  let on = false, frozen = false, t = 0, k = 0, disposed = false;
  const owned: { dispose(): void }[] = [];
  const mine: AbstractMesh[] = [];   // every mesh the art adds (disabled when off)
  const swap: Array<{ mesh: AbstractMesh; was: Material | null; now: Material }> = [];
  const hidden: AbstractMesh[] = [];   // the dressing's meshes the art stands in for (enabled again when off)
  const uncast = (m: AbstractMesh) => { try { o.uncast?.(m); } catch { /* no generator */ } };
  const cast = (m: AbstractMesh) => { if (!phone) { try { o.cast?.(m); } catch { /* no generator */ } } };
  const add = <T extends AbstractMesh>(m: T, opts: { castShadow?: boolean } = {}): T => {
    m.isPickable = false; owned.push(m); mine.push(m);
    if (opts.castShadow) cast(m); else uncast(m);
    return m;
  };

  // ── textures and materials ──
  const maps = new Map<string, Texture>();
  const map = (file: string, linear: boolean, u = 1): Texture => {
    const key = `${file}|${u}`;
    let t = maps.get(key);
    if (!t) {
      t = new Texture(`${STONERISE_URL}${file}`, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
      t.gammaSpace = !linear; t.uScale = u; t.vScale = u;
      t.anisotropicFilteringLevel = phone ? 1 : 4;
      t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
      maps.set(key, t); owned.push(t);
    }
    return t;
  };
  // the grass's large variation: a soft 256² value noise in the detail map's red channel (neutral normal and roughness)
  const macro = new DynamicTexture('w1art_macro', 256, scene, true);
  noiseCanvas(macro, 256, (n, x, y) => [Math.round(255 * (0.36 + 0.3 * n(x, y))), 128, 128, 128]);
  macro.wrapU = macro.wrapV = Texture.WRAP_ADDRESSMODE;
  owned.push(macro);

  const pbr = (name: string, set: 'grass' | 'cliff' | 'wall' | 'paving', uvTileM: number, tint: string, extra?: (m: PBRMaterial) => void): PBRMaterial => {
    const m = new PBRMaterial(`w1art_${name}`, scene);
    const u = uvTileM / TILE_M[set];
    m.albedoColor = phone ? lin(tint).scale(PHONE_TINT) : lin(tint);
    m.albedoTexture = map(phone ? `${set}_albedo_512.ktx2` : `${set}_albedo.ktx2`, false, u);
    m.metallic = 0; m.roughness = 0.92;
    if (!phone) {
      m.bumpTexture = map(`${set}_normal.ktx2`, true, u);
      m.invertNormalMapX = true;
      m.metallicTexture = map(`${set}_orm.ktx2`, true, u);
      m.useAmbientOcclusionFromMetallicTextureRed = true; m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true;
      m.metallic = 1; m.roughness = 1;
    }
    m.environmentIntensity = 0.7;
    extra?.(m);
    owned.push(m);
    return m;
  };
  const grassMat = pbr('grass', 'grass', DRESS_TILE_M.top, TINT.grass, (m) => {
    m.detailMap.texture = macro; m.detailMap.isEnabled = true;
    macro.uScale = macro.vScale = DRESS_TILE_M.top / 46;
    m.detailMap.diffuseBlendLevel = 1; m.detailMap.bumpLevel = 0; m.detailMap.roughnessBlendLevel = 0;
  });
  const cliffMat = pbr('cliff', 'cliff', DRESS_TILE_M.stone, TINT.cliff);
  const wallMat = pbr('wall', 'wall', DRESS_TILE_M.stone, TINT.wall);
  const lipMat = pbr('lip', 'cliff', DRESS_TILE_M.stone, TINT.lip);
  const stoneMat = pbr('stone', 'wall', 1, TINT.wall);   // the art's own stone: UVs in world metres

  // ── the world's own meshes restyled (the story view's merged meshes, by name) ──
  const restyle = (name: string, mat: Material, split = false) => {
    const m = scene.getMeshByName(name) as Mesh | null;
    if (!m) return;
    // undressed (story.worldDressed 0): the UVs the dressing would have projected (its own tiles), so the scales above hold
    if (!m.getVerticesData(VertexBuffer.UVKind) || !(m.material?.name ?? '').startsWith('dress_')) {
      boxProjectUVs(m, split ? DRESS_TILE_M.top : DRESS_TILE_M.stone, DRESS_TILE_M.stone);
      if (split && m.subMeshes.length < 2) splitTopsAndSides(m);
    }
    swap.push({ mesh: m, was: m.material, now: mat });
  };
  const groundMM = new MultiMaterial('w1art_ground', scene);
  groundMM.subMaterials.push(grassMat, cliffMat);
  owned.push(groundMM);
  restyle(`story_${w.id}_ground`, groundMM, true);
  restyle(`story_${w.id}_block`, wallMat);
  restyle(`story_${w.id}_wall`, cliffMat);
  const lip = scene.getMeshByName(`dress_${w.id}_lip`);
  if (lip) swap.push({ mesh: lip, was: lip.material, now: lipMat });
  // the coping caps and the rail posts are folded into the art's stone and iron (one draw each saved)
  for (const n of [`dress_${w.id}_cap`, `dress_${w.id}_post`]) { const m = scene.getMeshByName(n); if (m) hidden.push(m); }

  // ── the art's own geometry ──
  const { solids, lanterns, banners } = solidsOf(w);
  const camBoxes: StoneriseArt['camBoxes'][number][] = [];
  const boxAt = (name: string, x: number, y: number, z: number, wx: number, hy: number, dz: number, yaw = 0): Mesh => {
    const b = MeshBuilder.CreateBox(name, { width: wx, height: hy, depth: dz }, scene);
    b.position.set(x, y + hy / 2, z); b.rotation.y = yaw;
    return b;
  };
  // stone: the arch, the columns, the stands, the rims' slabs, the coping caps
  const stone: Mesh[] = [];
  for (const s of solids) {
    if (s.kind === 'arch') {
      stone.push(boxAt('a', s.x, 0, s.z, s.r * 2, s.h, s.r * 2));
      camBoxes.push({ minX: s.x - s.r, maxX: s.x + s.r, minY: 0, maxY: s.h, minZ: s.z - s.r, maxZ: s.z + s.r });
    } else {
      const c = MeshBuilder.CreateCylinder('c', { height: s.h, diameterTop: s.r * 1.7, diameterBottom: s.r * 2.1, tessellation: phone ? 8 : 12 }, scene);
      c.position.set(s.x, s.h / 2, s.z); c.rotation.y = s.yaw; stone.push(c);
      stone.push(boxAt('p', s.x, 0, s.z, s.r * 2.9, 0.42, s.r * 2.9, s.yaw));   // the plinth
      camBoxes.push({ minX: s.x - s.r * 1.5, maxX: s.x + s.r * 1.5, minY: 0, maxY: s.h, minZ: s.z - s.r * 1.5, maxZ: s.z + s.r * 1.5 });
    }
  }
  const arch = solids.filter((s) => s.kind === 'arch');
  if (arch.length === 2) {
    const [a, b] = arch, top = Math.min(a.h, b.h);
    stone.push(boxAt('l', (a.x + b.x) / 2, top - 0.1, a.z, Math.abs(b.x - a.x) + a.r * 2.6, 1.1, a.r * 2.4));
  }
  // the old stands: three tiers outside each arena wall, on a rock footing that goes down into the void
  const arena = w.pieces.find((p) => p.kind === 'flat' && p.maxX - p.minX >= 50);
  if (arena) {
    for (const side of [-1, 1]) {
      const x0 = side * 30;
      const len = arena.maxZ - arena.minZ - 6, cz = (arena.minZ + arena.maxZ) / 2 - 1;
      stone.push(boxAt('f', x0 + side * 3.6, -7, cz, 7.2, 7, len + 2));   // the footing
      for (let k = 0; k < 3; k++) stone.push(boxAt('s', x0 + side * (1.2 + k * 2.2), 0, cz, 2.4, 0.8 + k * 0.85, len));
      camBoxes.push({ minX: Math.min(x0, x0 + side * 7.2), maxX: Math.max(x0, x0 + side * 7.2), minY: -7, maxY: 2.6, minZ: cz - len / 2, maxZ: cz + len / 2 });
      // the rim's stone slab, hung off the wall's inner face
      const bx = side * (COURT.baseX - 0.04);
      stone.push(boxAt('b', bx, COURT.rimY - 0.3, COURT.z, 0.14, 1.15, 1.85));
    }
  }
  // the coping caps the dressing put on each block (folded in here)
  for (const p of w.pieces) if (p.kind === 'block') stone.push(boxAt('k', (p.minX + p.maxX) / 2, p.top - 0.11, (p.minZ + p.maxZ) / 2, p.maxX - p.minX + 0.16, 0.13, p.maxZ - p.minZ + 0.16));
  const stoneMesh = Mesh.MergeMeshes(stone, true, true);
  if (stoneMesh) {
    stoneMesh.name = 'w1art_stone';
    boxProjectUVs(stoneMesh, 1, 1);   // world metres; the material's scale is the wall's own tile
    stoneMesh.material = stoneMat; stoneMesh.receiveShadows = true; stoneMesh.freezeWorldMatrix();
    add(stoneMesh, { castShadow: true });
  }

  // iron + glow: lantern posts and heads, banner poles, the rims and their arms, the rail posts — one mesh, a 4-texel atlas
  const ATLAS = { iron: 0.125, rim: 0.375, glow: 0.625, pole: 0.875 } as const;
  const iron: Mesh[] = [];
  const tagUV = (m: Mesh, u: number) => { const n = m.getTotalVertices(); const uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = u; uv[i * 2 + 1] = 0.5; } m.setVerticesData(VertexBuffer.UVKind, uv); return m; };
  const cyl = (x: number, y0: number, z: number, h: number, d: number, u: number, horizontalX = false) => {
    const c = MeshBuilder.CreateCylinder('i', { height: h, diameter: d, tessellation: 8 }, scene);
    if (horizontalX) { c.rotation.z = Math.PI / 2; c.position.set(x, y0, z); } else c.position.set(x, y0 + h / 2, z);
    iron.push(tagUV(c, u));
  };
  for (const l of lanterns) {
    cyl(l.x, 0, l.z, l.h, 0.1, ATLAS.iron);
    cyl(l.x + 0.25 * Math.sign(-l.x || 1), l.h - 0.05, l.z, 0.55, 0.05, ATLAS.iron, true);
    const head = MeshBuilder.CreateBox('h', { width: 0.26, height: 0.36, depth: 0.26 }, scene);
    head.position.set(l.x + 0.48 * Math.sign(-l.x || 1), l.h - 0.38, l.z); iron.push(tagUV(head, ATLAS.glow));
  }
  for (const b of banners) cyl(b.x, 0, b.z, b.h + 0.3, 0.12, ATLAS.pole);
  if (arena) for (const side of [-1, 1]) {
    const rimX = side * (COURT.baseX - 0.04 - 0.07 - 0.26);
    const rim = MeshBuilder.CreateTorus('r', { diameter: RIM_RADIUS * 2, thickness: 0.028, tessellation: 20 }, scene);
    rim.position.set(rimX, COURT.rimY, COURT.z); iron.push(tagUV(rim, ATLAS.rim));
    cyl(side * (COURT.baseX - 0.12), COURT.rimY - 0.02, COURT.z, 0.2, 0.04, ATLAS.rim, true);
  }
  // the rail posts (folded in from the dressing)
  const posts = scene.getMeshByName(`dress_${w.id}_post`) as Mesh | null;
  if (posts) { const c = posts.clone('i', null, true, false) as Mesh; c.makeGeometryUnique(); c.bakeCurrentTransformIntoVertices(); iron.push(tagUV(c, ATLAS.iron)); }
  const ironMesh = iron.length ? Mesh.MergeMeshes(iron, true, true) : null;
  const atlas = (name: string, px: [string, string, string, string]) => {
    const t = new DynamicTexture(name, { width: 4, height: 1 }, scene, false, Texture.NEAREST_SAMPLINGMODE);
    const g = t.getContext() as unknown as CanvasRenderingContext2D;
    px.forEach((c, i) => { g.fillStyle = c; g.fillRect(i, 0, 1, 1); });
    t.update(false); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; owned.push(t);
    return t;
  };
  if (ironMesh) {
    ironMesh.name = 'w1art_iron';
    const m = new PBRMaterial('w1art_iron_m', scene);
    m.albedoTexture = atlas('w1art_iron_albedo', ['#3a3633', '#c0571f', '#ffe2a8', '#5b4a3a']);
    m.emissiveTexture = atlas('w1art_iron_glow', ['#000000', '#000000', '#ffc46b', '#000000']);
    m.emissiveColor = new Color3(1, 1, 1); m.emissiveIntensity = phone ? 1.4 : 2.2;
    m.metallic = 0.55; m.roughness = 0.55;
    owned.push(m);
    ironMesh.material = m; ironMesh.receiveShadows = !phone; ironMesh.freezeWorldMatrix();
    add(ironMesh, { castShadow: true });
  }

  // paving: the causeways and the arena floor, soft at the edges (vertex alpha), the court lines in its light map (UV2)
  const lines = courtLines(scene, phone);
  owned.push(lines);
  const paving = pavingMesh(scene, pavingOf(w));
  if (paving) {
    const m = pbr('paving', 'paving', 1, TINT.paving, (pm) => {
      pm.lightmapTexture = lines; pm.lightmapTexture.coordinatesIndex = 1; pm.useLightmapAsShadowmap = true;
      pm.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; pm.zOffset = -2;
    });
    m.backFaceCulling = false;
    paving.material = m; paving.receiveShadows = true; paving.hasVertexAlpha = true; paving.freezeWorldMatrix();
    add(paving);
  }

  // the sky: a dome of its own (the harness's put away while this one covers it)
  const sky = MeshBuilder.CreateSphere('w1art_sky', { diameter: 540, segments: phone ? 16 : 32, sideOrientation: Mesh.BACKSIDE }, scene);
  const skyMat = new StandardMaterial('w1art_sky_m', scene);
  const skyTex = new Texture(`${STONERISE_URL}${phone ? 'sky_1k.ktx2' : 'sky_2k.ktx2'}`, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  skyTex.wrapU = Texture.WRAP_ADDRESSMODE; skyTex.wrapV = Texture.CLAMP_ADDRESSMODE; skyTex.level = SKY_LEVEL;
  skyMat.emissiveTexture = skyTex; skyMat.emissiveColor = Color3.Black(); skyMat.diffuseColor = Color3.Black(); skyMat.specularColor = Color3.Black();
  skyMat.disableLighting = true; skyMat.backFaceCulling = false;
  sky.material = skyMat; sky.infiniteDistance = true; sky.applyFog = false; sky.rotation.y = SKY_YAW;
  owned.push(skyMat, skyTex); add(sky);
  const harnessSky = ['bk_dome', 'bk_ring'].map((n) => scene.getMeshByName(n)).filter((m): m is AbstractMesh => !!m);

  // the cloud sea: one drifting layer far below (desktop: a second, deeper, slower one)
  const cloudTex = new DynamicTexture('w1art_cloud', phone ? 256 : 512, scene, true);
  const cs = phone ? 256 : 512;
  noiseCanvas(cloudTex, cs, (n, x, y) => { const v = n(x, y); const a = Math.max(0, Math.min(1, (v - 0.42) * 3.2)); const l = Math.round(232 + 20 * v); return [l, l, Math.min(255, l + 6), Math.round(255 * a)]; });
  cloudTex.wrapU = cloudTex.wrapV = Texture.WRAP_ADDRESSMODE; cloudTex.hasAlpha = true;
  owned.push(cloudTex);
  const layers: Array<{ mesh: Mesh; tex: Texture; drift: number; y: number; tile: number }> = [];
  for (const [i, y, tile, drift] of (phone ? [[0, -34, 140, 0.0035]] : [[0, -34, 140, 0.0035], [1, -58, 230, 0.002]]) as Array<[number, number, number, number]>) {
    const g = MeshBuilder.CreateGround(`w1art_cloudsea${i}`, { width: 1400, height: 1400 }, scene);
    const m = new StandardMaterial(`w1art_cloudsea${i}_m`, scene);
    const t = i === 0 ? cloudTex : paintedCopy(cloudTex, scene);   // lane/magic-fx repair (2026-12-28): it was .clone(), a blank canvas, so this layer was never drawn
    t.uScale = t.vScale = 1400 / tile;
    m.diffuseTexture = t; m.useAlphaFromDiffuseTexture = true; m.diffuseTexture.hasAlpha = true;
    m.emissiveColor = new Color3(0.78, 0.82, 0.9); m.diffuseColor = new Color3(0.35, 0.35, 0.35); m.specularColor = Color3.Black();
    m.backFaceCulling = false; m.alpha = i === 0 ? 0.92 : 0.75;
    g.material = m; g.position.y = y;
    owned.push(m); if (i) owned.push(t); add(g);
    layers.push({ mesh: g, tex: t, drift, y, tile });
  }

  // banners: thin instances of one cloth, hung from the top edge, stirring
  let bannerMesh: Mesh | null = null;
  const bannerBase: Matrix[] = [];
  if (banners.length) {
    const b = MeshBuilder.CreatePlane('w1art_banner', { width: 1.1, height: 2.5, sideOrientation: Mesh.DOUBLESIDE }, scene);
    b.bakeTransformIntoVertices(Matrix.Translation(0, -1.25, 0));   // the pivot on the top edge
    const m = new StandardMaterial('w1art_banner_m', scene);
    m.diffuseTexture = bannerTexture(scene); m.diffuseTexture.hasAlpha = true; m.useAlphaFromDiffuseTexture = false;
    m.specularColor = Color3.Black(); m.backFaceCulling = false;
    b.material = m; owned.push(m, m.diffuseTexture);
    for (const bn of banners) {
      const off = 0.62;   // hung beside its pole
      bannerBase.push(Matrix.Compose(Vector3.One(), Quaternion.RotationYawPitchRoll(bn.yaw, 0, 0), new Vector3(bn.x + Math.cos(bn.yaw) * off, bn.h, bn.z - Math.sin(bn.yaw) * off)));
    }
    for (const mm of bannerBase) b.thinInstanceAdd(mm, false);
    b.thinInstanceBufferUpdated('matrix'); b.thinInstanceRefreshBoundingInfo(false);
    bannerMesh = add(b, { castShadow: !phone });
  }

  // birds: a V of two wings, thin instances, flapping by their height scale (life only)
  const birds: Array<{ f: (typeof FLOCKS)[number]; k: number; ph: number }> = [];
  let birdMesh: Mesh | null = null;
  if (o.life) {
    birdMesh = birdGeometry(scene);
    FLOCKS.forEach((f) => { for (let k = 0; k < f.n; k++) birds.push({ f, k, ph: (k * 2.39) % 6.28 }); });
    for (let i = 0; i < birds.length; i++) birdMesh.thinInstanceAdd(Matrix.Translation(0, -500, 0), false);
    owned.push(birdMesh.material!); add(birdMesh);
  }

  // glints: warm motes drifting round the party (desktop and TV)
  let glints: ParticleSystem | null = null;
  const glintAt = new Vector3();
  if (!phone && o.life) {
    const ps = new ParticleSystem('w1art_glints', 70, scene);
    const dot = new DynamicTexture('w1art_glint', 32, scene, false);
    const g = dot.getContext() as unknown as CanvasRenderingContext2D;
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16); grad.addColorStop(0, 'rgba(255,240,200,1)'); grad.addColorStop(0.4, 'rgba(255,210,140,0.5)'); grad.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 32, 32); dot.update(); dot.hasAlpha = true;
    ps.particleTexture = dot; ps.emitter = glintAt;
    ps.minEmitBox = new Vector3(-14, 0.3, -14); ps.maxEmitBox = new Vector3(14, 4.5, 14);
    ps.color1 = new Color4(1, 0.9, 0.65, 0.9); ps.color2 = new Color4(1, 0.8, 0.5, 0.7); ps.colorDead = new Color4(1, 0.8, 0.5, 0);
    ps.minSize = 0.05; ps.maxSize = 0.13; ps.minLifeTime = 3; ps.maxLifeTime = 6; ps.emitRate = 14;
    ps.direction1 = new Vector3(-0.2, 0.25, -0.2); ps.direction2 = new Vector3(0.2, 0.5, 0.2); ps.minEmitPower = 0.1; ps.maxEmitPower = 0.3;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD; ps.gravity = Vector3.Zero();
    glints = ps; owned.push(ps, dot);
  }

  // ── the light ──
  const L = o.lights;
  const base = { captured: false, hemiSky: new Color3(), hemiGround: new Color3(), hemiI: 0, sun: new Color3(), sunI: 0, fogMode: 0, fog: new Color3(), fogD: 0 };
  const target = { hemiSky: lin(STONERISE_MOOD.hemiSky), hemiGround: lin(STONERISE_MOOD.hemiGround), sun: lin(STONERISE_MOOD.sun), fog: Color3.FromHexString(STONERISE_MOOD.fog) };
  const capture = () => {
    if (base.captured) return;
    base.captured = true;
    if (L) { base.hemiSky.copyFrom(L.hemi.diffuse); base.hemiGround.copyFrom(L.hemi.groundColor); base.hemiI = L.hemi.intensity; base.sun.copyFrom(L.sun.diffuse); base.sunI = L.sun.intensity; }
    base.fogMode = scene.fogMode; base.fog.copyFrom(scene.fogColor); base.fogD = scene.fogDensity;
  };
  const applyLight = (k: number) => {
    if (!base.captured) return;
    if (L) {
      lerpColor(L.hemi.diffuse, base.hemiSky, target.hemiSky, k);
      lerpColor(L.hemi.groundColor, base.hemiGround, target.hemiGround, k);
      L.hemi.intensity = lerp(base.hemiI, STONERISE_MOOD.hemiIntensity, k);
      lerpColor(L.sun.diffuse, base.sun, target.sun, k);
      L.sun.intensity = lerp(base.sunI, STONERISE_MOOD.sunIntensity, k);
    }
    if (k <= 0) { scene.fogMode = base.fogMode; scene.fogColor.copyFrom(base.fog); scene.fogDensity = base.fogD; return; }
    const hadFog = base.fogMode === 2;   // Scene.FOGMODE_EXP2
    scene.fogMode = 2;
    lerpColor(scene.fogColor, hadFog ? base.fog : target.fog, target.fog, k);
    scene.fogDensity = lerp(hadFog ? base.fogD : 0, STONERISE_MOOD.fogDensity * (phone ? PHONE_FOG : 1), k);
  };

  // ── life ──
  const sways: SwayPlugin[] = [];
  const swayed = new WeakSet<Material>();
  const swayAll = () => {
    if (!o.life) return;
    // World 1's folded meshes first (phone): a material shared with the hub's instances takes the folded mesh's world-metre height
    const list = [...scene.meshes].sort((a, b) => Number(/^w1art_flora_/.test(b.name)) - Number(/^w1art_flora_/.test(a.name)));
    for (const m of list) {
      if (!/^dress_prop_|^w1art_flora_/.test(m.name) || !m.material || swayed.has(m.material)) continue;
      const model = (/^dress_prop_([A-Za-z]+)_/.exec(m.name)?.[1] ?? '') as keyof typeof DRESS_MODELS;
      const tall = /^w1art_flora_tall_/.test(m.name) || (DRESS_MODELS[model]?.tall ?? false);
      if (/^rock/.test(model) || /dirt|stone/i.test(m.material.name)) continue;
      swayed.add(m.material);
      if (m.material.isFrozen) m.material.unfreeze();
      // the height the sway reaches full at: the kit's own units on a thin instance (a tree ~1.2, grass ~0.35), world metres once
      // folded into a static mesh (the phone); the amplitude is world metres at the top (a tree's crown ~18 cm, grass 7 cm) [look]
      const world = /^w1art_flora_/.test(m.name);
      sways.push(new SwayPlugin(m.material, tall ? (world ? 5 : 1.2) : (world ? 0.9 : 0.35), tall ? 0.18 : 0.07));
    }
  };

  // ── the phone: fold World 1's dressing props into static meshes, by material (fewer draws) ──
  const folded: AbstractMesh[] = [];
  const foldProps = () => {
    if (!phone) return;
    const groups = new Map<string, { mat: Material; parts: Mesh[] }>();
    for (const am of [...scene.meshes]) {
      const m = am as Mesh;
      if (!/^dress_prop_/.test(m.name) || !(m.thinInstanceCount > 0) || !m.material) continue;
      const mats = m.thinInstanceGetWorldMatrices();
      if (!mats.length || mats[0].m[14] > w.area.maxZ + 1) continue;   // the hub's set (its z is north of World 1)
      const model = /^dress_prop_([A-Za-z]+)_/.exec(m.name)?.[1] ?? 'x';
      // by the kit's material NAME (the files share a palette: grass, dirt, leaves, bark), so 13 draws become 6
      const key = `${/leafs|wood/i.test(m.material.name) ? 'tall' : 'low'}|${m.material.name}`;
      const g = groups.get(key) ?? { mat: m.material, parts: [] };
      // the same attribute set on every part (positions, normals, indices; the kit is flat-coloured, so no UVs), or the merge refuses
      const src = VertexData.ExtractFromMesh(m, true, true);
      for (const wm of mats) {
        const c = new Mesh(`f_${model}`, scene);
        // a fresh copy per instance: the bake below transforms the arrays in place (a shared array moved every copy at once)
        const vd = new VertexData();
        vd.positions = Array.from(src.positions ?? []); vd.normals = Array.from(src.normals ?? []); vd.indices = Array.from(src.indices ?? []);
        vd.applyToMesh(c);
        c.bakeTransformIntoVertices(wm);
        g.parts.push(c);
      }
      groups.set(key, g);
      folded.push(m);
    }
    for (const [key, g] of groups) {
      const merged = Mesh.MergeMeshes(g.parts, true, true);
      if (!merged) continue;
      merged.name = `w1art_flora_${key.replace('|', '_')}`;
      merged.material = g.mat; merged.receiveShadows = false; merged.freezeWorldMatrix();
      add(merged);
    }
    for (const m of folded) m.setEnabled(false);
  };

  // ── on / off (the probe's same-frame A/B, and the dispose) ──
  const setOn = (v: boolean) => {
    on = v;
    for (const s of swap) s.mesh.material = v ? s.now : s.was;
    for (const m of hidden) m.setEnabled(!v);
    for (const m of folded) m.setEnabled(!v);
    for (const m of mine) m.setEnabled(v);
    if (glints) { if (v && o.life) glints.start(); else glints.stop(); }
    if (!v) { applyLight(0); for (const m of harnessSky) m.setEnabled(true); for (const p of sways) p.amp = 0; }
  };
  setOn(true);

  const art: StoneriseArt = {
    camBoxes,
    update(dt, camera) {
      if (!on || disposed) return;
      // the base light is read on the first PLAYED frame: the call at the end of the load (dt 0) comes before the harness mounts its
      // haze, and reading the air then would take the hub's haze away when the blend returns to it
      if (!base.captured && dt <= 0) return;
      capture();
      if (!frozen) t += dt;
      const cz = camera.globalPosition.z;
      k = stoneriseWeight(cz);
      applyLight(k);
      // the sky: shown over the harness's, which is put away while ours covers it all
      skyMat.alpha = k;
      sky.setEnabled(k > 0.001);
      for (const m of harnessSky) m.setEnabled(k < 0.999);
      // the cloud sea under the camera, its texture held to the world (it drifts on its own)
      for (const l of layers) {
        l.mesh.setEnabled(k > 0.001);
        l.mesh.position.x = camera.globalPosition.x; l.mesh.position.z = cz;
        l.tex.uOffset = (camera.globalPosition.x / 1400) * (1400 / l.tile) + (o.life ? t * l.drift : 0);
        l.tex.vOffset = (cz / 1400) * (1400 / l.tile) + (o.life ? t * l.drift * 0.6 : 0);
      }
      if (!o.life) return;
      birdMesh?.setEnabled(k > 0.01);
      for (const p of sways) { p.t = t; p.amp = p.base * k; }
      // banners stir round their top edge
      if (bannerMesh) {
        for (let i = 0; i < bannerBase.length; i++) {
          const ph = banners[i].phase, a = 0.16 * Math.sin(t * 1.7 + ph) + 0.06 * Math.sin(t * 3.1 + ph * 2);
          Matrix.RotationAxisToRef(TMP_AXIS.set(Math.cos(banners[i].yaw), 0, -Math.sin(banners[i].yaw)), a, TMP_R);
          TMP_R.multiplyToRef(bannerBase[i], TMP_M);
          bannerMesh.thinInstanceSetMatrixAt(i, TMP_M, i === bannerBase.length - 1);
        }
      }
      // the birds round their flocks
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i], f = b.f;
        const a = t * f.speed + b.k * 0.42 + b.ph * 0.05;
        const r = f.r * (0.82 + 0.18 * Math.sin(b.ph + t * 0.3));
        const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r, y = f.y + 1.6 * Math.sin(a * 2 + b.ph);
        const flap = Math.sin(t * (7 + (b.k % 3)) + b.ph);
        Matrix.ComposeToRef(TMP_S.set(1, flap, 1), Quaternion.RotationYawPitchRollToRef(-a, 0, 0.35, TMP_Q), TMP_P.set(x, y, z), TMP_M);
        birdMesh!.thinInstanceSetMatrixAt(i, TMP_M, i === birds.length - 1);
      }
      if (glints) {
        const g = camera.getTarget();
        glintAt.set(g.x, g.y - 1, g.z);
        glints.emitRate = 14 * k;
      }
    },
    propsLanded() { if (disposed) return; foldProps(); swayAll(); if (!on) setOn(false); },
    setOn(v) { setOn(v); if (v) art.update(0, scene.activeCamera as TargetCamera); },
    isOn: () => on,
    freeze(f) { frozen = f; if (glints) glints.updateSpeed = f ? 0 : 0.01; },
    dispose() {
      disposed = true;
      try { setOn(false); } catch { /* scene gone */ }
      for (const p of sways) { try { p.amp = 0; } catch { /* gone */ } }
      for (let i = owned.length - 1; i >= 0; i--) { try { owned[i].dispose(); } catch { /* gone */ } }
    },
  };
  return art;
}

const TMP_M = new Matrix(), TMP_R = new Matrix(), TMP_Q = new Quaternion(), TMP_S = new Vector3(), TMP_P = new Vector3(), TMP_AXIS = new Vector3();
/** The dome's turn: the photograph's sun toward the light rig's (the daylight sun stands to the north-east, behind the hub). [look] */
export const SKY_YAW = -1.15;
/** The photograph's brightness on the dome (the post's tone curve greys a sky at 1). [look] */
export const SKY_LEVEL = 1.18;
/** Phones: the surfaces a little darker and the air a little thinner (the phone's grade, without the desktop's tone curve, washed the
 *  512² maps and the haze pale on the rig). [look] */
export const PHONE_TINT = 0.85, PHONE_FOG = 0.75;

/** The paving: one patch per rect, a fade ring 0.7 m wide (vertex alpha 0 at the rim), world-metre UVs; UV2 = the court's rect. */
function pavingMesh(scene: Scene, rects: Rect[]): Mesh | null {
  if (!rects.length) return null;
  const pos: number[] = [], uv: number[] = [], uv2: number[] = [], col: number[] = [], idx: number[] = [];
  const F = 0.7, Y = 0.014;
  const cx0 = -COURT.baseX, cx1 = COURT.baseX, cz0 = COURT.z - COURT.halfW - 1, cz1 = COURT.z + COURT.halfW + 1;
  for (const r of rects) {
    const xs = [r.x0, r.x0 + F, r.x1 - F, r.x1], zs = [r.z0, r.z0 + F, r.z1 - F, r.z1];
    const b = pos.length / 3;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = xs[i], z = zs[j];
      pos.push(x, Y, z); uv.push(x, z);   // metres: the material scales by the paving's tile
      uv2.push((x - cx0) / (cx1 - cx0), (z - cz0) / (cz1 - cz0));
      const edge = i === 0 || i === 3 || j === 0 || j === 3;
      col.push(1, 1, 1, edge ? 0 : 1);
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const a = b + j * 4 + i;
      idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
    }
  }
  const m = new Mesh('w1art_paving', scene);
  const vd = new VertexData();
  vd.positions = pos; vd.indices = idx; vd.uvs = uv; vd.uvs2 = uv2; vd.colors = col;
  const nor: number[] = []; for (let i = 0; i < pos.length / 3; i++) nor.push(0, 1, 0);
  vd.normals = nor;
  vd.applyToMesh(m);
  return m;
}

/** The arena's old court lines, worn: painted once into a light map that MULTIPLIES the paving (white = the stone as it is): old
 *  rust-red paint, which reads on pale stone where white paint did not (measured on the rig: white lines at +50 % light were invisible). */
function courtLines(scene: Scene, phone: boolean): DynamicTexture {
  const W = phone ? 1024 : 2048, H = phone ? 256 : 512;
  const t = new DynamicTexture('w1art_courtlines', { width: W, height: H }, scene, true);
  const g = t.getContext() as unknown as CanvasRenderingContext2D;
  if (g && typeof g.fillRect === 'function') {
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const L = COURT.baseX * 2, D = COURT.halfW * 2 + 2;   // the texture's rect in metres (x across the arena, z ±halfW+1)
    const px = (x: number) => ((x + COURT.baseX) / L) * W, pz = (z: number) => ((z - (COURT.z - COURT.halfW - 1)) / D) * H;
    const m2p = W / L;
    g.strokeStyle = 'rgba(150,62,38,1)'; g.lineWidth = Math.max(2, 0.1 * m2p);
    const zA = COURT.z - COURT.halfW, zB = COURT.z + COURT.halfW;
    g.strokeRect(px(-COURT.baseX + 0.3), pz(zA), px(COURT.baseX - 0.3) - px(-COURT.baseX + 0.3), pz(zB) - pz(zA));
    g.beginPath(); g.moveTo(px(0), pz(zA)); g.lineTo(px(0), pz(zB)); g.stroke();
    g.beginPath(); g.arc(px(0), pz(COURT.z), 1.8 * m2p, 0, Math.PI * 2); g.stroke();
    for (const s of [-1, 1]) {
      const base = s * (COURT.baseX - 0.3), ft = base - s * COURT.ftDist, rim = s * (COURT.baseX - 0.4);
      g.strokeRect(Math.min(px(base), px(ft)), pz(COURT.z - COURT.keyW / 2), Math.abs(px(ft) - px(base)), pz(COURT.z + COURT.keyW / 2) - pz(COURT.z - COURT.keyW / 2));
      g.beginPath(); g.arc(px(ft), pz(COURT.z), 1.8 * m2p, 0, Math.PI * 2); g.stroke();
      // the arc, clipped to the court's width (straight corners to the baseline)
      const r = COURT.arcR, cutDz = COURT.halfW - 0.9, ang = Math.asin(Math.min(1, cutDz / r)), dx = Math.cos(ang) * r;
      g.beginPath();
      if (s > 0) g.arc(px(rim), pz(COURT.z), r * m2p, Math.PI - ang, Math.PI + ang); else g.arc(px(rim), pz(COURT.z), r * m2p, -ang, ang);
      g.stroke();
      for (const sz of [-1, 1]) { g.beginPath(); g.moveTo(px(rim - s * dx), pz(COURT.z + sz * cutDz)); g.lineTo(px(base), pz(COURT.z + sz * cutDz)); g.stroke(); }
    }
    // the wear: blotches of the paint gone, scuffs along the lanes players ran
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) {
      const x = rnd() * W, y = rnd() * H, rad = (0.2 + rnd() * 1.1) * m2p;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(0,0,0,${0.35 + rnd() * 0.5})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.globalCompositeOperation = 'source-over';
    // what destination-out cleared is transparent: put the white back under it (the stone shows through the worn paint)
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    t.update(true);
  }
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}

/** The banners' cloth: deep slate blue, a gold rising sun over three steps (Stonerise's own mark), a frayed hem. */
function bannerTexture(scene: Scene): DynamicTexture {
  const t = new DynamicTexture('w1art_banner_tex', { width: 128, height: 256 }, scene, true);
  const g = t.getContext() as unknown as CanvasRenderingContext2D;
  if (g && typeof g.fillRect === 'function') {
    g.clearRect(0, 0, 128, 256);
    g.fillStyle = '#2c3d5e'; g.fillRect(0, 0, 128, 228);
    for (let x = 0; x < 128; x += 16) { g.beginPath(); g.moveTo(x, 228); g.lineTo(x + 8, 252); g.lineTo(x + 16, 228); g.fill(); }
    g.fillStyle = '#d8b062'; g.fillRect(0, 0, 128, 10); g.fillRect(8, 16, 112, 4);
    g.beginPath(); g.arc(64, 118, 28, Math.PI, 0); g.fill();
    for (let k = 0; k < 7; k++) { const a = Math.PI + (k + 0.5) * (Math.PI / 7); g.fillRect(64 + Math.cos(a) * 34 - 2, 118 + Math.sin(a) * 34 - 2, 4, 4); }
    g.fillRect(30, 126, 68, 8); g.fillRect(40, 140, 48, 8); g.fillRect(50, 154, 28, 8);
    t.update(true);
  }
  return t;
}

/** A bird: two thin wings in a shallow V and a body, dark against the sky; its height scale flaps it. */
function birdGeometry(scene: Scene): Mesh {
  const m = new Mesh('w1art_birds', scene);
  const vd = new VertexData();
  // left wing, right wing (span 0.9 m), a sliver of body
  vd.positions = [0, 0, 0.18, -0.45, 0.16, -0.05, 0, 0, -0.18, 0, 0, 0.18, 0.45, 0.16, -0.05, 0, 0, -0.18, 0, -0.03, 0.25, 0, -0.03, -0.25, 0, 0.02, 0];
  vd.indices = [0, 1, 2, 3, 5, 4, 6, 8, 7];
  vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0];
  vd.applyToMesh(m);
  const mat = new StandardMaterial('w1art_birds_m', scene);
  mat.diffuseColor = new Color3(0.13, 0.13, 0.15); mat.specularColor = Color3.Black(); mat.backFaceCulling = false;
  m.material = mat;
  m.alwaysSelectAsActiveMesh = true;
  return m;
}
