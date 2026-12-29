/**
 * WHAT MAGIC LEFT, DRAWN (lane/world-change; docs/WORLD-CHANGE-PLAN.md §5). Four draws at most, each there only while it has something to
 * show: the ground patch (craters and every flat mark), the raised stone, the ice, the flowers. It reads the field and writes nothing.
 *
 * A phone's cost: an unchanged frame does nothing at all; a rising or mending change refills its own arrays (rising: each frame for
 * 0.35 s; mending: ten times a second). Names start with `__`: the light rig gives them no shadow of their own.
 */
import { Color3, DynamicTexture, Matrix, Mesh, Quaternion, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData, type Scene } from '@babylonjs/core';
import { ICE_EDGE_DROP, MEND_SHARE, RISE_SEC, amountOf, familyOf, type ChangeField, type Stamp } from './state';
import { GroundPatch, MAX_QUADS, QUAD_M, QUAD_TRIS, noise, quadsFor, type PatchGround, type Rgb } from './patch';
import { FLOWERS_MAX, flowerGeo, flowerSpots, iceGeo, stoneGeo, type Geo } from './shapes';

/** The land mesh this patch is let into (the Coast: zoneView's `ground`). */
export interface ChangeGround extends PatchGround {
  material: StandardMaterial;
  /** The land mesh's texture runs 0..1 over this many metres. */
  uvM: number;
  /** Leave exactly these 2 m squares out of the drawn land. */
  cut(quads: readonly [number, number][]): void;
  /** Bumped whenever which land meshes are up may have changed. */
  rev(): number;
}

export interface ChangeView { sync(dt: number): void; /** the land under it was repainted */ recolor(): void; stats(): { quads: number; draws: number; tris: number }; dispose(): void }

/** How long the ice takes to run out from your feet, and to go under at the end (s). */
export const FREEZE_SEC = 0.28, SINK_SEC = 0.6;
/** Ice shows it is going for this long (s). */
export const ICE_WARN_SEC = 4;
const MEND_EVERY = 0.1;
const STONE_TINT: Record<'sand' | 'rock', Rgb> = { sand: { r: 0.8, g: 0.7, b: 0.58 }, rock: { r: 0.66, g: 0.64, b: 0.62 } };
const PETALS = ['#ffd84d', '#ff7fa8', '#ffffff', '#b58cff', '#ff9a4d'].map((h) => Color3.FromHexString(h));

/** Frost and hairline cracks, whole over one tile. A headless canvas leaves it white. */
function iceTexture(scene: Scene): DynamicTexture {
  const N = 256, tex = new DynamicTexture('__change_ice_tex', N, scene, true), c = tex.getContext() as CanvasRenderingContext2D;
  c.fillStyle = '#e9f6ff'; c.fillRect(0, 0, N, N);
  for (let k = 0; k < 60; k++) { const r = 8 + noise(k, 1) * 26, x = noise(k, 2) * N, y = noise(k, 3) * N; c.fillStyle = k % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(150,205,235,0.28)'; for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { c.beginPath(); c.arc(x + dx, y + dy, r, 0, 7); c.fill(); } }
  for (let k = 0; k < 9; k++) {
    let x = noise(k, 4) * N, y = noise(k, 5) * N, a = noise(k, 6) * 6.28; const pts: [number, number][] = [[x, y]];
    for (let q = 0; q < 6; q++) { a += (noise(k * 7, q) - 0.5) * 1.3; x += Math.cos(a) * 20; y += Math.sin(a) * 20; pts.push([x, y]); }
    c.strokeStyle = k % 3 ? 'rgba(255,255,255,0.95)' : 'rgba(110,175,215,0.8)'; c.lineWidth = k % 3 ? 1.6 : 1.1;
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px + dx, py + dy) : c.moveTo(px + dx, py + dy))); c.stroke(); }
  }
  tex.update(false); tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE; tex.anisotropicFilteringLevel = 4;
  return tex;
}
/** Blotches and grit for raised stone: no straight lines, or it reads as planks. */
function stoneTexture(scene: Scene): DynamicTexture {
  const N = 256, tex = new DynamicTexture('__change_stone_tex', N, scene, true), c = tex.getContext() as CanvasRenderingContext2D;
  c.fillStyle = '#e6e2dc'; c.fillRect(0, 0, N, N);
  for (let k = 0; k < 70; k++) { const x = noise(k, 11) * N, y = noise(k, 12) * N, q = 10 + noise(k, 13) * 34; c.fillStyle = `rgba(${k % 2 ? '92,82,74' : '255,252,246'},${0.06 + noise(k, 14) * 0.1})`; for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { c.beginPath(); c.ellipse(x + dx, y + dy, q, q * 0.55, noise(k, 15) * 3, 0, 7); c.fill(); } }
  for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(${k % 2 ? '70,60,50' : '255,255,255'},${0.08 + noise(k, 9) * 0.16})`; c.fillRect(noise(k, 7) * N, noise(k, 8) * N, 1 + noise(k, 3) * 3, 1 + noise(k, 4) * 2); }
  tex.update(false); tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}

/** One mesh whose arrays are rewritten whole: stones, ice. */
class Heap {
  private mesh: Mesh | null = null;
  tris = 0;
  constructor(private readonly scene: Scene, private readonly name: string, private readonly mat: StandardMaterial) {}
  set(parts: readonly Geo[]): void {
    this.tris = 0;
    if (!parts.length) { this.mesh?.setEnabled(false); return; }
    const pos: number[] = [], nrm: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const g of parts) { const at = pos.length / 3; for (const v of g.pos) pos.push(v); for (const v of g.nrm) nrm.push(v); for (const v of g.col) col.push(v); for (const v of g.uv) uv.push(v); for (const i of g.idx) idx.push(i + at); }
    this.tris = idx.length / 3;
    if (!this.mesh) { this.mesh = new Mesh(this.name, this.scene); this.mesh.material = this.mat; this.mesh.isPickable = false; this.mesh.receiveShadows = true; }
    const d = new VertexData(); d.positions = pos; d.normals = nrm; d.colors = col; d.uvs = uv; d.indices = idx;
    d.applyToMesh(this.mesh, true);
    this.mesh.setEnabled(true);
  }
  get on(): boolean { return !!this.mesh?.isEnabled(); }
  dispose(): void { this.mesh?.dispose(); }
}

/** Is a stamp's look still moving at `t`? */
function moving(s: Stamp, t: number): boolean { return t - s.t0 < RISE_SEC + 0.05 || (s.k !== 'floe' && s.until - t < (s.until - s.t0) * MEND_SHARE); }
const rising = (s: Stamp, t: number): boolean => t - s.t0 < RISE_SEC + 0.05;

export function mountChangeView(scene: Scene, field: ChangeField, ground: ChangeGround, o: { rockAt?: (x: number, z: number) => boolean; /** only the raised stone: the marks are drawn elsewhere (marksPen.ts) */ stoneOnly?: boolean; /** light of the stone's own, for a place whose shade is darker than the Coast's */ lift?: number } = {}): ChangeView {
  // ── the ground patch: the land's own material, so light, sand and colour are the land's
  const patch = new GroundPatch(ground, ground.uvM);
  const pm = new Mesh('__change_ground', scene);
  pm.material = ground.material; pm.isPickable = false; pm.receiveShadows = true; pm.alwaysSelectAsActiveMesh = true;
  const pd = new VertexData();
  pd.positions = patch.positions; pd.normals = patch.normals; pd.colors = patch.colors; pd.uvs = patch.uvs; pd.indices = patch.index;
  pd.applyToMesh(pm, true);
  pm.setIndices(patch.index, patch.positions.length / 3, true);
  pm.setEnabled(false);

  const own: { dispose(): void }[] = [];
  const mat = (name: string, tex: Texture | null, spec: number): StandardMaterial => {
    const m = new StandardMaterial(name, scene); m.diffuseTexture = tex; m.specularColor = new Color3(spec, spec, spec); m.specularPower = 48; own.push(m); if (tex) own.push(tex); return m;
  };
  const stoneMat = mat('__change_stone_mat', stoneTexture(scene), 0.04); if (o.lift) stoneMat.emissiveColor = new Color3(o.lift, o.lift, o.lift);
  const iceMat = mat('__change_ice_mat', o.stoneOnly ? null : iceTexture(scene), 0.5); iceMat.emissiveColor = new Color3(0.22, 0.28, 0.32);
  const stones = new Heap(scene, '__change_stone', stoneMat), ice = new Heap(scene, '__change_ice', iceMat);

  // ── flowers: one mesh, an instance each
  const flowerMat = mat('__change_flower_mat', null, 0); flowerMat.backFaceCulling = false; flowerMat.twoSidedLighting = false;
  const flower = new Mesh('__change_flowers', scene); flower.material = flowerMat; flower.isPickable = false;
  { const g = flowerGeo(), d = new VertexData(); d.positions = g.pos; d.normals = g.nrm; d.colors = g.col; d.uvs = g.uv; d.indices = g.idx; d.applyToMesh(flower); }
  const FMAX = FLOWERS_MAX, fm = new Float32Array(FMAX * 16), fc = new Float32Array(FMAX * 4);
  let flowerTris = 0, flowersMade = false;
  const M = new Matrix(), Q = new Quaternion(), S3 = new Vector3(), T3 = new Vector3();
  flower.setEnabled(false);

  const local = new Map<string, Geo>();   // a stone's shape, built once
  const sinking: { s: Stamp; at: number }[] = [];
  let known = new Map<string, Stamp>(), rev = -1, gRev = -1, sec = 0, now = 0, warned = false;

  const placeStone = (s: Stamp): Geo => {
    let g = local.get(s.id);
    if (!g) { g = stoneGeo(s, STONE_TINT[o.rockAt?.(s.x, s.z) ? 'rock' : 'sand']); local.set(s.id, g); }
    const a = amountOf(s, field.t), c = Math.cos(s.yaw), n = Math.sin(s.yaw), pos = g.pos.slice(), nrm = g.nrm.slice();
    // a wall and a pillar come up whole out of the ground; a ramp's slope grows, as the body's ground does
    const down = s.k === 'ramp' ? 0 : s.h * (a - 1), k = s.k === 'ramp' ? Math.max(0.02, a) : 1;
    for (let v = 0; v < pos.length; v += 3) {
      const x = g.pos[v], z = g.pos[v + 2], nx = g.nrm[v], nz = g.nrm[v + 2];
      pos[v] = s.x + x * c + z * n; pos[v + 2] = s.z - x * n + z * c; pos[v + 1] = s.y + (g.pos[v + 1] > 0 ? g.pos[v + 1] * k : g.pos[v + 1]) + down;
      nrm[v] = nx * c + nz * n; nrm[v + 2] = -nx * n + nz * c;
    }
    return { ...g, pos, nrm };
  };

  const layGround = (): void => {
    const quads = o.stoneOnly ? [] : quadsFor(field.list, ground.open);
    if (patch.set(quads)) {
      pm.updateVerticesData(VertexBuffer.UVKind, patch.uvs);
      ground.cut(quads);
      if (pm.subMeshes[0]) pm.subMeshes[0].indexCount = patch.count * QUAD_TRIS * 3;
    }
    pm.setEnabled(patch.count > 0);
    if (!patch.count) return;
    patch.fill(field);
    pm.updateIndices(patch.index, undefined, true);
    pm.updateVerticesData(VertexBuffer.PositionKind, patch.positions);
    pm.updateVerticesData(VertexBuffer.NormalKind, patch.normals);
    pm.updateVerticesData(VertexBuffer.ColorKind, patch.colors);
  };

  const layFlowers = (): void => {
    let n = 0;
    if (o.stoneOnly) return;
    for (let q = field.list.length - 1; q >= 0; q--) {
      const s = field.list[q];
      if (s.k !== 'bloom') continue;
      const a = amountOf(s, field.t);
      for (const [x, z, size, turn, hue] of flowerSpots(s)) {
        if (n >= FMAX) break;
        const k = Math.max(0.01, size * a);
        Quaternion.RotationYawPitchRollToRef(turn, (hue - 0.5) * 0.3, 0, Q); S3.set(k, k, k); T3.set(x, patch.flatAt(x, z) ?? field.land(x, z, ground.trueY(x, z)), z);
        Matrix.ComposeToRef(S3, Q, T3, M); M.copyToArray(fm, n * 16);
        const p = PETALS[Math.floor(hue * PETALS.length) % PETALS.length]; fc[n * 4] = p.r; fc[n * 4 + 1] = p.g; fc[n * 4 + 2] = p.b; fc[n * 4 + 3] = 1;
        n++;
      }
    }
    flower.setEnabled(n > 0); flowerTris = n * (flower.getTotalIndices() / 3);
    if (!n) return;
    if (!flowersMade) { flower.thinInstanceSetBuffer('matrix', fm, 16, false); flower.thinInstanceSetBuffer('color', fc, 4, false); flowersMade = true; }
    else { flower.thinInstanceBufferUpdated('matrix'); flower.thinInstanceBufferUpdated('color'); }
    flower.thinInstanceCount = n; flower.thinInstanceRefreshBoundingInfo(false);
  };

  const layIce = (): void => {
    const parts: Geo[] = [];
    for (const s of field.list) if (s.k === 'floe') {
      const left = s.until - field.t;
      const g = iceGeo(s, Math.min(1, 0.12 + (field.t - s.t0) / FREEZE_SEC), ICE_EDGE_DROP * (1 - amountOf(s, field.t)));
      if (left < ICE_WARN_SEC) { const dim = 0.72 + 0.28 * (left / ICE_WARN_SEC); for (let k = 0; k < g.col.length; k += 4) { g.col[k] *= dim * 0.92; g.col[k + 1] *= dim; } }   // it goes grey-blue before it goes
      parts.push(g);
    }
    for (const q of sinking) parts.push(iceGeo(q.s, 1, ((now - q.at) / SINK_SEC) ** 2 * 1.2));
    ice.set(parts);
  };

  return {
    recolor() { if (patch.count) { patch.recolor(); layGround(); } },
    sync(dt) {
      now += dt; sec += dt;
      const t = field.t, list = field.list;
      let ground1 = false, stone1 = false, ice1 = false, flower1 = false;
      if (field.rev !== rev || ground.rev() !== gRev) {
        const next = new Map(list.map((s) => [s.id, s]));
        for (const [id, s] of known) if (!next.has(id)) { local.delete(id); if (s.k === 'floe') sinking.push({ s, at: now }); }
        if (ground.rev() !== gRev) patch.reshape();
        known = next; rev = field.rev; gRev = ground.rev();
        ground1 = stone1 = ice1 = flower1 = true;
      }
      const tick = sec >= MEND_EVERY;
      if (tick) sec = 0;
      for (const s of list) {
        if (s.k === 'floe') { if (rising(s, t) || (tick && s.until - t < ICE_WARN_SEC)) ice1 = true; continue; }
        if (!moving(s, t) || !(tick || rising(s, t))) continue;
        if (familyOf(s.k) === 'stone') stone1 = true; else { ground1 = true; if (s.k === 'bloom') flower1 = true; }
      }
      if (sinking.length) { ice1 = true; for (let k = sinking.length - 1; k >= 0; k--) if (now - sinking[k].at >= SINK_SEC) sinking.splice(k, 1); }
      const warn = list.some((s) => s.k === 'floe' && s.until - t < ICE_WARN_SEC);
      if (warn !== warned) { warned = warn; ice1 = true; }
      if (ground1) layGround();
      if (stone1) stones.set(list.filter((s) => familyOf(s.k) === 'stone').map(placeStone));
      if (ice1) layIce();
      if (flower1) layFlowers();
    },
    stats() {
      const draws = Number(patch.count > 0) + Number(stones.on) + Number(ice.on) + Number(flower.isEnabled());
      return { quads: patch.count, draws, tris: patch.count * QUAD_TRIS + (stones.on ? stones.tris : 0) + (ice.on ? ice.tris : 0) + (flower.isEnabled() ? flowerTris : 0) };
    },
    dispose() { ground.cut([]); pm.dispose(false, false); stones.dispose(); ice.dispose(); flower.dispose(); for (const d of own) d.dispose(); },
  };
}
/** Just the raised stone, for flat places whose floor is not cut (the story): one draw while a stone is up, none otherwise. */
export function mountStoneView(scene: Scene, field: ChangeField, material: StandardMaterial): ChangeView {
  return mountChangeView(scene, field, { material, uvM: QUAD_M, cut() {}, rev: () => 0, cornerY: () => 0, trueY: () => 0, open: () => false, color() {} }, { rockAt: () => true, stoneOnly: true, lift: 0.42 });
}
export const PATCH_TRIS_MAX = MAX_QUADS * QUAD_TRIS;
