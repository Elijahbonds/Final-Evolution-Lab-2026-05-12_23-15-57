// hair-fit (lane/hair-fit): the measuring half. A body is spawned the way the game spawns it (CharacterLibrary / CharacterPipeline) on a
// NullEngine, posed on its own bones, and skinned on the CPU; then every point of its head's skin is asked where the hair is.
//
// THE MEASURE. A point on the skin with outward normal n is
//   covered  opaque hair lies on the ray going OUT (up to 15 cm): the player sees hair there
//   poking   no hair outside, and opaque hair lies UNDER the skin (up to 30 mm in, with no other skin surface between): the skin has
//            come through the hair. That is never a style: a fade, a part line or a shaved side has no hair under the skin.
//   bare     neither: skin the style leaves open.
// Opaque = the drawn texel passes the material's own alpha test (the baked cards' webp alpha; the code-built hair's vertex coverage).
// share = poking / (covered + poking): how much of the skull the hair is laid over sits outside it. Areas are cm2 of skin.
// A pose is also held against the same body at rest (`slid`), triangle by triangle: `bare` = skin the hair covered at rest that shows now,
// `over` = skin it left open at rest (the face, the ears) that it lies over now. A hair that has slid clean off a part of the head has
// nothing left under the skin there, so only `bare` sees it.
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { NullEngine, Scene, ArcRotateCamera, Vector3, SceneLoader, Logger, Quaternion, type AbstractMesh, type Mesh, type Skeleton, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import sharp from 'sharp';

export const APP = resolve(__dirname, '../../..');
const orig = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader);
(SceneLoader as unknown as { LoadAssetContainerAsync: unknown }).LoadAssetContainerAsync = (rootUrl: string, file: unknown, scene: Scene, ...rest: unknown[]) => {
  if (typeof file === 'string' && `${rootUrl}${file}`.startsWith('/')) {
    const p = resolve(APP, 'public', `.${rootUrl}${file}`);
    if (!existsSync(p)) return Promise.reject(new Error(`no file ${p}`));
    return orig('', `data:model/gltf-binary;base64,${readFileSync(p).toString('base64')}`, scene, undefined, '.glb');
  }
  return (orig as (...a: unknown[]) => unknown)(rootUrl, file, scene, ...rest);
};
const say = console.log;
export const quiet = (): void => { Logger.LogLevels = Logger.ErrorLogLevel; console.warn = () => undefined; console.info = () => undefined; console.log = (...a: unknown[]) => { if (!/^(BJS|\[FEL-|\[)/.test(String(a[0]))) say(...a); }; };

export interface Body { root: TransformNode; meshes: AbstractMesh[]; skeleton: Skeleton; dispose(): void; animator: { play(n: string, o?: unknown): void; currentGroup?: { goToFrame(f: number): void; from: number; to: number; pause(): void } | null } }
export function newScene(tier = 'desktop', mode = 'hair-fit'): Scene {
  const scene = new Scene(new NullEngine());
  scene.activeCamera = new ArcRotateCamera('c', -Math.PI / 2, 1.2, 3.2, new Vector3(0, 1, 0), scene);
  scene.metadata = { felTier: tier, felModeId: mode };
  return scene;
}

// ── the baked hair cards' alpha, from the file itself (a NullEngine decodes no picture) ─────────────────────────────────────────────
export interface Alpha { w: number; h: number; a: Uint8Array; rgb: Uint8Array; cut: number }
const alphas = new Map<string, Map<string, Alpha>>();
export async function alphasOf(url: string): Promise<Map<string, Alpha>> {
  const have = alphas.get(url); if (have) return have;
  const out = new Map<string, Alpha>();
  const buf = readFileSync(resolve(APP, 'public', `.${url}`));
  const jl = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8')), bin = buf.subarray(20 + jl + 8);
  for (const m of json.materials ?? []) {
    const ti = m.pbrMetallicRoughness?.baseColorTexture?.index; if (ti == null || !/^(hair|coachhair)/i.test(m.name)) continue;
    const t = json.textures[ti], img = json.images[t.extensions?.EXT_texture_webp?.source ?? t.source]; if (!img || img.bufferView == null) continue;
    const bv = json.bufferViews[img.bufferView]; const o = bv.byteOffset ?? 0;
    try {
      const r = await sharp(bin.subarray(o, o + bv.byteLength)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const a = new Uint8Array(r.info.width * r.info.height), rgb = new Uint8Array(a.length * 3);
      for (let i = 0; i < a.length; i++) { a[i] = r.data[i * 4 + 3]; rgb[i * 3] = r.data[i * 4]; rgb[i * 3 + 1] = r.data[i * 4 + 1]; rgb[i * 3 + 2] = r.data[i * 4 + 2]; }
      out.set(m.name, { w: r.info.width, h: r.info.height, a, rgb, cut: m.alphaMode === 'MASK' ? m.alphaCutoff ?? 0.5 : m.alphaMode === 'BLEND' ? 0.5 : 0 });
    } catch (e) { say('alpha', url, m.name, String(e).slice(0, 120)); }
  }
  alphas.set(url, out); return out;
}

// ── triangles ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Tris { n: number; p: Float32Array; uv: Float32Array | null; alpha: Alpha | null; cov: Float32Array | null; vi: Int32Array; mesh: string }
/** A mesh's triangles in the world, as drawn: morphs, skin and the node's own transform. */
export function trisOf(m: Mesh, alpha: Alpha | null): Tris {
  m.computeWorldMatrix(true);
  const pos = m.getPositionData(!!m.skeleton && m.computeBonesUsingShaders, true)!, ind = m.getIndices()!, uv = m.getVerticesData('uv'), W = m.getWorldMatrix();
  const wp = new Float32Array(pos.length), v = new Vector3();
  for (let i = 0; i < pos.length; i += 3) { Vector3.TransformCoordinatesFromFloatsToRef(pos[i], pos[i + 1], pos[i + 2], W, v); wp[i] = v.x; wp[i + 1] = v.y; wp[i + 2] = v.z; }
  const col = m.getVerticesData('color'), vac = (m.metadata as { felHair?: boolean } | null)?.felHair && col ? col : null;
  const n = ind.length / 3, p = new Float32Array(n * 9), u = uv ? new Float32Array(n * 6) : null, cov = vac ? new Float32Array(n * 3) : null, vi = new Int32Array(n * 3);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const i = ind[t * 3 + k]; vi[t * 3 + k] = i; p.set(wp.subarray(i * 3, i * 3 + 3), (t * 3 + k) * 3); if (u) { u[(t * 3 + k) * 2] = uv![i * 2]; u[(t * 3 + k) * 2 + 1] = uv![i * 2 + 1]; } if (cov) cov[t * 3 + k] = vac![i * 4 + 3]; }
  return { n, p, uv: u, alpha, cov, vi, mesh: m.name };
}
/** Is the hair drawn at this point of the triangle? */
export function opaqueAt(T: Tris, t: number, b1: number, b2: number): boolean {
  const b0 = 1 - b1 - b2;
  if (T.cov) return T.cov[t * 3] * b0 + T.cov[t * 3 + 1] * b1 + T.cov[t * 3 + 2] * b2 >= 0.6;   // over the dither's mean × the 0.4 cut
  const A = T.alpha; if (!A || !T.uv) return true;
  const u = T.uv[t * 6] * b0 + T.uv[t * 6 + 2] * b1 + T.uv[t * 6 + 4] * b2, v = T.uv[t * 6 + 1] * b0 + T.uv[t * 6 + 3] * b1 + T.uv[t * 6 + 5] * b2;
  const x = Math.min(A.w - 1, Math.floor((u - Math.floor(u)) * A.w)), y = Math.min(A.h - 1, Math.floor((v - Math.floor(v)) * A.h));
  return A.a[y * A.w + x] / 255 >= A.cut;
}
/** Rays against triangles: a median-split tree. `hit(T, tri, dist, b1, b2)` is called for every crossing in range. */
export class Tree {
  private order: Int32Array; private box: number[] = []; private node: number[] = [];
  constructor(readonly T: Tris) {
    const n = T.n, c = new Float32Array(n * 3); this.order = Int32Array.from({ length: n }, (_, i) => i);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) c[t * 3 + k] = (T.p[t * 9 + k] + T.p[t * 9 + 3 + k] + T.p[t * 9 + 6 + k]) / 3;
    const build = (a: number, b: number): number => {
      const id = this.node.length / 4; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = a; i < b; i++) for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) { const q = T.p[this.order[i] * 9 + v * 3 + k]; if (q < lo[k]) lo[k] = q; if (q > hi[k]) hi[k] = q; }
      this.node.push(a, b, -1, -1); this.box.push(...lo, ...hi);
      if (b - a > 6) { const s = [0, 1, 2].map((k) => hi[k] - lo[k]), ax = s.indexOf(Math.max(...s)); const part = Array.from(this.order.subarray(a, b)).sort((x, y) => c[x * 3 + ax] - c[y * 3 + ax]); this.order.set(part, a); const m = (a + b) >> 1; const l = build(a, m), r = build(m, b); this.node[id * 4 + 2] = l; this.node[id * 4 + 3] = r; }
      return id;
    };
    if (n) build(0, n);
  }
  each(o: number[], d: number[], t0: number, t1: number, hit: (t: number, dist: number, b1: number, b2: number) => void): void {
    if (!this.T.n) return; const st = [0], P = this.T.p, B = this.box;
    while (st.length) {
      const id = st.pop()!; let a = t0, b = t1;
      for (let k = 0; k < 3 && a <= b; k++) { const i = id * 6 + k; if (Math.abs(d[k]) < 1e-12) { if (o[k] < B[i] || o[k] > B[i + 3]) a = 1e9; continue; } let x = (B[i] - o[k]) / d[k], y = (B[i + 3] - o[k]) / d[k]; if (x > y) { const z = x; x = y; y = z; } if (x > a) a = x; if (y < b) b = y; }
      if (a > b) continue;
      const l = this.node[id * 4 + 2]; if (l >= 0) { st.push(l, this.node[id * 4 + 3]); continue; }
      for (let i = this.node[id * 4]; i < this.node[id * 4 + 1]; i++) {
        const t = this.order[i], q = t * 9; const e1 = [P[q + 3] - P[q], P[q + 4] - P[q + 1], P[q + 5] - P[q + 2]], e2 = [P[q + 6] - P[q], P[q + 7] - P[q + 1], P[q + 8] - P[q + 2]];
        const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-14) continue;
        const s = [o[0] - P[q], o[1] - P[q + 1], o[2] - P[q + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue;
        const c = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / det; if (v < 0 || u + v > 1) continue;
        const w = (e2[0] * c[0] + e2[1] * c[1] + e2[2] * c[2]) / det; if (w >= t0 && w <= t1) hit(t, w, u, v);
      }
    }
  }
}

// ── one body ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const skinOf = (b: Body): Mesh | null => (b.meshes.find((m) => /^Body(_c\d+)?$/.test(m.name) && m.getTotalVertices() > 0) ?? null) as Mesh | null;
export function hairOf(b: Body): Mesh[] {
  return (b.root.getChildMeshes(false) as Mesh[])
    .filter((m, i, l) => l.indexOf(m) === i && (/^(Hair_|CoachHair)/.test(m.name) || !!(m.metadata as { felHair?: boolean } | null)?.felHair) && m.isVisible && m.isEnabled() && m.getTotalVertices() > 0);
}
export const bone = (b: Body, n: string): TransformNode | null => b.skeleton.bones.find((x) => x.name === n)?.getTransformNode() ?? null;

export interface Parts { skin: Tris; hair: Tris[]; headW: Float32Array; head: Vector3; up: Vector3; fwd: Vector3; left: Vector3 }
export async function partsOf(b: Body, file: string): Promise<Parts> {
  const A = await alphasOf(file), body = skinOf(b)!;
  for (const n of [b.root, ...b.root.getDescendants(false)]) (n as TransformNode).computeWorldMatrix?.(true);
  for (const sk of new Set([b.skeleton, ...b.root.getChildMeshes(false).map((m) => m.skeleton)])) sk?.prepare(true);   // a kit file carries a skin per quantized part
  const skin = trisOf(body, null);
  const J = body.getVerticesData('matricesIndices')!, W = body.getVerticesData('matricesWeights')!;
  const hi = b.skeleton.bones.findIndex((x) => x.name === 'Head'); const real = b.skeleton.bones[hi].getIndex();
  const vw = new Float32Array(J.length / 4); for (let i = 0; i < vw.length; i++) for (let k = 0; k < 4; k++) if (J[i * 4 + k] === real) vw[i] += W[i * 4 + k];
  const headW = new Float32Array(skin.n); for (let t = 0; t < skin.n; t++) headW[t] = (vw[skin.vi[t * 3]] + vw[skin.vi[t * 3 + 1]] + vw[skin.vi[t * 3 + 2]]) / 3;
  const hair = hairOf(b).map((m) => trisOf(m, A.get((m.material?.name ?? '').replace(/_(c\d+|tint|look|hair).*$/i, '')) ?? [...A.entries()].find(([k]) => (m.material?.name ?? '').startsWith(k))?.[1] ?? null));
  const h = bone(b, 'Head')!; const head = h.getAbsolutePosition().clone();
  // the head's own axes, through the eyes: up along the bone, forward from the skull's middle to the eyes
  const up = Vector3.TransformNormal(Vector3.Up(), h.getWorldMatrix()).normalize();
  const eyes = b.meshes.find((m) => /^eyes/i.test(m.name) && m.getTotalVertices() > 0) as Mesh | undefined;
  let e = head.clone();
  if (eyes) { const q = trisOf(eyes, null).p; e = new Vector3(); for (let i = 0; i < q.length; i += 3) e.addInPlaceFromFloats(q[i], q[i + 1], q[i + 2]); e.scaleInPlace(3 / q.length); }
  const f = e.subtract(head); f.subtractInPlace(up.scale(Vector3.Dot(f, up))); f.normalize();
  return { skin, hair, headW, head, up, fwd: f, left: Vector3.Cross(up, f).normalize() };
}

export const IN = 0.03, OUT = 0.15;
export interface Row { covered: number; poking: number; share: number; mean: number; max: number; where: Record<string, number>; pokeSkin: Uint8Array; coverSkin: Uint8Array; area: Float32Array }
/** Which part of the head a point is on: the back half, the top, the front, the ear (within the ears' box), the neck. */
function regionOf(P: Parts, x: number, y: number, z: number): string {
  const d = new Vector3(x - P.head.x, y - P.head.y, z - P.head.z), u = Vector3.Dot(d, P.up), f = Vector3.Dot(d, P.fwd), l = Math.abs(Vector3.Dot(d, P.left));
  if (u < 0.0) return 'neck'; if (l > 0.066 && u < 0.11 && f < 0.05 && f > -0.03) return 'ear'; if (u > 0.14) return 'top'; return f < -0.01 ? 'back' : f > 0.05 ? 'front' : 'side';
}
export function measure(P: Parts): Row {
  const skinTree = new Tree(P.skin), trees = P.hair.map((h) => new Tree(h)); const S = P.skin.p, pokeSkin = new Uint8Array(P.skin.n), coverSkin = new Uint8Array(P.skin.n), areaOf = new Float32Array(P.skin.n);
  let covered = 0, poking = 0, dsum = 0, max = 0; const where: Record<string, number> = {};
  if (P.hair.length) for (let t = 0; t < P.skin.n; t++) {
    if (P.headW[t] < 0.02) continue; const q = t * 9;
    const e1 = [S[q + 3] - S[q], S[q + 4] - S[q + 1], S[q + 5] - S[q + 2]], e2 = [S[q + 6] - S[q], S[q + 7] - S[q + 1], S[q + 8] - S[q + 2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-12) continue; const area = l / 2 * 1e4; areaOf[t] = area;
    n = [n[0] / l * WIND.s, n[1] / l * WIND.s, n[2] / l * WIND.s];
    // the middle of the triangle (the head's are 1-2 mm to 1 cm across)
    const o = [0, 1, 2].map((k) => (S[q + k] + S[q + 3 + k] + S[q + 6 + k]) / 3); let out = false, inn = Infinity;
    P.hair.forEach((h, i) => trees[i].each(o, n, -IN, OUT, (ht, d, b1, b2) => { if (!opaqueAt(h, ht, b1, b2)) return; if (d >= 0) out = true; else if (-d < inn) inn = -d; }));
    if (out) { covered += area; coverSkin[t] = 1; continue; } if (inn === Infinity) continue;
    let wall = false; skinTree.each(o, n, -inn, -0.0004, (st) => { if (st !== t) wall = true; }); if (wall) continue;
    poking += area; dsum += inn * area; if (inn > max) max = inn; pokeSkin[t] = 1; const r = regionOf(P, o[0], o[1], o[2]); where[r] = (where[r] ?? 0) + area;
  }
  return { covered, poking, share: poking / Math.max(1e-9, covered + poking), mean: poking ? dsum / poking * 1000 : 0, max: max * 1000, where, pokeSkin, coverSkin, area: areaOf };
}
/** Against the same body at rest: skin the hair covered there that shows now, and skin it left open there that it lies over now (cm2). */
export function slid(rest: Row, now: Row): { bare: number; over: number } {
  let bare = 0, over = 0; for (let t = 0; t < rest.coverSkin.length; t++) { if (rest.coverSkin[t] && !now.coverSkin[t]) bare += rest.area[t]; else if (!rest.coverSkin[t] && now.coverSkin[t]) over += rest.area[t]; }
  return { bare, over };
}
/** +1 or -1: which way the skin's triangles wind in the world (set by windingOf once per body). */
export const WIND = { s: 1 };
export function windingOf(P: Parts): number {
  // the head's outermost points in every direction look outward
  const S = P.skin.p; let s = 0; for (let t = 0; t < P.skin.n; t++) { if (P.headW[t] < 0.9) continue; const q = t * 9; const c = [0, 1, 2].map((k) => (S[q + k] + S[q + 3 + k] + S[q + 6 + k]) / 3);
    const C = P.head.add(P.up.scale(0.08)); const e1 = [S[q + 3] - S[q], S[q + 4] - S[q + 1], S[q + 5] - S[q + 2]], e2 = [S[q + 6] - S[q], S[q + 7] - S[q + 1], S[q + 8] - S[q + 2]];
    s += (e1[1] * e2[2] - e1[2] * e2[1]) * (c[0] - C.x) + (e1[2] * e2[0] - e1[0] * e2[2]) * (c[1] - C.y) + (e1[0] * e2[1] - e1[1] * e2[0]) * (c[2] - C.z); }
  return s > 0 ? 1 : -1;
}

// ── a picture, drawn on the CPU: skin tan, skin the hair should cover (poking, or covered at rest) red, hair by its own texture ─────────────────────────────────────────────────
export async function picture(P: Parts, row: Row, views: { yaw: number; pitch?: number }[], px: number, file: string | null, rest: Row | null = null, size = 0.34): Promise<Buffer> {
  const tiles: Buffer[] = [];
  for (const vw of views) {
    const c = Math.cos(vw.yaw), s = Math.sin(vw.yaw), pt = vw.pitch ?? 0;   // yaw 0 = from the front, PI = from behind, PI/2 = from the left
    let dir = P.fwd.scale(c).add(P.left.scale(s)); dir = dir.scale(Math.cos(pt)).add(P.up.scale(Math.sin(pt))).normalize();
    const right = Vector3.Cross(P.up, dir).normalize(), up = Vector3.Cross(dir, right).normalize(), C = P.head.add(P.up.scale(0.08));
    const img = Buffer.alloc(px * px * 3, 210), zb = new Float32Array(px * px).fill(-1e9), k = px / size;
    const draw = (T: Tris, colour: (t: number, b1: number, b2: number, sh: number) => [number, number, number] | null): void => {
      for (let t = 0; t < T.n; t++) { const v = [0, 1, 2].map((i) => { const d = new Vector3(T.p[t * 9 + i * 3] - C.x, T.p[t * 9 + i * 3 + 1] - C.y, T.p[t * 9 + i * 3 + 2] - C.z); return [px / 2 + Vector3.Dot(d, right) * k, px / 2 - Vector3.Dot(d, up) * k, Vector3.Dot(d, dir)]; });
        const den = (v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[2][0] - v[0][0]) * (v[1][1] - v[0][1]); if (Math.abs(den) < 1e-9) continue;
        const e1 = new Vector3(T.p[t * 9 + 3] - T.p[t * 9], T.p[t * 9 + 4] - T.p[t * 9 + 1], T.p[t * 9 + 5] - T.p[t * 9 + 2]), e2 = new Vector3(T.p[t * 9 + 6] - T.p[t * 9], T.p[t * 9 + 7] - T.p[t * 9 + 1], T.p[t * 9 + 8] - T.p[t * 9 + 2]);
        const sh = 0.45 + 0.55 * Math.abs(Vector3.Dot(Vector3.Cross(e1, e2).normalize(), dir));
        const x0 = Math.max(0, Math.floor(Math.min(v[0][0], v[1][0], v[2][0]))), x1 = Math.min(px - 1, Math.ceil(Math.max(v[0][0], v[1][0], v[2][0]))), y0 = Math.max(0, Math.floor(Math.min(v[0][1], v[1][1], v[2][1]))), y1 = Math.min(px - 1, Math.ceil(Math.max(v[0][1], v[1][1], v[2][1])));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x + 0.5 - v[0][0], Y = y + 0.5 - v[0][1]; const b1 = (X * (v[2][1] - v[0][1]) - (v[2][0] - v[0][0]) * Y) / den, b2 = ((v[1][0] - v[0][0]) * Y - X * (v[1][1] - v[0][1])) / den; if (b1 < 0 || b2 < 0 || b1 + b2 > 1) continue;
          const z = v[0][2] * (1 - b1 - b2) + v[1][2] * b1 + v[2][2] * b2, i = y * px + x; if (z <= zb[i]) continue; const col = colour(t, b1, b2, sh); if (!col) continue; zb[i] = z; img[i * 3] = col[0]; img[i * 3 + 1] = col[1]; img[i * 3 + 2] = col[2]; } }
    };
    draw(P.skin, (t, _a, _b, sh) => row.pokeSkin[t] || rest?.coverSkin[t] ? [235 * sh, 40 * sh, 40 * sh] : [214 * sh, 160 * sh, 120 * sh]);
    for (const h of P.hair) draw(h, (t, b1, b2, sh) => { if (!opaqueAt(h, t, b1, b2)) return null; return [70 * sh, 62 * sh, 90 * sh]; });
    tiles.push(await sharp(img, { raw: { width: px, height: px, channels: 3 } }).png().toBuffer());
  }
  const out = await sharp({ create: { width: px * tiles.length, height: px, channels: 3, background: '#fff' } }).composite(tiles.map((input, i) => ({ input, left: i * px, top: 0 }))).jpeg({ quality: 88 }).toBuffer();
  if (file) (await import('node:fs')).writeFileSync(file, out); return out;
}
export { Vector3, Quaternion, say };
