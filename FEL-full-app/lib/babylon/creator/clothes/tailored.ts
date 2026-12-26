// A TAILORED OUTFIT ON A BODY (2026-12-26, docs/OUTFITS.md §6). The Babylon half of lib/outfits/tailored.ts: the outfit's file
// (cut in Blender by scripts/avatar/outfits/build.py, one per kit body) drawn as ONE skinned mesh with ONE material on the body's
// own skeleton, in place of the outfit's code-built stand-in. Like renderClothes: never in spawn.meshes, never pickable, nothing it
// does moves a bone, disposed with the body's root.
//
// THE FILE is an ordinary skinned GLB (the intake contract, scripts/art/outfitCheck.ts): Kit_<slot>_<id> meshes on the body's 22
// joints, sharing one base / normal / ORM atlas. It is read here directly (the garment-set reader's way), not through the glTF
// loader: the game wants one mesh on the BODY's skeleton, not a second skeleton to keep in step.
// THE COLOURS. The base map is neutral cloth; TEXCOORD_1.x of each vertex names its colour class (lib/outfits/tailored.ts
// TAILORED_CHANNELS) and the player's colour for it is a vertex colour, so a colour change rewrites one buffer.
// THE SKIN UNDER IT is not drawn: the file says where the outfit's open edges are (below the collar, inside the glove's knuckle
// line), measured in the body's rest space, so the rule holds on the phone body's coarser mesh too.
// THE CREATOR'S BULK (2026-12-26, docs/OUTFITS.md §9 "the bulk map"). The file may say where each vertex is held on the body
// (`_FEL_ANCHOR`: for cloth the skin nearest to it, for a hard piece ONE point for the whole piece). The body's own bulk offset at the
// body vertex nearest that anchor is added to the vertex, so cloth swells with the body under it and a buckle moves whole. A
// file without the map, or a body the anchors do not lie on, is NOT drawn on a bulked body: the built stand-in is (planTailored).
// THE SWING (2026-12-26, docs/OUTFITS.md §9 "Swing"). The file may carry chains for its skirt (`_FEL_SWING_J/_W`, felOutfit.swing).
// While closet.outfitSwing is on (the stand-in's own switch; ships 0), the mesh is skinned on a PRIVATE skeleton
// (tailoredSwing.ts): the body's matrices copied, the outfit's swing bones after them. The body's rig is never written. The
// stand-in's swinging strips are then NOT drawn (the plan hands back the doc without them): one swing, not two.
// THE FILE ARRIVES LATER. Until it has, and if it never does, the code-built pieces are drawn exactly as before.
import { BoundingInfo, Mesh, PBRMaterial, Texture, VertexBuffer, VertexData } from '@babylonjs/core';
import type { AbstractMesh, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import type { CreatorDoc } from '../../../creator/look/doc';
import { TAILORED_CHANNELS, tailoredLook, type RGB3, type TailoredLook } from '../../../outfits/tailored';
import { closetOutfitSwingOn, closetTailoredOn } from '../../../outfits/switches';
import type { OutfitBodyKind } from '../../../outfits/types';
/** The tailored cloth's depth bias: constant units only (see the material below). */
export const TAILORED_Z_UNITS = -2;
import { geometryKey, restSkin } from '../paint/surfaceMap';
import { bodyMeshOf, measureBody, prepFor, tableFor } from '../shape/renderShape';
import { shapeDelta, tableIsNeutral } from '../shape/inflate';
import { effectiveShape } from '../../../creator/look/shape';
import { playContextOf } from '../../core/playFrame';
import { clothFieldOf } from './bodyField';
import { buildTailoredSwing, swingDefOk, type TailoredSwing, type TailoredSwingDef } from './tailoredSwing';

export interface TailoredFile {
  id: string;
  /** rest space, metres */
  positions: Float32Array; normals: Float32Array; uv: Float32Array;
  /** per vertex: an index into TAILORED_CHANNELS */
  channel: Uint8Array;
  joints: Float32Array; weights: Float32Array; jointNames: string[]; indices: Uint32Array;
  /** the skin is not drawn below neckY (or out past neckX, where the arms are) and inside |x| < handX (rest space, metres) */
  hide: { neckY: number; neckX: number; handX: number };
  images: Record<'base' | 'normal' | 'orm', { mime: string; bytes: Uint8Array }>;
  /** the bulk map: per vertex, the point of the body it is held on (rest space, metres); null in a file that has none */
  anchor: Float32Array | null;
  /** the swing: per vertex up to four of the outfit's own swing bones and their weights (the weights add up to the share of the
   *  vertex that swings), and the chains and capsules; null in a file that has none */
  swing: { joints: Float32Array; weights: Float32Array; def: TailoredSwingDef } | null;
}

/** The vertex attribute a file's bulk map is in (VEC3 float, the same space as POSITION). */
export const BULK_ATTRIBUTE = '_FEL_ANCHOR';
/** The vertex attributes a file's swing is in (both VEC4: unsigned bytes, the weights normalized; floats are read too): swing bone numbers, and their weights. */
export const SWING_ATTRIBUTES = ['_FEL_SWING_J', '_FEL_SWING_W'] as const;
const NCOMP: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
/** Read a tailored outfit file. Pure: bytes in, arrays out. Throws on anything that is not one. */
export function parseTailored(buf: ArrayBuffer): TailoredFile {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  const jl = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const binOff = 20 + jl + 8, binLen = dv.getUint32(20 + jl, true);
  const info = json.scenes?.[json.scene ?? 0]?.extras?.felOutfit as { id: string; hide: { neckY: number; neckX: number; handX: number }; channels: string[]; local: { scale: number; offset: number[] }; swing?: TailoredSwingDef } | undefined;
  if (!info?.hide || !info.local) throw new Error('not a tailored outfit (no felOutfit)');
  const read = (i: number): Float32Array => {
    const a = json.accessors[i], n = NCOMP[a.type], bv = json.bufferViews[a.bufferView];
    const base = binOff + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), size = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1;
    const stride = bv.byteStride ?? n * size, out = new Float32Array(a.count * n), unit = a.normalized ? (a.componentType === 5123 ? 1 / 65535 : a.componentType === 5121 ? 1 / 255 : 1) : 1;
    if (base + (a.count - 1) * stride + n * size > binOff + binLen) throw new Error('accessor past the end');
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
      const o = base + k * stride + c * size;
      out[k * n + c] = a.componentType === 5126 ? dv.getFloat32(o, true) : a.componentType === 5125 ? dv.getUint32(o, true) : (a.componentType === 5123 ? dv.getUint16(o, true) : dv.getUint8(o)) * unit;
    }
    return out;
  };
  const parts: { P: Float32Array; N: Float32Array; UV: Float32Array; C: Float32Array; J: Float32Array; W: Float32Array; I: Float32Array; A: Float32Array | null; SJ: Float32Array | null; SW: Float32Array | null }[] = [];
  let jointNames: string[] = [];
  for (const node of json.nodes as { mesh?: number; skin?: number }[]) {
    if (node.mesh == null || node.skin == null) continue;
    jointNames = (json.skins[node.skin].joints as number[]).map((j) => json.nodes[j].name as string);
    for (const p of json.meshes[node.mesh].primitives) {
      const at = p.attributes;
      parts.push({ P: read(at.POSITION), N: read(at.NORMAL), UV: read(at.TEXCOORD_0), C: read(at.TEXCOORD_1), J: read(at.JOINTS_0), W: read(at.WEIGHTS_0), I: read(p.indices), A: at[BULK_ATTRIBUTE] != null ? read(at[BULK_ATTRIBUTE]) : null, SJ: at[SWING_ATTRIBUTES[0]] != null ? read(at[SWING_ATTRIBUTES[0]]) : null, SW: at[SWING_ATTRIBUTES[1]] != null ? read(at[SWING_ATTRIBUTES[1]]) : null });
    }
  }
  if (!parts.length) throw new Error('no skinned mesh');
  const nv = parts.reduce((s, p) => s + p.P.length / 3, 0), ni = parts.reduce((s, p) => s + p.I.length, 0);
  const out: TailoredFile = {
    id: info.id, positions: new Float32Array(nv * 3), normals: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), channel: new Uint8Array(nv),
    joints: new Float32Array(nv * 4), weights: new Float32Array(nv * 4), jointNames, indices: new Uint32Array(ni), hide: info.hide, images: {} as TailoredFile['images'],
    anchor: parts.every((p) => p.A && p.A.length === p.P.length) ? new Float32Array(nv * 3) : null,
    swing: info.swing && parts.every((p) => p.SJ && p.SW && p.SJ.length === (p.P.length / 3) * 4 && p.SW.length === p.SJ.length) ? { joints: new Float32Array(nv * 4), weights: new Float32Array(nv * 4), def: info.swing } : null,
  };
  // the file's own channel order -> ours (a file with a name we do not know draws it `fixed`)
  const chan = info.channels.map((c) => Math.max(0, (TAILORED_CHANNELS as readonly string[]).indexOf(c) < 0 ? TAILORED_CHANNELS.indexOf('fixed') : (TAILORED_CHANNELS as readonly string[]).indexOf(c)));
  const s = info.local.scale, o = info.local.offset;
  let v0 = 0, i0 = 0;
  for (const p of parts) {
    const n = p.P.length / 3;
    for (let k = 0; k < n; k++) {
      for (let c = 0; c < 3; c++) out.positions[(v0 + k) * 3 + c] = p.P[k * 3 + c] * s + o[c];
      if (out.anchor && p.A) for (let c = 0; c < 3; c++) out.anchor[(v0 + k) * 3 + c] = p.A[k * 3 + c] * s + o[c];
      out.channel[v0 + k] = chan[Math.min(chan.length - 1, Math.max(0, Math.floor(p.C[k * 2] * chan.length)))];
    }
    if (out.swing && p.SJ && p.SW) { out.swing.joints.set(p.SJ, v0 * 4); out.swing.weights.set(p.SW, v0 * 4); }
    out.normals.set(p.N, v0 * 3); out.uv.set(p.UV, v0 * 2); out.joints.set(p.J, v0 * 4); out.weights.set(p.W, v0 * 4);
    for (let k = 0; k < p.I.length; k++) out.indices[i0 + k] = p.I[k] + v0;
    v0 += n; i0 += p.I.length;
  }
  const tex = json.textures as { name?: string; source: number }[];
  for (const t of tex) {
    const img = json.images[t.source], bv = json.bufferViews[img.bufferView];
    const key = (t.name ?? img.name) as 'base' | 'normal' | 'orm';
    out.images[key] = { mime: img.mimeType, bytes: new Uint8Array(buf, binOff + (bv.byteOffset ?? 0), bv.byteLength) };
  }
  for (const k of ['base', 'normal', 'orm'] as const) if (!out.images[k]) throw new Error(`no ${k} map`);
  // a swing that names a bone past its own chains, or a chain of the wrong length, is no swing (the file still draws, by the body)
  if (out.swing) { const nb = out.swing.def.chains?.length * out.swing.def.links; if (!swingDefOk(out.swing.def, () => true) || out.swing.joints.some((j, k) => out.swing!.weights[k] > 0 && !(j >= 0 && j < nb))) out.swing = null; }
  return out;
}

/** Which skin vertices the outfit covers (1 = not drawn), from the body's own rest positions. Pure. */
export function tailoredHide(rest: ArrayLike<number>, hide: { neckY: number; neckX: number; handX: number }): Uint8Array {
  const n = Math.floor(rest.length / 3), out = new Uint8Array(n);
  for (let v = 0; v < n; v++) { const ax = Math.abs(rest[v * 3]); out[v] = (rest[v * 3 + 1] < hide.neckY || ax > hide.neckX) && ax < hide.handX ? 1 : 0; }
  return out;
}

/** The vertex colours for a palette: RGBA per vertex. Pure. */
export function tailoredColours(channel: Uint8Array, colours: TailoredLook['colours']): Float32Array {
  const pal: RGB3[] = TAILORED_CHANNELS.map((c) => colours[c]);
  const out = new Float32Array(channel.length * 4);
  for (let v = 0; v < channel.length; v++) { const c = pal[channel[v]] ?? [1, 1, 1]; out[v * 4] = c[0]; out[v * 4 + 1] = c[1]; out[v * 4 + 2] = c[2]; out[v * 4 + 3] = 1; }
  return out;
}

// ── the bulk map ──
/** A body whose vertices are this far (mean, metres) from the file's anchors is not the body the file was cut on: bulked, it is not
 *  drawn there. Measured 2026-12-26 (anchors are points ON the skin, the measure is to the nearest VERTEX): the kit body the file
 *  was cut on 5.7 to 6.4 mm (desktop, phone and both re-rigged female files are one mesh), its lod1 7 to 8, lod2 10.6 to 12.1,
 *  lod3 17 to 20; the OTHER kit body 21.8 to 24.7 mm. */
export const BULK_FIT_MAX_M = 0.015;
/** For each anchor, the body vertex nearest to it (a uniform grid over the body's rest positions), and how far that is. Pure. */
export function nearestBodyVertices(anchor: ArrayLike<number>, bodyP: ArrayLike<number>, cell = 0.03): { index: Uint32Array; mean: number } {
  const nb = Math.floor(bodyP.length / 3), na = Math.floor(anchor.length / 3), index = new Uint32Array(na);
  const grid = new Map<number, number[]>();
  const key = (x: number, y: number, z: number): number => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  for (let v = 0; v < nb; v++) {
    const k = key(Math.floor(bodyP[v * 3] / cell), Math.floor(bodyP[v * 3 + 1] / cell), Math.floor(bodyP[v * 3 + 2] / cell));
    const l = grid.get(k); if (l) l.push(v); else grid.set(k, [v]);
  }
  let sum = 0;
  for (let a = 0; a < na; a++) {
    const x = anchor[a * 3], y = anchor[a * 3 + 1], z = anchor[a * 3 + 2];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let best = -1, bd = Infinity;
    // rings of cells outward until a ring holds nothing nearer than what is already found
    for (let r = 0; r <= 12 && (best < 0 || (r - 1) * cell < Math.sqrt(bd)); r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
        const l = grid.get(key(cx + i, cy + j, cz + k)); if (!l) continue;
        for (const v of l) { const dx = bodyP[v * 3] - x, dy = bodyP[v * 3 + 1] - y, dz = bodyP[v * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = v; } }
      }
    }
    index[a] = best < 0 ? 0 : best; sum += best < 0 ? 1 : Math.sqrt(bd);
  }
  return { index, mean: na ? sum / na : 0 };
}
/** The cloth swells a little more than the skin under it (a share of the body's offset on top): a collar band 5 mm off the neck
 *  otherwise lets specks of a 1.6 neck through where the evening-out took a little off (measured on the rig, girth 1.6). */
export const BULK_EASE = 1.12;
/** How many times the carried offsets are evened out over the outfit's own surface (see bulkedPositions). */
export const BULK_SMOOTH_PASSES = 10;
export interface TailoredSeams { /** per vertex: its welded point */ weld: Uint32Array; /** welded points; neighbours of point k are list[start[k]..start[k+1]) */ count: number; start: Uint32Array; list: Uint32Array }
/** The outfit's own surface: vertices at one place welded (a UV seam is not a tear), and each welded point's neighbours. Pure. */
export function tailoredSeams(P: ArrayLike<number>, indices: ArrayLike<number>): TailoredSeams {
  const nv = Math.floor(P.length / 3), weld = new Uint32Array(nv), ids = new Map<string, number>();
  for (let v = 0; v < nv; v++) {
    const k = `${Math.round(P[v * 3] * 1e4)},${Math.round(P[v * 3 + 1] * 1e4)},${Math.round(P[v * 3 + 2] * 1e4)}`;
    let id = ids.get(k); if (id === undefined) { id = ids.size; ids.set(k, id); }
    weld[v] = id;
  }
  const count = ids.size, sets: Set<number>[] = Array.from({ length: count }, () => new Set<number>());
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = weld[indices[t]], b = weld[indices[t + 1]], c = weld[indices[t + 2]];
    if (a !== b) { sets[a].add(b); sets[b].add(a); } if (b !== c) { sets[b].add(c); sets[c].add(b); } if (a !== c) { sets[a].add(c); sets[c].add(a); }
  }
  const start = new Uint32Array(count + 1); let n = 0;
  for (let k = 0; k < count; k++) { start[k] = n; n += sets[k].size; } start[count] = n;
  const list = new Uint32Array(n); n = 0;
  for (let k = 0; k < count; k++) for (const j of sets[k]) list[n++] = j;
  return { weld, count, start, list };
}
/**
 * The outfit's rest positions with the body's bulk added: each vertex takes the body's offset at its anchor's body vertex. Pure.
 * With `seams`, the offsets are first evened out over the outfit's own surface: two neighbours on a collar can be held on the neck
 * and on the shoulder, whose offsets differ, and taken raw that tears the cloth between them (measured at girth 1.6: a ragged
 * collar and holes at the bust). A hard piece is its own island with one offset throughout, so evening it out changes nothing.
 */
export function bulkedPositions(P: Float32Array, index: Uint32Array, bodyDelta: ArrayLike<number> | null, seams: TailoredSeams | null = null, passes = BULK_SMOOTH_PASSES): Float32Array {
  if (!bodyDelta) return P;
  const out = new Float32Array(P.length), nv = index.length;
  if (!seams) {
    for (let v = 0; v < nv; v++) { const b = index[v] * 3; out[v * 3] = P[v * 3] + bodyDelta[b] * BULK_EASE; out[v * 3 + 1] = P[v * 3 + 1] + bodyDelta[b + 1] * BULK_EASE; out[v * 3 + 2] = P[v * 3 + 2] + bodyDelta[b + 2] * BULK_EASE; }
    return out;
  }
  const { weld, count, start, list } = seams;
  let d = new Float32Array(count * 3), e = new Float32Array(count * 3);
  const seen = new Uint8Array(count);
  for (let v = 0; v < nv; v++) { const k = weld[v]; if (seen[k]) continue; seen[k] = 1; const b = index[v] * 3; d[k * 3] = bodyDelta[b]; d[k * 3 + 1] = bodyDelta[b + 1]; d[k * 3 + 2] = bodyDelta[b + 2]; }
  for (let pass = 0; pass < passes; pass++) {
    for (let k = 0; k < count; k++) {
      const n = start[k + 1] - start[k];
      if (!n) { e[k * 3] = d[k * 3]; e[k * 3 + 1] = d[k * 3 + 1]; e[k * 3 + 2] = d[k * 3 + 2]; continue; }
      let x = 0, y = 0, z = 0;
      for (let i = start[k]; i < start[k + 1]; i++) { const j = list[i] * 3; x += d[j]; y += d[j + 1]; z += d[j + 2]; }
      e[k * 3] = (d[k * 3] + x / n) / 2; e[k * 3 + 1] = (d[k * 3 + 1] + y / n) / 2; e[k * 3 + 2] = (d[k * 3 + 2] + z / n) / 2;
    }
    const t = d; d = e; e = t;
  }
  for (let v = 0; v < nv; v++) { const k = weld[v] * 3; out[v * 3] = P[v * 3] + d[k] * BULK_EASE; out[v * 3 + 1] = P[v * 3 + 1] + d[k + 1] * BULK_EASE; out[v * 3 + 2] = P[v * 3 + 2] + d[k + 2] * BULK_EASE; }
  return out;
}
type Fit = { index: Uint32Array; mean: number; seams: TailoredSeams };
const fits = new Map<string, Fit | null>();
function fitFor(body: Mesh, url: string, file: TailoredFile): Fit | null {
  const key = `${geometryKey(body)}|${url}`;
  if (fits.has(key)) return fits.get(key) ?? null;
  const prep = file.anchor ? prepFor(body) : null;
  const fit = prep && file.anchor ? { ...nearestBodyVertices(file.anchor, prep.field.P), seams: tailoredSeams(file.positions, file.indices) } : null;
  fits.set(key, fit);
  return fit;
}
/** The body's own bulk offsets here (rest space, per body vertex) and their signature; null when the body is not bulked. */
function bodyBulk(spawn: { root: TransformNode }, doc: CreatorDoc | null, body: Mesh): { delta: Float32Array; sig: string } | null {
  if (!doc?.shape) return null;
  const s = effectiveShape(doc.shape, playContextOf(spawn.root.getScene()?.metadata));
  const prep = prepFor(body), m = measureBody(body);
  if (!prep || !m) return null;
  const table = tableFor(prep, m, s);
  if (tableIsNeutral(table)) return null;
  return { delta: shapeDelta(prep.field, table), sig: JSON.stringify([s.girth, s.body.hands, s.body.feet]) };
}

// ── files: fetched and parsed once per URL; a failed file is not asked for again until the page reloads ──
type Loaded = { file: TailoredFile | null; done: boolean; waiters: Set<() => void> };
const files = new Map<string, Loaded>();
/** Tests and probes: hand a parsed file in for a URL (no fetch), or forget everything. */
export function primeTailored(url: string, file: TailoredFile | null): void { files.set(url, { file, done: true, waiters: new Set() }); }
export function resetTailored(): void { files.clear(); hides.clear(); fits.clear(); }
function fileFor(url: string, onReady: () => void): TailoredFile | null {
  let l = files.get(url);
  if (!l) {
    l = { file: null, done: false, waiters: new Set() };
    files.set(url, l);
    const entry = l;
    const finish = (f: TailoredFile | null): void => { entry.file = f; entry.done = true; const w = [...entry.waiters]; entry.waiters.clear(); if (f) for (const cb of w) { try { cb(); } catch { /* a body that has gone */ } } };
    if (typeof fetch !== 'function') finish(null);
    else fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`)))).then((b) => finish(parseTailored(b)))
      .catch((e: unknown) => { console.warn(`[FEL-OUTFIT] tailored file ${url} did not load, the built set stays: ${String((e as Error)?.message ?? e).slice(0, 120)}`); finish(null); });
  }
  if (!l.done) l.waiters.add(onReady);
  return l.file;
}

const hides = new Map<string, Uint8Array>();
function hideFor(body: Mesh, url: string, file: TailoredFile): Uint8Array | null {
  const key = `${geometryKey(body)}|${url}`;
  let h = hides.get(key);
  if (!h) { const skin = restSkin(body); if (!skin) return null; h = tailoredHide(skin.P, file.hide); hides.set(key, h); }
  return h;
}

interface State { mesh: Mesh | null; mat: PBRMaterial | null; url: string; colourKey: string; hooked: boolean; textures: Texture[]; bulkSig: string; swing: TailoredSwing | null }
const states = new WeakMap<TransformNode, State>();
/** The tailored mesh on a body (null when it wears none). */
/** The swing on a body's tailored outfit (null when it wears none, or it does not swing). */
export function tailoredSwingOf(root: TransformNode): TailoredSwing | null { return states.get(root)?.swing ?? null; }
export function tailoredMeshOf(root: TransformNode): Mesh | null { const m = states.get(root)?.mesh ?? null; return m && !m.isDisposed() ? m : null; }
export const isTailoredMesh = (m: { metadata?: unknown } | null | undefined): boolean => !!(m?.metadata as { felTailored?: boolean } | null | undefined)?.felTailored;

function release(st: State): void {
  try { st.mesh?.dispose(false, false); } catch { /* gone with the scene */ }
  try { st.mat?.dispose(false, false); } catch { /* gone with the scene */ }
  for (const t of st.textures) { try { t.dispose(); } catch { /* gone */ } }
  st.swing?.dispose(); st.swing = null;
  st.mesh = null; st.mat = null; st.textures = []; st.url = ''; st.colourKey = ''; st.bulkSig = '';
}
function boneSlots(sk: Skeleton): Map<string, number> {
  const m = new Map<string, number>();
  sk.bones.forEach((b, i) => { const k = (b as unknown as { _index?: number })._index; m.set(b.name.replace(/^mixamorig:/, '').replace(/_[a-z]{1,2}\d+$/, ''), k != null && k >= 0 ? k : i); });
  return m;
}
function texture(scene: Scene, img: { mime: string; bytes: Uint8Array }, linear: boolean): Texture {
  const url = URL.createObjectURL(new Blob([img.bytes as unknown as BlobPart], { type: img.mime }));
  const done = (): void => { try { URL.revokeObjectURL(url); } catch { /* nothing to free */ } };
  const t = new Texture(url, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE, done, done, undefined, undefined, undefined, img.mime);
  t.gammaSpace = !linear; t.anisotropicFilteringLevel = 4;
  return t;
}

/** Rest space (metres) to the body's own vertex space. */
function localPositions(P: Float32Array, local: { scale: number; offset: readonly number[] }): Float32Array {
  const s = local.scale, o = local.offset, pos = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) { pos[i] = (P[i] - o[0]) / s; pos[i + 1] = (P[i + 1] - o[1]) / s; pos[i + 2] = (P[i + 2] - o[2]) / s; }
  return pos;
}
/** Does this file swing its own skirt? Only a file that carries chains, and only while closet.outfitSwing is on. Pure.
 *  (When it does, the stand-in's swinging strips are left out of what is drawn: never both.) */
export function tailoredSwings(file: Pick<TailoredFile, 'swing'>, switchOn: boolean): boolean { return !!file.swing && switchOn; }
export interface TailoredPlan {
  look: TailoredLook; file: TailoredFile; hide: Uint8Array; body: Mesh; url: string;
  /** the body's bulk here and the file's map onto this body; null on a body that is not bulked */
  bulk: { delta: Float32Array; sig: string; index: Uint32Array; seams: TailoredSeams } | null;
  /** the skirt swings on the outfit's own bones (and `look.rest` is then without the stand-in's swinging strips) */
  swing: boolean;
  /** the Creator's bulk on the legs: the swing's capsules grow with them */
  legs: { thigh: number; shin: number };
}
/**
 * What the body should wear of a tailored outfit RIGHT NOW: null while it wears none, the knob is off, the body cannot take one, or
 * the file has not arrived (then `onReady` is called once when it has, so the caller applies the look again).
 */
export function planTailored(
  spawn: { root: TransformNode; skeleton?: Skeleton | null; meshes?: readonly AbstractMesh[] }, doc: CreatorDoc | null, bodyKind: OutfitBodyKind | null, onReady: () => void,
): TailoredPlan | null {
  if (!bodyKind || !doc?.clothes?.length || spawn.root.isDisposed() || !closetTailoredOn()) return null;
  const look = tailoredLook(doc, bodyKind);
  if (!look) return null;
  const meshes = (spawn.meshes ?? spawn.root.getChildMeshes()).filter((m) => !m.isDisposed());
  const body = bodyMeshOf(meshes);
  if (!body?.skeleton) return null;
  const url = (spawn.root.getScene()?.metadata as { felTier?: string } | undefined)?.felTier === 'mobile' ? look.mobileUrl : look.url;
  const file = fileFor(url, onReady);
  if (!file) return null;
  const slots = boneSlots(body.skeleton);
  if (file.jointNames.some((n) => !slots.has(n))) return null;      // not the 22-bone kit rig
  const hide = hideFor(body, url, file);
  if (!hide) return null;
  // A BULKED BODY wears the file only when the file can follow it: it has a bulk map, and the map's anchors lie on THIS body.
  // Otherwise the stand-in is drawn (it is cut from the body's own surface, so it always fits): never a mis-fitted coat.
  // (A body that is NOT bulked is drawn from the file exactly as before this rule.)
  const bulk = bodyBulk(spawn, doc, body), fit = bulk ? fitFor(body, url, file) : null;
  if (bulk && (!fit || fit.mean > BULK_FIT_MAX_M)) return null;
  // THE SWING: the file's own, while closet.outfitSwing is on. Then the stand-in's strips are not drawn as well.
  const swing = tailoredSwings(file, closetOutfitSwingOn());
  const g = doc.shape ? effectiveShape(doc.shape, playContextOf(spawn.root.getScene()?.metadata)).girth : null;
  return { look: swing ? { ...look, rest: look.restNoSwing } : look, file, hide, body, url, bulk: bulk && fit ? { ...bulk, index: fit.index, seams: fit.seams } : null, swing, legs: { thigh: g?.thighs ?? 1, shin: g?.calves ?? 1 } };
}

/** Draw the plan on the body (or take the tailored mesh off with null). Idempotent; a colour change rewrites one buffer. */
export function syncTailored(spawn: { root: TransformNode; skeleton?: Skeleton | null; meshes?: readonly AbstractMesh[] }, plan: TailoredPlan | null): Mesh | null {
  const root = spawn.root;
  let st = states.get(root);
  if (!plan) { if (st?.mesh) { release(st); root.metadata = { ...(root.metadata ?? {}), felTailored: null }; } return null; }
  const { file, body, look, url } = plan;
  const field = clothFieldOf(body);
  if (!field || !body.skeleton) { if (st?.mesh) release(st); return null; }
  if (!st) { st = { mesh: null, mat: null, url: '', colourKey: '', hooked: false, textures: [], bulkSig: '', swing: null }; states.set(root, st); }
  if (!st.hooked) { st.hooked = true; const s = st; root.onDisposeObservable.addOnce(() => { release(s); states.delete(root); }); }
  const scene = root.getScene();
  const colourKey = JSON.stringify(look.colours);
  if (st.url !== url || !st.mesh || st.mesh.isDisposed() || !!st.swing !== plan.swing) {
    release(st);
    const mat = new PBRMaterial(`tailored_${root.name}`, scene);
    const base = texture(scene, file.images.base, false), normal = texture(scene, file.images.normal, true), orm = texture(scene, file.images.orm, true);
    mat.albedoTexture = base; mat.bumpTexture = normal; mat.metallicTexture = orm;
    mat.metallic = 1; mat.roughness = 1;
    mat.useRoughnessFromMetallicTextureAlpha = false; mat.useRoughnessFromMetallicTextureGreen = true; mat.useMetallnessFromMetallicTextureBlue = true; mat.useAmbientOcclusionFromMetallicTextureRed = true;
    mat.invertNormalMapX = !scene.useRightHandedSystem; mat.invertNormalMapY = scene.useRightHandedSystem;   // the glTF loader's rule for a file's normal map
    mat.backFaceCulling = false; mat.twoSidedLighting = true;
    // NOT the kit garments' slope-scaled bias (garmentFixes GARMENT_Z_OFFSET as `zOffset`): this cloth is two-sided and has real
    // thickness, and a slope-scaled offset pulls a steep face further forward than a flat one, so the INSIDE of every cuff, hem
    // and fold won the depth test over the outside next to it and drew as black cracked strokes (measured on the Closet stage,
    // which has no ink: strokes with zOffset -4, none with 0). A constant bias does the same job against the skin at a hem.
    mat.zOffset = 0; mat.zOffsetUnits = TAILORED_Z_UNITS;
    mat.metadata = { felTailored: true };
    const mesh = new Mesh(`Tailored_${root.name}`, scene);
    const vd = new VertexData();
    const pos = localPositions(file.positions, field.local);
    const slots = boneSlots(body.skeleton), map = file.jointNames.map((n) => slots.get(n) ?? 0);
    vd.positions = pos; vd.normals = file.normals; vd.uvs = file.uv; vd.indices = file.indices;
    vd.matricesIndices = file.joints.map((j) => map[j] ?? 0); vd.matricesWeights = file.weights;
    // THE SWING: the body's weights give up each vertex's swinging share to the outfit's own bones, which come after the body's
    const swing = plan.swing && file.swing ? buildTailoredSwing(scene, body, file.swing.def, field.local, (n) => slots.get(n)) : null;
    if (swing && file.swing) {
      const sw = file.swing.weights, bw = new Float32Array(file.weights.length);
      for (let v = 0; v < bw.length / 4; v++) { const keep = 1 - Math.min(1, sw[v * 4] + sw[v * 4 + 1] + sw[v * 4 + 2] + sw[v * 4 + 3]); for (let c = 0; c < 4; c++) bw[v * 4 + c] = file.weights[v * 4 + c] * keep; }
      vd.matricesWeights = bw; vd.matricesIndicesExtra = file.swing.joints.map((j, k) => (sw[k] > 0 ? swing.first + j : 0)); vd.matricesWeightsExtra = sw;
    }
    vd.applyToMesh(mesh, true);                       // (updatable: the Creator's bulk rewrites the positions)
    mesh.setVerticesData(VertexBuffer.ColorKind, tailoredColours(file.channel, look.colours), true, 4);
    mesh.useVertexColors = true; mesh.hasVertexAlpha = false;
    mesh.skeleton = swing ? swing.skeleton : body.skeleton; mesh.numBoneInfluencers = swing ? 8 : 4;
    mesh.sideOrientation = body.sideOrientation;   // the body's winding (renderClothes says why)
    mesh.parent = body.parent;
    mesh.position.copyFrom(body.position);
    mesh.rotationQuaternion = body.rotationQuaternion?.clone() ?? null;
    mesh.rotation.copyFrom(body.rotation);
    mesh.scaling.copyFrom(body.scaling);
    mesh.isPickable = false; mesh.checkCollisions = false;
    mesh.receiveShadows = body.receiveShadows; mesh.renderingGroupId = body.renderingGroupId; mesh.layerMask = body.layerMask;
    mesh.material = mat;
    mesh.metadata = { felTailored: true, felNoShapeCache: true, felTailoredSwing: swing };   // (the swing: probes read its cost and its state)
    const bi = body.getBoundingInfo();
    mesh.setBoundingInfo(new BoundingInfo(bi.minimum.clone(), bi.maximum.clone(), mesh.computeWorldMatrix(true)));
    st.mesh = mesh; st.mat = mat; st.textures = [base, normal, orm]; st.url = url; st.colourKey = colourKey; st.swing = swing;
  } else if (st.colourKey !== colourKey) {
    st.mesh.updateVerticesData(VertexBuffer.ColorKind, tailoredColours(file.channel, look.colours));
    st.colourKey = colourKey;
  }
  // the Creator's bulk: the body's own offsets, carried over by the file's bulk map (rewritten only when the bulk changes)
  const bulkSig = plan.bulk?.sig ?? '';
  if (st.bulkSig !== bulkSig) {
    st.mesh.updateVerticesData(VertexBuffer.PositionKind, localPositions(bulkedPositions(file.positions, plan.bulk?.index ?? new Uint32Array(0), plan.bulk?.delta ?? null, plan.bulk?.seams ?? null), field.local));
    st.bulkSig = bulkSig;
  }
  if (st.swing) { st.swing.girth.thigh = plan.legs.thigh; st.swing.girth.shin = plan.legs.shin; }
  root.metadata = { ...(root.metadata ?? {}), felTailored: { swing: !!st.swing, id: file.id, tris: file.indices.length / 3, verts: file.positions.length / 3, bulk: !!plan.bulk } };
  return st.mesh;
}
