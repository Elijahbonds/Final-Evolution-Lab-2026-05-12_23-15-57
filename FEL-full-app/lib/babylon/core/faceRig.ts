// THE CC0 FACE RIG (lane/players-cc0, owner 2026-12-07: "Did we improve our models? Trying to close the gap between us and 2k." → "Both":
// start a players job now with free CC0 parts, while the owner's art agent makes the console-grade players of
// docs/ART-BRIEF-CONSOLE-GRADE.md §1.7; theirs replace these when they arrive). Knob `art.faceRig` (0 = the face as before).
//
// WHAT A BODY GETS. Every MakeHuman body the game spawns (the kit bodies every player wears and the 24 forge rivals: one vertex order,
// 14,517 vertices) gains the brief's face (§1.2–1.3) from one shared pack, public/models/players/face-cc0/ (scripts/art/face-cc0-build.mts,
// MakeHuman's CC0 assets):
//   · 51 face shapes with the brief's names (the 34 of the performance set — blinks, eye looks, squints, brows, smiles, presses, the
//     sneer — and the rest of the standard set; the jaw as `jawDrop`, because `jawOpen` is the Creator's own small slider on the kit
//     and stays exactly what it was), on the skin and on every part;
//   · desktop and TV: eyeballs (MakeHuman's high-poly eyes, 1,000 triangles for the pair) wearing the body's own eye material (its
//     iris colour, art-p1's wet coat, catch-light and lid shade), a clear cornea shell, a lid-occlusion strip with a tear line, the
//     teeth, gums and tongue (2,648 triangles), and lashes (upper and lower cards). The old 86-triangle eyes are hidden under them.
//   · phones: the shapes on the skin only (blinks, the jaw, the mouth, the eye looks moving the lids; no brow shapes, because a rival's
//     brow card on a phone cannot follow them) — no new part, so no new draw and no new mesh in any phone row.
//
// HOW IT DRAWS, AND WHY NOT AS MORPH TARGETS. Babylon keeps a morph target as a full copy of the mesh in a texture per body: 51 shapes
// on a 14,517-vertex body is ~11–22 MB of GPU memory per body (3v3 spawns eight), and a changed influence un-merges the phone's merged
// body every blink (bodyMerge.ts watches influences). Here the shapes are stored ONCE per scene, sparse (only the vertices a shape
// moves: 3,313 of the skin's), in one half-float texture every body reads; a body's draw carries its scale and its active shapes (up to
// 12) as uniforms, read in the hard bind per draw (eyeLife's pattern, keyed by the skeleton so a merged mesh finds them too). A vertex
// finds its row through a small per-skin lookup texture at gl_VertexID (no new vertex attribute: that split the phone's merged bodies). The vertex shader adds the shapes
// after Babylon's own morphs and before the skinning (CUSTOM_VERTEX_UPDATE_POSITION/_NORMAL). WebGPU: no code (the face as before).
//
// The agent's console-grade files carry the same names as glTF morph targets; lib/babylon/core/faceLife.ts drives either.
import {
  BoundingInfo, Color3, Constants, Matrix, Mesh, MaterialPluginBase, PBRMaterial, RawTexture, RegisterClass, ShaderLanguage,
  Texture, Vector3, VertexBuffer, VertexData,
} from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Material, Nullable, Observer, Scene, Skeleton, SubMesh, UniformBuffer } from '@babylonjs/core';
import { findBone } from '../anim/boneLookup';

export const FACE_RIG_DIR = '/models/players/face-cc0/';
/** The most shapes one draw adds at once (the strongest; the rest wait a frame). */
export const FACE_MAX_ACTIVE = 12;
/** The data texture's width (texels). WebGL2 guarantees 2048. */
export const FACE_TEX_W = 2048;
/** Shapes a phone carries: the skin's performance set less the brows (a phone rival's own brow card cannot follow them). */
export const PHONE_SHAPES: readonly string[] = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight',
  'eyeLookUpLeft', 'eyeLookUpRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft',
  'eyeLookOutRight', 'jawDrop', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthPressLeft',
  'mouthPressRight', 'mouthFunnel', 'noseSneerLeft', 'noseSneerRight', 'cheekPuff', 'mouthUpperUpLeft', 'mouthUpperUpRight'];

// ── the pack ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface FaceRigPart {
  name: string; material: string; place: 'eye' | 'idw'; verts: number; tris: number; rowOffset: number;
  pos: Float32Array; uv: Float32Array; idx: Uint16Array | Uint32Array; eye: Int8Array | null; idwI: Int32Array | null; idwW: Float32Array | null;
}
export interface FaceRigPack {
  bodyVerts: number; rows: number; bodyRows: number; idwK: number;
  names: string[];
  /** per shape: the rows it moves, their position deltas (dm, base space) and, for the body's rows (the first `nb`), normal deltas */
  shapes: { name: string; rows: Uint16Array; pos: Float32Array; nrm: Float32Array; nb: number }[];
  basePos: Float32Array; bodyRow: Int32Array; parts: FaceRigPart[];
  /** the body vertices' UVs (glTF's): a LOD file's vertices find theirs by UV */
  uv: Float32Array | null;
  eyes: { c: number[]; r: number }[];
  /** how far each eye-look shape turns its eye (degrees, measured by the build) */
  eyeLookDeg: Record<string, number>;
}
interface Manifest {
  bodyVerts: number; rows: number; bodyRows: number; idwK: number;
  targets: { name: string; n: number; nb: number; pq: number; nq: number }[];
  parts: { name: string; material: string; place: 'eye' | 'idw'; verts: number; tris: number; rowOffset: number }[];
  eyes: { lowPolyBase: { c: number[]; r: number }[] };
  eyeLookDeg?: Record<string, number>;
  sections: Record<string, [number, number, string]>;
}

/** Pure: the pack from its manifest and binary (scripts/art/face-cc0-build.mts writes both). */
export function decodeFaceRig(man: Manifest, bin: ArrayBuffer): FaceRigPack {
  const sec = (name: string) => {
    const s = man.sections[name]; if (!s) throw new Error(`face rig: no section ${name}`);
    const [off, len, type] = s;
    switch (type) {
      case 'f32': return new Float32Array(bin, off, len / 4);
      case 'i32': return new Int32Array(bin, off, len / 4);
      case 'u16': return new Uint16Array(bin, off, len / 2);
      case 'i16': return new Int16Array(bin, off, len / 2);
      case 'u32': return new Uint32Array(bin, off, len / 4);
      case 'i8': return new Int8Array(bin, off, len);
      default: throw new Error(`face rig: type ${type}`);
    }
  };
  const has = (n: string) => !!man.sections[n];
  return {
    bodyVerts: man.bodyVerts, rows: man.rows, bodyRows: man.bodyRows, idwK: man.idwK,
    names: man.targets.map((t) => t.name),
    shapes: man.targets.map((t, i) => {
      const p = sec(`t${i}.pos`) as Int16Array, n = sec(`t${i}.nrm`) as Int16Array;
      return { name: t.name, rows: sec(`t${i}.rows`) as Uint16Array, nb: t.nb, pos: Float32Array.from(p, (x) => x * t.pq), nrm: Float32Array.from(n, (x) => x * t.nq) };
    }),
    basePos: sec('basePos') as Float32Array, bodyRow: sec('bodyRow') as Int32Array, uv: has('uv') ? sec('uv') as Float32Array : null,
    parts: man.parts.map((p) => ({
      ...p, pos: sec(`${p.name}.pos`) as Float32Array, uv: sec(`${p.name}.uv`) as Float32Array, idx: sec(`${p.name}.idx`) as Uint16Array | Uint32Array,
      eye: has(`${p.name}.eye`) ? sec(`${p.name}.eye`) as Int8Array : null,
      idwI: has(`${p.name}.idwI`) ? sec(`${p.name}.idwI`) as Int32Array : null, idwW: has(`${p.name}.idwW`) ? sec(`${p.name}.idwW`) as Float32Array : null,
    })),
    eyes: man.eyes.lowPolyBase, eyeLookDeg: man.eyeLookDeg ?? {},
  };
}

let packP: Promise<FaceRigPack | null> | null = null;
/** Fetch the pack once (every body and scene shares it). Null if it will not load: the bodies keep today's face. */
export function prefetchFaceRig(): Promise<FaceRigPack | null> {
  if (!packP) {
    packP = (async () => {
      const [man, bin] = await Promise.all([
        fetch(`${FACE_RIG_DIR}face-rig.json`).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<Manifest>; }),
        fetch(`${FACE_RIG_DIR}face-rig.bin`).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }),
      ]);
      return decodeFaceRig(man, bin);
    })().catch((e) => { console.warn('[FEL-FACE] rig pack unavailable:', e); packP = null; return null; });
  }
  return packP;
}

// ── pure maths (faceRig.test) ───────────────────────────────────────────────────────────────────────────────────────────────

/** Pure: the per-axis line mesh = s·base + o that best fits the selected vertices (least squares, each axis on its own). */
export function fitAxisScale(base: ArrayLike<number>, mesh: ArrayLike<number>, sel: readonly number[]): { s: number[]; o: number[] } {
  const s = [1, 1, 1], o = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    let sx = 0, sy = 0, sxx = 0, sxy = 0; const n = sel.length;
    for (const i of sel) { const a = base[i * 3 + k], b = mesh[i * 3 + k]; sx += a; sy += b; sxx += a * a; sxy += a * b; }
    const den = n * sxx - sx * sx;
    s[k] = Math.abs(den) > 1e-12 ? (n * sxy - sx * sy) / den : 1; o[k] = (sy - s[k] * sx) / Math.max(1, n);
  }
  return { s, o };
}

/** Pure: the strongest shapes, at most `max`, weight > 1e-3, as [slot, weight] pairs (slot = the shape's place in the texture). */
export function activeShapes(weights: ArrayLike<number>, slotOf: ArrayLike<number>, max = FACE_MAX_ACTIVE): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < weights.length; i++) { const w = weights[i]; if (Math.abs(w) > 1e-3 && slotOf[i] >= 0) out.push([slotOf[i], w]); }
  out.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return out.slice(0, max);
}

/** Pure: IEEE half from a float (round to nearest; the data texture's format). */
export function toHalf(f: number): number {
  const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, f);
  const x = b.getUint32(0), s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 127 + 15; let m = x & 0x7fffff;
  if (e <= 0) { if (e < -10) return s; m |= 0x800000; const sh = 14 - e; return s | ((m + (1 << (sh - 1))) >> sh); }
  if (e >= 31) return s | 0x7c00;
  m += 0x1000; if (m & 0x800000) { m = 0; e++; if (e >= 31) return s | 0x7c00; }
  return s | (e << 10) | (m >> 13);
}

/** Pure: an eye's box (centre, largest half-extent) from xyz positions, the eye on the +x side (0, the character's left) or −x (1). */
export function eyeBoxOf(pos: ArrayLike<number>, side: 0 | 1, xform?: (p: number[]) => number[]): { c: number[]; r: number } | null {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; let n = 0;
  for (let i = 0; i + 2 < pos.length; i += 3) {
    const p = xform ? xform([pos[i], pos[i + 1], pos[i + 2]]) : [pos[i], pos[i + 1], pos[i + 2]];
    if ((p[0] > 0 ? 0 : 1) !== side) continue;
    n++; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  }
  if (!n) return null;
  return { c: lo.map((x, k) => (x + hi[k]) / 2), r: Math.max(...hi.map((x, k) => (x - lo[k]) / 2)) };
}

// ── the shared data texture (one per scene and tier) ───────────────────────────────────────────────────────────────────────
interface SceneRig { tex: RawTexture; slots: number[]; slotOf: Int32Array; browOffset: number; rows: number; phone: boolean; blankRows: RawTexture }
const sceneRigs = new WeakMap<Scene, SceneRig>();

/** Extra rows bound to body vertices (the art-p1 brows): per vertex three body vertices and the weights of b and c. */
export type BoundRows = readonly (readonly number[])[];

function buildTexture(scene: Scene, pack: FaceRigPack, phone: boolean, brows: BoundRows): SceneRig {
  const slots = phone ? PHONE_SHAPES.map((n) => pack.names.indexOf(n)).filter((i) => i >= 0) : pack.names.map((_, i) => i);
  const slotOf = new Int32Array(pack.names.length).fill(-1); slots.forEach((t, s) => { slotOf[t] = s; });
  const T = slots.length;
  // the brows' rows (after the pack's): each a blend of its three body vertices' rows
  const browOffset = pack.rows; const rows = phone ? pack.bodyRows : pack.rows + brows.length;
  const texels = rows * T * 2; const H = Math.max(1, Math.ceil(texels / FACE_TEX_W));
  const data = new Uint16Array(FACE_TEX_W * H * 4);
  const put = (row: number, slot: number, kind: 0 | 1, x: number, y: number, z: number) => {
    const i = ((row * T + slot) * 2 + kind) * 4; data[i] = toHalf(x); data[i + 1] = toHalf(y); data[i + 2] = toHalf(z);
  };
  const bodyPos = brows.length ? new Float32Array(pack.bodyRows * 3) : null;
  slots.forEach((t, s) => {
    const sh = pack.shapes[t];
    if (bodyPos) bodyPos.fill(0);
    for (let e = 0; e < sh.rows.length; e++) {
      const row = sh.rows[e]; if (phone && row >= pack.bodyRows) continue;   // a phone's texture holds the skin's rows only
      put(row, s, 0, sh.pos[e * 3], sh.pos[e * 3 + 1], sh.pos[e * 3 + 2]);
      if (e < sh.nb) { put(row, s, 1, sh.nrm[e * 3], sh.nrm[e * 3 + 1], sh.nrm[e * 3 + 2]); if (bodyPos) for (let k = 0; k < 3; k++) bodyPos[row * 3 + k] = sh.pos[e * 3 + k]; }
    }
    if (bodyPos) brows.forEach(([a, b, c, wb, wc], i) => {
      const ra = pack.bodyRow[a], rb = pack.bodyRow[b], rc = pack.bodyRow[c]; const wa = 1 - wb - wc; const d = [0, 0, 0];
      for (let k = 0; k < 3; k++) d[k] = (ra >= 0 ? wa * bodyPos[ra * 3 + k] : 0) + (rb >= 0 ? wb * bodyPos[rb * 3 + k] : 0) + (rc >= 0 ? wc * bodyPos[rc * 3 + k] : 0);
      put(browOffset + i, s, 0, d[0], d[1], d[2]);
    });
  });
  const tex = new RawTexture(data, FACE_TEX_W, H, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_HALF_FLOAT);
  tex.name = '__felFaceRig'; tex.wrapU = Texture.CLAMP_ADDRESSMODE; tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  // bound where a draw has no rows of its own (a sampler is never left empty)
  const blankRows = new RawTexture(new Float32Array([-1]), 1, 1, Constants.TEXTUREFORMAT_R, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
  blankRows.name = '__felFaceRowsBlank';
  return { tex, slots, slotOf, browOffset, rows, phone, blankRows };
}

// ── the plugin ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A vertex finds its row WITHOUT a vertex attribute (an extra attribute changes the mesh's attribute set, which split the phone's merged
// bodies apart: measured, 3v3 sideways 73 → 92 active meshes with the first build). The skin reads its row from a small per-skin lookup
// texture at gl_VertexID − the draw's first vertex, so the same shader draws the skin alone or inside the phone's merged body (bodyMerge
// lays each part's vertices in one run; the merged copy may sit in a twin bind space one scale away, measured once per merged mesh). A
// part made here (and the brows) carries its first row instead (rows run in vertex order).
const PLUGIN = 'FELFaceRig';
interface BodyRig { s: number[]; act: Float32Array; w: Float32Array; n: number; scene: Scene; skin: Mesh; rows: RawTexture }
const bySkeleton = new WeakMap<Skeleton, BodyRig>();
/** Per merged mesh: the per-axis scale of its copy of the skin against the skin itself (null: not the skin's copy). */
const mergedScale = new WeakMap<AbstractMesh, Map<number, number[] | null>>();
const rowTextures = new WeakMap<object, RawTexture>();
/** A skin's row per vertex as a float texture (−1 = untouched), one per geometry (every clone of a file shares it). */
function rowTexture(scene: Scene, skin: Mesh, rows: Float32Array): RawTexture {
  const key = skin.geometry ?? skin;
  const have = rowTextures.get(key);
  if (have && have.getInternalTexture()) return have;
  const H = Math.max(1, Math.ceil(rows.length / FACE_TEX_W));
  const data = new Float32Array(FACE_TEX_W * H).fill(-1); data.set(rows);
  const t = new RawTexture(data, FACE_TEX_W, H, Constants.TEXTUREFORMAT_R, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
  t.name = '__felFaceRows';
  rowTextures.set(key, t);
  return t;
}
/** The scale of a merged mesh's copy of the skin (its vertices from `start`) against the skin's own (per axis), measured once. */
function scaleIn(mesh: AbstractMesh, start: number, skin: Mesh): number[] | null {
  let m = mergedScale.get(mesh); if (!m) { m = new Map(); mergedScale.set(mesh, m); }
  if (m.has(start)) return m.get(start)!;
  let out: number[] | null = null;
  try {
    const A = skin.getVerticesData(VertexBuffer.PositionKind), B = mesh.getVerticesData(VertexBuffer.PositionKind);
    const n = skin.getTotalVertices();
    if (A && B && B.length >= (start + n) * 3) {
      const sel: number[] = []; for (let i = 0; i < n; i += 37) sel.push(i);
      const sub = B.slice(start * 3, (start + n) * 3);
      out = fitAxisScale(A, sub, sel).s;
    }
  } catch { out = null; }
  m.set(start, out);
  return out;
}

class FaceRigPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, PLUGIN, 240, { FEL_FACERIG: false }, true, false);
    this.registerForExtraEvents = true;   // the hard bind runs per draw: each body's shapes reach its own draw
    this._enable(true);
  }
  isCompatible(): boolean { return true; }   // WGSL: no code (the face as before)
  getClassName(): string { return 'FaceRigPlugin'; }
  /** The same define for the skin and for its merged copy, so the two draw with the same shader (bodyMerge requires it). */
  prepareDefines(defines: Record<string, unknown>, scene: Scene): void { defines.FEL_FACERIG = sceneRigs.has(scene); }
  getSamplers(samplers: string[]): void { samplers.push('felFaceData', 'felFaceRows'); }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; vertex?: string } {
    const ubo = [{ name: 'felFaceS', size: 4, type: 'vec4' }, { name: 'felFaceInfo', size: 4, type: 'vec4' },
      { name: 'felFaceT0', size: 4, type: 'vec4' }, { name: 'felFaceT1', size: 4, type: 'vec4' }, { name: 'felFaceT2', size: 4, type: 'vec4' },
      { name: 'felFaceW0', size: 4, type: 'vec4' }, { name: 'felFaceW1', size: 4, type: 'vec4' }, { name: 'felFaceW2', size: 4, type: 'vec4' }];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return { ubo, vertex: '#ifdef FEL_FACERIG\nuniform vec4 felFaceS;uniform vec4 felFaceInfo;uniform vec4 felFaceT0;uniform vec4 felFaceT1;uniform vec4 felFaceT2;uniform vec4 felFaceW0;uniform vec4 felFaceW1;uniform vec4 felFaceW2;\n#endif' };
  }
  isReadyForSubMesh(): boolean {
    const r = sceneRigs.get(this._material.getScene());
    return !r || r.tex.isReady();
  }
  hardBindForSubMesh(ubo: UniformBuffer, scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    const mesh = subMesh.getMesh(); const sk = mesh.skeleton; const r = sceneRigs.get(scene);
    let b = sk ? bySkeleton.get(sk) : undefined;
    const partRow = (mesh.metadata as { felFaceRowOffset?: number } | null)?.felFaceRowOffset;
    let sx = b ? b.s[0] : 0, sy = b ? b.s[1] : 0, sz = b ? b.s[2] : 0;
    if (b && partRow === undefined && mesh !== b.skin) {
      // not the skin itself: the phone's merged body (its copy of the skin, maybe in a twin bind space) — or another body's mesh
      // that shares the material, which this rig does not drive
      const k = subMesh.verticesCount === b.skin.getTotalVertices() ? scaleIn(mesh, subMesh.verticesStart, b.skin) : null;
      if (k) { sx *= k[0]; sy *= k[1]; sz *= k[2]; } else b = undefined;
    }
    ubo.updateFloat4('felFaceS', sx, sy, sz, b ? b.n : 0);
    ubo.updateFloat4('felFaceInfo', r ? r.slots.length : 1, FACE_TEX_W, subMesh.verticesStart, partRow ?? -1);
    const a = b?.act, w = b?.w;
    for (let q = 0; q < 3; q++) {
      ubo.updateFloat4(`felFaceT${q}`, a ? a[q * 4] : 0, a ? a[q * 4 + 1] : 0, a ? a[q * 4 + 2] : 0, a ? a[q * 4 + 3] : 0);
      ubo.updateFloat4(`felFaceW${q}`, w ? w[q * 4] : 0, w ? w[q * 4 + 1] : 0, w ? w[q * 4 + 2] : 0, w ? w[q * 4 + 3] : 0);
    }
    if (r) ubo.setTexture('felFaceData', r.tex);
    const rows = b?.rows ?? r?.blankRows;
    if (rows) ubo.setTexture('felFaceRows', rows);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'vertex') return null;
    return {
      CUSTOM_VERTEX_DEFINITIONS: `
#ifdef FEL_FACERIG
uniform highp sampler2D felFaceData;
uniform highp sampler2D felFaceRows;
vec3 felFaceFetch(int i){int W=int(felFaceInfo.y);return texelFetch(felFaceData,ivec2(i-(i/W)*W,i/W),0).xyz;}
#endif`,
      CUSTOM_VERTEX_UPDATE_POSITION: `
#ifdef FEL_FACERIG
if(felFaceS.w>0.5){
  int felV=gl_VertexID-int(felFaceInfo.z+0.5);int felW0=int(felFaceInfo.y);
  float felRow=felFaceInfo.w>-0.5?felFaceInfo.w+float(felV):texelFetch(felFaceRows,ivec2(felV-(felV/felW0)*felW0,felV/felW0),0).r;
  if(felRow>-0.5){
    int felR=int(felRow+0.5);int felT2=int(felFaceInfo.x+0.5)*2;
    vec4 felTs[3];felTs[0]=felFaceT0;felTs[1]=felFaceT1;felTs[2]=felFaceT2;
    vec4 felWs[3];felWs[0]=felFaceW0;felWs[1]=felFaceW1;felWs[2]=felFaceW2;
    for(int k=0;k<${FACE_MAX_ACTIVE};k++){
      if(float(k)>=felFaceS.w)break;
      int felI=felR*felT2+int(felTs[k/4][k-(k/4)*4]+0.5)*2;float felWt=felWs[k/4][k-(k/4)*4];
      positionUpdated+=felFaceFetch(felI)*felFaceS.xyz*felWt;
#ifdef NORMAL
      normalUpdated+=felFaceFetch(felI+1)*felWt;
#endif
    }
  }
}
#endif`,
    };
  }
}
RegisterClass('BABYLON.FaceRigPlugin', FaceRigPlugin);

/** Give a material the face plugin (idempotent). False for a material it cannot take (not PBR). */
export function rigMaterial(mat: Material | null | undefined): boolean {
  if (!(mat instanceof PBRMaterial)) return false;
  if (!mat.pluginManager?.getPlugin(PLUGIN)) { try { new FaceRigPlugin(mat); } catch { return false; } }
  return true;
}

// ── the parts' materials (one set per scene) ───────────────────────────────────────────────────────────────────────────────
interface PartMats { cornea: PBRMaterial; occlusion: PBRMaterial; teeth: PBRMaterial; lashes: PBRMaterial }
const partMats = new WeakMap<Scene, PartMats>();
function materialsFor(scene: Scene): PartMats {
  const have = partMats.get(scene);
  if (have && scene.materials.includes(have.cornea)) return have;
  const mk = (name: string): PBRMaterial => { const m = new PBRMaterial(name, scene); m.metallic = 0; m.metadata = { felShaded: true, felBrows: true }; return m; };
  // the cornea: a clear wet shell (the reflection is what reads; almost no colour of its own)
  const cornea = mk('eyes.cornea');
  cornea.albedoColor = new Color3(1, 1, 1); cornea.alpha = 0.08; cornea.roughness = 0.03;
  cornea.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; cornea.environmentIntensity = 1.4; cornea.specularIntensity = 1.2;
  // the lid occlusion and tear line: vertex colour and alpha (dark under the upper lid, a wet light line along the lower)
  const occlusion = mk('eyes.occlusion');
  occlusion.albedoColor = new Color3(1, 1, 1); occlusion.roughness = 0.22;
  occlusion.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; occlusion.zOffset = -1;
  // teeth, gums and tongue (the atlas): wet enamel
  const teeth = mk('teeth');
  teeth.albedoTexture = new Texture(`${FACE_RIG_DIR}teeth.webp`, scene, false, false); teeth.roughness = 0.32; teeth.albedoColor = new Color3(1.25, 1.2, 1.15);
  // the lashes: the card's alpha, near-black
  const lashes = mk('hair.brows');
  const lt = new Texture(`${FACE_RIG_DIR}lashes.webp`, scene, false, false); lt.hasAlpha = true;
  lashes.albedoTexture = lt; lashes.useAlphaFromAlbedoTexture = true; lashes.albedoColor = new Color3(0.07, 0.055, 0.045);
  lashes.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; lashes.backFaceCulling = false; lashes.twoSidedLighting = true;
  lashes.roughness = 0.6; lashes.zOffset = -2;
  const out = { cornea, occlusion, teeth, lashes };
  for (const m of Object.values(out)) rigMaterial(m);
  partMats.set(scene, out);
  scene.onDisposeObservable.addOnce(() => partMats.delete(scene));
  return out;
}

// ── per body ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface FaceRigHandle {
  /** The shape names, in weight order. */
  readonly names: readonly string[];
  /** The weights (0..1) by name order; faceLife writes them, the rig uploads the strongest each frame. */
  readonly weights: Float32Array;
  index(name: string): number;
  /** The parts made for this body (desktop and TV), for probes. */
  readonly parts: readonly Mesh[];
  readonly phone: boolean;
  /** how far each eye-look shape turns its eye (degrees) */
  readonly eyeLookDeg: Readonly<Record<string, number>>;
  /** true when this body got geometric eyeballs (their look is the shapes, not eyeLife's UV shift) */
  readonly eyeballs: boolean;
  dispose(): void;
}

const vec = (P: ArrayLike<number>, i: number) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

/** The skin mesh of a MakeHuman body (a `skin…` material, the pack's vertex count), or null. */
export function rigSkinOf(meshes: readonly AbstractMesh[], verts: number, lod = false): Mesh | null {
  for (const m of meshes) {
    if (!(m instanceof Mesh) || !m.skeleton || !m.material || !/^skin/i.test(m.material.name)) continue;
    const n = m.getTotalVertices();
    if (n === verts || (lod && n > verts * 0.04 && n < verts)) return m;
  }
  return null;
}

/** Pure: each vertex of a LOD skin (its UVs) → the full body's vertex with the same UV (−1 when none is within `tol`). The LOD build
 *  (meshoptimizer) keeps a subset of the body's own vertices, so their UVs are the body's, to the files' quantization. */
export function lodVertexMap(lodUv: ArrayLike<number>, bodyUv: ArrayLike<number>, tol = 2e-3): Int32Array {
  const G = 256; const grid = new Map<number, number[]>();
  const nb = bodyUv.length / 2;
  for (let i = 0; i < nb; i++) { const k = Math.floor(bodyUv[i * 2] * G) * 4096 + Math.floor(bodyUv[i * 2 + 1] * G); (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); }
  const n = lodUv.length / 2; const out = new Int32Array(n).fill(-1);
  for (let v = 0; v < n; v++) {
    const u = lodUv[v * 2], w = lodUv[v * 2 + 1]; const cu = Math.floor(u * G), cw = Math.floor(w * G); let best = tol;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of grid.get((cu + a) * 4096 + cw + b) ?? []) {
      const d = Math.hypot(bodyUv[i * 2] - u, bodyUv[i * 2 + 1] - w); if (d < best) { best = d; out[v] = i; }
    }
  }
  return out;
}

/** Mesh → mesh space through the Head bone of each mesh's own skeleton (two parts of one file need not share their quantized space). */
function spaceMap(from: AbstractMesh, to: Mesh): ((p: number[]) => number[]) | null {
  const hf = from.skeleton && findBone(from.skeleton, 'Head'), ht = to.skeleton && findBone(to.skeleton, 'Head');
  if (!hf || !ht) return null;
  const M = hf.getAbsoluteInverseBindMatrix().multiply(Matrix.Invert(ht.getAbsoluteInverseBindMatrix()));
  const v = new Vector3();
  return (p) => { Vector3.TransformCoordinatesFromFloatsToRef(p[0], p[1], p[2], M, v); return [v.x, v.y, v.z]; };
}

/** The skin's positions with the Creator's own morphs applied (the identity pipe has set them by the first frame). */
function shapedPositions(skin: Mesh): Float32Array {
  const P = Float32Array.from(skin.getVerticesData(VertexBuffer.PositionKind) ?? []);
  const mgr = skin.morphTargetManager;
  if (mgr) for (let t = 0; t < mgr.numTargets; t++) {
    const tg = mgr.getTarget(t); const w = tg.influence; const tp = tg.getPositions();
    if (!tp || Math.abs(w) < 1e-4) continue;
    for (let i = 0; i < P.length; i++) P[i] += (tp[i] - P[i]) * w;
  }
  return P;
}
const morphSig = (skin: Mesh): string => { const m = skin.morphTargetManager; if (!m) return ''; let s = ''; for (let t = 0; t < m.numTargets; t++) s += `${m.getTarget(t).influence.toFixed(3)},`; return s; };

/**
 * Put the face rig on a body. Null when the body is not one the pack fits (another topology, no Head) or the pack will not load.
 * Desktop and TV build the parts; a phone only rigs the skin. `brows` are the art-p1 brow meshes of this body (they follow the brows'
 * shapes), `browRows` their binding (heroBrowsData), `eyes` the body's own eye meshes (the eyeballs wear their material; hidden).
 */
export async function mountFaceRig(scene: Scene, meshes: readonly AbstractMesh[], o: {
  tier: string; browRows?: BoundRows; brows?: readonly Mesh[]; eyes?: readonly AbstractMesh[];
  /** the body's own skeleton (CharacterLibrary's): the phone's merged body draws on it, not on the skin's copy of the rig */
  skeleton?: Skeleton;
}): Promise<FaceRigHandle | null> {
  const pack = await prefetchFaceRig();
  if (!pack || scene.isDisposed) return null;
  const skin = rigSkinOf(meshes, pack.bodyVerts, !!pack.uv);
  const sk = skin?.skeleton; const head = sk ? findBone(sk, 'Head') : null;
  if (!skin || !sk || !head) return null;
  const phone = o.tier === 'mobile';
  // a LOD file (perf.autoLod): its vertices are a subset of the body's, found by UV; it gets the skin's shapes only, no parts
  const lod = skin.getTotalVertices() !== pack.bodyVerts;
  const lodMap = lod ? lodVertexMap(skin.getVerticesData(VertexBuffer.UVKind) ?? [], pack.uv!) : null;
  if (lodMap && lodMap.filter((x) => x >= 0).length < lodMap.length * 0.9) return null;   // not this body's LOD after all
  let rig = sceneRigs.get(scene);
  if (!rig || rig.phone !== phone) {
    rig = buildTexture(scene, pack, phone, phone ? [] : (o.browRows ?? []));
    sceneRigs.set(scene, rig);
    const r = rig; scene.onDisposeObservable.addOnce(() => { r.tex.dispose(); r.blankRows.dispose(); sceneRigs.delete(scene); });
  }
  // the body's scale: base decimetres → its mesh units, fitted on the head and neck
  let P = shapedPositions(skin);
  const headSel: number[] = [];
  let basePos = pack.basePos;
  if (lodMap) {   // the base positions in the LOD's own order (a vertex with no match stays out of the fit)
    basePos = new Float32Array(lodMap.length * 3);
    lodMap.forEach((g, v) => { if (g >= 0) for (let k = 0; k < 3; k++) basePos[v * 3 + k] = pack.basePos[g * 3 + k]; });
    lodMap.forEach((g, v) => { if (g >= 0 && basePos[v * 3 + 1] > 6.2) headSel.push(v); });
  } else for (let i = 0; i < pack.bodyVerts; i++) if (pack.basePos[i * 3 + 1] > 6.2) headSel.push(i);
  const { s } = fitAxisScale(basePos, P, headSel);
  // the skin's rows (the geometry is shared by every clone of the file: one lookup for all of them)
  const rowsTex = rowTexture(scene, skin, lodMap ? Float32Array.from(lodMap, (g) => (g >= 0 ? pack.bodyRow[g] : -1)) : Float32Array.from(pack.bodyRow));
  const state: BodyRig = { s, act: new Float32Array(FACE_MAX_ACTIVE), w: new Float32Array(FACE_MAX_ACTIVE), n: 0, scene, skin, rows: rowsTex };
  bySkeleton.set(sk, state);
  const bodySk = o.skeleton && o.skeleton !== sk ? o.skeleton : null;
  if (bodySk) bySkeleton.set(bodySk, state);
  rigMaterial(skin.material);
  const made: Mesh[] = []; const hidden: AbstractMesh[] = [];
  const headIdx = head.getIndex();
  let placeParts: (() => void) | null = null;
  let srcEye: AbstractMesh | null = null;   // the body's own eyeballs (their material is the new eyeballs')
  if (!phone && !lod) {
    const mats = materialsFor(scene);
    // the eyeballs to fit to: a mesh whose two halves are each about as tall as wide (a forge rival's brow card rides under the same
    // `eyes` name and material, flat and wide — measured on the first rival pictures: the new eyes sat at the brows), fewest vertices first
    const round = (m: AbstractMesh): boolean => {
      const P = m.getVerticesData(VertexBuffer.PositionKind); if (!P) return false;
      return ([0, 1] as const).every((side) => {
        let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity], n = 0;
        for (let i = 0; i + 2 < P.length; i += 3) { if ((P[i] > 0 ? 0 : 1) !== side) continue; n++; lo = [Math.min(lo[0], P[i]), Math.min(lo[1], P[i + 1])]; hi = [Math.max(hi[0], P[i]), Math.max(hi[1], P[i + 1])]; }
        const w = hi[0] - lo[0], h = hi[1] - lo[1];
        return n >= 8 && w > 0 && h / w > 0.6 && h / w < 1.6;
      });
    };
    const eyeMesh = [...(o.eyes ?? [])].filter((m) => m.getTotalVertices() > 0 && m.getTotalVertices() < 400 && !/brow/i.test(m.name))
      .sort((a, b) => a.getTotalVertices() - b.getTotalVertices()).find(round) ?? null;
    srcEye = eyeMesh;
    const toSkin = eyeMesh ? spaceMap(eyeMesh, skin) : null;
    const eyeP = eyeMesh?.getVerticesData(VertexBuffer.PositionKind) ?? null;
    const boxes = eyeP && toSkin ? [eyeBoxOf(eyeP, 0, toSkin), eyeBoxOf(eyeP, 1, toSkin)] : [null, null];
    const partPos = (p: FaceRigPart, out: Float32Array) => {
      for (let v = 0; v < p.verts; v++) {
        if (p.place === 'eye') {
          const e = p.eye ? p.eye[v] : 0; const b = boxes[e]; const bb = pack.eyes[e];
          for (let k = 0; k < 3; k++) {
            out[v * 3 + k] = b ? b.c[k] + (b.r / bb.r) * (p.pos[v * 3 + k] - bb.c[k]) : s[k] * p.pos[v * 3 + k];
          }
        } else if (p.idwI && p.idwW) {
          for (let k = 0; k < 3; k++) out[v * 3 + k] = 0;
          for (let j = 0; j < pack.idwK; j++) {
            const g = p.idwI[v * pack.idwK + j], w = p.idwW[v * pack.idwK + j];
            for (let k = 0; k < 3; k++) out[v * 3 + k] += w * (P[g * 3 + k] + s[k] * (p.pos[v * 3 + k] - pack.basePos[g * 3 + k]));
          }
        }
      }
    };
    const built: { p: FaceRigPart; m: Mesh }[] = [];
    for (const p of pack.parts) {
      if (p.place === 'eye' && !boxes[0]) continue;   // no eyes of its own to fit to: no new eyes either
      const pos = new Float32Array(p.verts * 3); partPos(p, pos);
      const m = new Mesh(`__felFace_${p.name}_${skin.uniqueId}`, scene);
      const vd = new VertexData(); const idx = Array.from(p.idx);
      const nrm = new Float32Array(pos.length); VertexData.ComputeNormals(pos, idx, nrm);
      vd.positions = pos; vd.normals = nrm; vd.uvs = Float32Array.from(p.uv); vd.indices = idx;
      const mi = new Float32Array(p.verts * 4), mw = new Float32Array(p.verts * 4);
      for (let i = 0; i < p.verts; i++) { mi[i * 4] = headIdx; mw[i * 4] = 1; }
      vd.matricesIndices = mi; vd.matricesWeights = mw;
      if (p.name === 'occlusion') vd.colors = occlusionColours(p);
      vd.applyToMesh(m, true);
      m.skeleton = sk; m.numBoneInfluencers = 1; m.parent = skin; m.isPickable = false; m.receiveShadows = true;
      if (p.name === 'occlusion') m.hasVertexAlpha = true;
      m.metadata = { felNoInk: true, felBrows: true, felFacePart: p.name, felFaceRowOffset: p.rowOffset };
      const bb = skin.getBoundingInfo(); m.setBoundingInfo(new BoundingInfo(bb.minimum.clone(), bb.maximum.clone()));
      if (p.name === 'eyeballs') m.material = eyeMesh?.material ?? null;
      else m.material = p.name === 'cornea' ? mats.cornea : p.name === 'occlusion' ? mats.occlusion : p.name === 'mouth' ? mats.teeth : mats.lashes;
      rigMaterial(m.material);
      made.push(m); built.push({ p, m });
    }
    // the old eyes hide under the new ones; art-p1's drawn lashes give way to the lash cards
    if (built.some((b) => b.p.name === 'eyeballs')) for (const e of o.eyes ?? []) if (e.isVisible && (e === eyeMesh || (!/brow/i.test(e.name) && round(e)))) { e.isVisible = false; hidden.push(e); }
    for (const b of o.brows ?? []) if (/Lashes/.test(b.name) && b.isVisible) { b.isVisible = false; hidden.push(b); }
    // the brows read their own rows (bound to the skin like the brows themselves)
    for (const b of o.brows ?? []) if (/Brows/.test(b.name) && o.browRows && b.getTotalVertices() === o.browRows.length) {
      b.metadata = { ...(b.metadata ?? {}), felFaceRowOffset: rig!.browOffset };
      rigMaterial(b.material);
    }
    placeParts = () => {
      for (const { p, m } of built) {
        const pos = new Float32Array(p.verts * 3); partPos(p, pos);
        m.updateVerticesData(VertexBuffer.PositionKind, pos);
        const nrm = new Float32Array(pos.length); VertexData.ComputeNormals(pos, Array.from(p.idx), nrm); m.updateVerticesData(VertexBuffer.NormalKind, nrm);
      }
    };
  }
  // every variant compiles now, inside the load (never mid-play)
  for (const m of [skin, ...made]) { try { void m.material?.forceCompilationAsync(m).catch(() => undefined); } catch { /* a headless engine */ } }
  const weights = new Float32Array(pack.names.length);
  let sig = morphSig(skin);
  const eyeMat = made.find((m) => m.metadata?.felFacePart === 'eyeballs');
  const obs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    const act = activeShapes(weights, rig!.slotOf);
    state.n = act.length;
    for (let i = 0; i < FACE_MAX_ACTIVE; i++) { state.act[i] = act[i]?.[0] ?? 0; state.w[i] = act[i]?.[1] ?? 0; }
    // the Creator's shapes moved (a Closet drag): the parts follow; the identity's eye clone changed: the eyeballs wear it
    const now = morphSig(skin);
    if (now !== sig && placeParts) { sig = now; P = shapedPositions(skin); placeParts(); }
    if (eyeMat && srcEye && srcEye.material && eyeMat.material !== srcEye.material) { eyeMat.material = srcEye.material; rigMaterial(eyeMat.material); }
  });
  const names = pack.names;
  return {
    names, weights, parts: made, phone, eyeLookDeg: pack.eyeLookDeg, eyeballs: !!eyeMat,
    index: (n) => names.indexOf(n),
    dispose() {
      scene.onBeforeRenderObservable.remove(obs);
      bySkeleton.delete(sk); if (bodySk) bySkeleton.delete(bodySk);
      for (const h of hidden) if (!h.isDisposed()) h.isVisible = true;
      for (const m of made) { try { m.dispose(false, false); } catch { /* gone with the scene */ } }
      made.length = 0;
    },
  };
}

/** The occlusion strip's colours: under the upper lid a soft shadow, along the lower lid a wet light line; rows fade inward. */
function occlusionColours(p: FaceRigPart): Float32Array {
  const c = new Float32Array(p.verts * 4);
  // rows are laid three per margin vertex: tucked (0), at the margin (1), inward (2); v = row / 2
  let cy = [0, 0], cn = [0, 0];
  for (let v = 0; v < p.verts; v++) { const e = p.eye ? p.eye[v] : 0; cy[e] += p.pos[v * 3 + 1]; cn[e]++; }
  cy = cy.map((x, i) => x / Math.max(1, cn[i]));
  for (let v = 0; v < p.verts; v++) {
    const e = p.eye ? p.eye[v] : 0; const row = v % 3; const upper = p.pos[v * 3 + 1] > cy[e];
    const a = row === 2 ? 0 : row === 1 ? (upper ? 0.62 : 0.45) : (upper ? 0.85 : 0.6);
    if (upper) c.set([0.02, 0.015, 0.012, a], v * 4); else c.set([0.92, 0.78, 0.74, a * 0.8], v * 4);
  }
  return c;
}
