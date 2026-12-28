// A FINISHED BODY AS ONE SKIN (lane/builder-bar, 2026-12-25; owner: "All new bodies everywhere, no more weak models").
//
// Everything the Creator puts on a body (code-built clothes, parts, paint, hair, a sculpted shape) reads one mesh: the kit body's `Body`, whole from scalp to
// sole. A finished body comes in parts: the face, the bare skin, the skin under its clothes, on one picture or two. This makes the one skin those layers need:
// a hidden mesh called `Body` with every part's vertices one after another, never drawn. It remembers which vertex came from where, so what a layer decides
// for the one skin (hide this under a sleeve) goes back to the real parts.
//
// What is drawn stays the file's own parts and maps. `hideOn` takes triangles off them: skin under a built garment, a garment another one replaces, a hidden head.

import { Mesh, Texture, VertexBuffer, VertexData } from '@babylonjs/core';
import type { AbstractMesh, RawTexture, Scene, TransformNode } from '@babylonjs/core';
import { ATOM_COUNT, ATOMS, classify, GROUPS, type Atom } from '../creator/paint/bodyChart';
import { chartForBody, restJoints, restSkin, type SkinPage } from '../creator/paint/surfaceMap';
import type { FinishedPaint, PaintOver, PaintTier } from '../creator/paint/renderPaint';

export type KitPart = 'tops' | 'shorts' | 'shoes';
/** A garment's (or the hair's) place on a sheet it shares, u0 v0 u1 v1; null = the whole mesh. */
export interface PartZone { part: string; rect: readonly [number, number, number, number] | null }

export interface RefPart { mesh: Mesh; start: number; count: number; under: boolean }
export interface FinishedRef {
  /** the one skin: hidden, at rest, no face shape in it */
  body: Mesh;
  parts: RefPart[];
  /** each vertex's body part (ATOMS index) */
  atom: Uint8Array;
  /** 1 = below the waist (the chart's torso runs on to the legs: the shorts' part of it) */
  low: Uint8Array;
}

const isSkin = (m: AbstractMesh): boolean => (m.material?.name ?? '').toLowerCase().startsWith('skin');
/** The skin under the clothes, by its name in a finished file (docs/CAST-ONE.md). */
export const isUnder = (m: AbstractMesh): boolean => m.name.replace(/^Clone of /, '').startsWith('Body_under');
const refs = new WeakMap<TransformNode, FinishedRef | null>();

/** The full index list of a mesh this file may have cut. */
const whole = new WeakMap<AbstractMesh, Uint32Array>();
export function wholeIndices(m: Mesh): Uint32Array { let w = whole.get(m); if (!w) { w = Uint32Array.from(m.getIndices() ?? []); whole.set(m, w); } return w; }

/** The body as one skin (made once a body). Null for a file without skin or a skeleton. */
/** `stand`: the clothes' triangles that stand in for the skin under them, for a file that has none there (hero-one's first). */
export function finishedRef(root: TransformNode, meshes: readonly AbstractMesh[], scene: Scene, stand?: (m: Mesh) => number[] | null): FinishedRef | null {
  const had = refs.get(root); if (had !== undefined) return had;
  const src = meshes.filter((m): m is Mesh => m instanceof Mesh && !m.isDisposed() && !!m.skeleton && m.getTotalVertices() > 0 && isSkin(m)).sort((a, b) => Number(isUnder(a)) - Number(isUnder(b)));
  const cloth = src.length && stand && !src.some(isUnder) ? meshes.filter((m): m is Mesh => m instanceof Mesh && !m.isDisposed() && !!m.skeleton && !isSkin(m)).map((mesh) => ({ mesh, tris: stand(mesh) })).filter((c): c is { mesh: Mesh; tris: number[] } => !!c.tris?.length) : [];
  const made = src.length ? fuse(src, cloth, scene) : null; refs.set(root, made);
  if (made) root.onDisposeObservable.addOnce(() => { made.body.dispose(); refs.delete(root); });
  return made;
}
export const refOf = (root: TransformNode): FinishedRef | null => refs.get(root) ?? null;

function fuse(src: readonly Mesh[], cloth: readonly { mesh: Mesh; tris: number[] }[], scene: Scene): FinishedRef | null {
  const all = [...src.map((mesh) => ({ mesh, tris: null as number[] | null })), ...cloth], total = all.reduce((a, m) => a + m.mesh.getTotalVertices(), 0), P = new Float32Array(total * 3), N = new Float32Array(total * 3), U = new Float32Array(total * 2), J = new Float32Array(total * 4), W = new Float32Array(total * 4), I: number[] = [], parts: RefPart[] = [];
  let at = 0;
  for (const { mesh: m, tris } of all) {
    const n = m.getTotalVertices(), get = (k: string): ArrayLike<number> => m.getVerticesData(k) ?? new Float32Array(n * 4);
    // (morph targets: the vertices as they are stored are the face at rest)
    P.set(get('position'), at * 3); N.set(get('normal'), at * 3); U.set(get('uv'), at * 2); J.set(Array.from(get('matricesIndices')).slice(0, n * 4), at * 4); W.set(Array.from(get('matricesWeights')).slice(0, n * 4), at * 4);
    // (a vertex nothing uses would still be measured: it is put on one that is used)
    if (tris) { const used = new Uint8Array(n); for (const v of tris) used[v] = 1; for (let v = 0; v < n; v++) if (!used[v]) for (const [A, s] of [[P, 3], [N, 3], [U, 2], [J, 4], [W, 4]] as const) for (let k = 0; k < s; k++) A[(at + v) * s + k] = A[(at + tris[0]) * s + k]; }
    for (const v of tris ?? wholeIndices(m)) I.push(at + v);
    if (!tris) parts.push({ mesh: m, start: at, count: n, under: isUnder(m) }); at += n;
  }
  const body = hidden('Body', src[0], scene, P, N, U, J, W, I), chart = chartForBody(body), skin = restSkin(body); if (!chart || !skin) { body.dispose(); return null; }
  const w = classify(chart, skin).atomW, atom = new Uint8Array(total);
  for (let v = 0; v < total; v++) { let b = 0; for (let a = 1; a < ATOM_COUNT; a++) if (w[v * ATOM_COUNT + a] > w[v * ATOM_COUNT + b]) b = a; atom[v] = b; }
  // the waist: a hand's breadth over the hips, along the trunk's own line
  const g = chart.groups[GROUPS.indexOf('torso')], low = new Uint8Array(total), up = (q: ArrayLike<number>, i: number): number => (q[i] - g.o[0]) * g.a[0] + (q[i + 1] - g.o[1]) * g.a[1] + (q[i + 2] - g.o[2]) * g.a[2], hips = restJoints(body.skeleton!).Hips ?? g.o, waist = up(hips, 0) + 0.06;
  for (let v = 0; v < total; v++) low[v] = up(skin.P, v * 3) < waist ? 1 : 0;
  return { body, parts, atom, low };
}
function hidden(name: string, like: Mesh, scene: Scene, P: Float32Array, N: Float32Array, U: Float32Array, J: Float32Array, W: Float32Array, I: number[]): Mesh {
  const mesh = new Mesh(name, scene), vd = new VertexData(); vd.positions = P; vd.normals = N; vd.uvs = U; vd.matricesIndices = J; vd.matricesWeights = W; vd.indices = I; vd.applyToMesh(mesh, false);
  mesh.skeleton = like.skeleton; mesh.parent = like.parent; mesh.sideOrientation = like.sideOrientation; mesh.receiveShadows = like.receiveShadows;
  mesh.position.copyFrom(like.position); mesh.rotationQuaternion = like.rotationQuaternion?.clone() ?? null; mesh.rotation.copyFrom(like.rotation); mesh.scaling.copyFrom(like.scaling);
  mesh.isVisible = false; mesh.isPickable = false; mesh.doNotSerialize = true; mesh.setEnabled(false); mesh.metadata = { felFinishedRef: true };
  return mesh;
}

/** The one skin with the face shapes in it, for hair and a beard: they are cut to the head the player made. The caller disposes it. */
export function shapedRef(R: FinishedRef, weights: Readonly<Record<string, number>>, scene: Scene): Mesh {
  const P = Float32Array.from(R.body.getVerticesData('position')!), get = (k: string): Float32Array => Float32Array.from(R.body.getVerticesData(k)!);
  for (const p of R.parts) {
    const M = p.mesh.morphTargetManager, base = M ? p.mesh.getVerticesData('position') : null; if (!M || !base) continue;
    for (let t = 0; t < M.numTargets; t++) {
      const T = M.getTarget(t), w = weights[T.name] ?? 0, q = w ? T.getPositions() : null; if (!q || q.length !== base.length) continue;
      for (let i = 0; i < base.length; i++) P[p.start * 3 + i] += (q[i] - base[i]) * w;
    }
  }
  return hidden('Body', R.body, scene, P, get('normal'), get('uv'), get('matricesIndices'), get('matricesWeights'), Array.from(R.body.getIndices()!));
}

// ── paint ───────────────────────────────────────────────────────────────────────

const SKIN_PX: Record<PaintTier, number> = { desktop: 2048, mobile: 1024 }, FACE_PX: Record<PaintTier, number> = { desktop: 1024, mobile: 1024 };
/** Tell the painter how this body takes paint: one picture for each skin material, laid over the body's own maps by `layer`. */
export function paintPages(R: FinishedRef, layer: (mesh: AbstractMesh) => PaintOver | null, cloth: (mesh: AbstractMesh) => boolean): void {
  const groups = new Map<unknown, RefPart[]>(); for (const p of R.parts) { const g = groups.get(p.mesh.material); if (g) g.push(p); else groups.set(p.mesh.material, [p]); }
  const pages: FinishedPaint['pages'] = [];
  for (const g of groups.values()) {
    const over = layer(g[0].mesh); if (!over) continue;
    // (a phone's skin under the clothes has its place on the same picture)
    const draw: number[] = []; for (const p of g) for (const v of wholeIndices(p.mesh)) draw.push(p.start + v);
    const page: SkinPage = { key: g[0].mesh.material!.name, draw: Uint32Array.from(draw) };
    pages.push({ page, mesh: g[0].mesh, size: groups.size > 1 && /face/i.test(page.key) ? FACE_PX : SKIN_PX, over });
  }
  R.body.metadata = { ...R.body.metadata, felFinishedPaint: { pages, cloth: (m: AbstractMesh) => (cloth(m) ? layer(m) : null) } satisfies FinishedPaint };
}
/** A painted picture on a finished body: wrapped like its own maps. */
export function asOver(t: RawTexture | null): RawTexture | null { if (t) { t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = 4; } return t; }

// ── what is not drawn ───────────────────────────────────────────────────────────

const UNDER_OF: Record<KitPart, readonly Atom[]> = {
  tops: ['torsoFront', 'torsoBack', 'upperArmL', 'upperArmR', 'neck'], shorts: ['torsoFront', 'torsoBack', 'thighL', 'thighR'], shoes: ['footL', 'footR', 'shinL', 'shinR'],
};
export interface Hides {
  /** the made garments that are off: a built or a kept one stands in their place, or nothing */
  kit: ReadonlySet<KitPart>;
  /** of those, the ones whose stand-in brings the skin that shows beside it (finishedShoes.ts): none of the skin under the clothes is drawn for them */
  whole?: ReadonlySet<KitPart>;
  /** per vertex of the one skin: under a built garment (renderClothes) */
  cloth: Uint8Array | null;
  /** body parts that are not there (hide.head, hide.ears) */
  gone: ReadonlySet<Atom>;
  /** the skin under the clothes is drawn wherever no made garment covers it; `bare`: everywhere (the full suit) */
  bare: boolean;
}
const cutSig = new WeakMap<AbstractMesh, string>();
/** Draw only what shows. `zones`: where each garment is on a worn mesh; `hair`: the file's own cut is drawn. Returns the triangles left out. */
export function hideOn(R: FinishedRef, worn: readonly { mesh: Mesh; zones: readonly PartZone[] }[], h: Hides, hair: boolean, clothKey: string): number {
  let out = 0; const bare = [...h.kit].filter((k) => !h.whole?.has(k)), key = `${bare.sort().join()}|${h.cloth ? clothKey : ''}|${[...h.gone].sort().join()}|${h.bare}`;
  const gone = Uint8Array.from(ATOMS.map((a) => Number(h.gone.has(a)))), open = [new Uint8Array(ATOM_COUNT), new Uint8Array(ATOM_COUNT)], torso = (a: Atom): boolean => a.startsWith('torso');
  for (const k of bare) for (const a of UNDER_OF[k]) for (const l of [0, 1]) if (!torso(a) || l === (k === 'shorts' ? 1 : 0)) open[l][ATOMS.indexOf(a)] = 1;
  for (const p of R.parts) {
    const shown = !p.under || h.bare || bare.length > 0;
    if (p.under) { p.mesh.setEnabled(shown); p.mesh.isVisible = shown; }
    const all = wholeIndices(p.mesh); if (cutSig.get(p.mesh) === key) { out += (all.length - p.mesh.getTotalIndices()) / 3; continue; } if (!shown) { continue; }
    const no = (v: number): boolean => { const q = p.start + v, a = R.atom[q]; return !!gone[a] || !!h.cloth?.[q] || (p.under && !h.bare && !open[R.low[q]][a]); };
    // skin goes only where all three corners are covered (an edge under a hem stays); a part that is not there goes at the first
    const keep: number[] = []; for (let t = 0; t + 2 < all.length; t += 3) { const a = all[t], b = all[t + 1], c = all[t + 2]; if ((no(a) && no(b) && no(c)) || (h.gone.size && (gone[R.atom[p.start + a]] || gone[R.atom[p.start + b]] || gone[R.atom[p.start + c]]))) continue; keep.push(a, b, c); }
    put(p.mesh, keep, all); cutSig.set(p.mesh, key); out += (all.length - keep.length) / 3;
  }
  for (const { mesh, zones } of worn) {
    const off = (part: string): boolean => (part === 'hair' ? !hair : h.kit.has((part === 'soles' ? 'shoes' : part) as KitPart)), k2 = zones.map((z) => (off(z.part) ? 1 : 0)).join('');
    if (cutSig.get(mesh) === k2) continue;
    if (!cutSig.has(mesh) && !k2.includes('1')) continue;
    cutSig.set(mesh, k2); const all = wholeIndices(mesh), uv = mesh.getVerticesData(VertexBuffer.UVKind);
    if (!k2.includes('0') || !uv) { mesh.isVisible = k2.includes('0'); continue; }
    mesh.isVisible = true;
    const at = (v: number): number => { const x = uv[v * 2], y = uv[v * 2 + 1]; return zones.findIndex((z) => !z.rect || (x >= z.rect[0] && x <= z.rect[2] && y >= z.rect[1] && y <= z.rect[3])); };
    const keep: number[] = []; for (let t = 0; t + 2 < all.length; t += 3) { const z = at(all[t]); if (z < 0 || k2[z] === '0') keep.push(all[t], all[t + 1], all[t + 2]); }
    put(mesh, keep, all);
  }
  return out;
}
const own = new WeakSet<Mesh>();
function put(m: Mesh, keep: number[], all: Uint32Array): void {
  if (keep.length === all.length && !own.has(m)) return;
  if (!own.has(m)) { m.makeGeometryUnique(); own.add(m); }   // the file's shared index list is never written
  m.setIndices(keep, m.getTotalVertices());
}
