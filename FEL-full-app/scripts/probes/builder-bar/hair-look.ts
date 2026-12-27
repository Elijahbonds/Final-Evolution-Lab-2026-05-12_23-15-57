// lane/builder-bar: the hair library drawn on the finished heads without a browser (a small software picture maker: sun, sky, the sheet's coverage and relief). The fast loop
// NOT PROOF (coordinator, 2026-12-25): a sketch to work on a shape with. It cuts no card and has none of the game's shine; what a style looks like is judged on
// the game's own page (../hero-closet/shots.mts, QUICK=1).
// for making styles; the game's own pictures are the judge.
//   npx tsx scripts/probes/builder-bar/hair-look.ts <out.jpg> <him|her>[.phone] <style[+beard][#rrggbb]>[,...] [front,three,side,back] [px]      style "own" = the file's own hair
//   the hair is worn as in the game: built by syncHair, the head turned and nodded and the body leaning (TURN=yaw,nod,lean in degrees, 30,14,8 unless told), the swinging half run
//   for four seconds; TURN=0 draws it at rest, unworn. STATIC=1 leaves the pins off the swinging half, as it was
//   PEOPLE=<file.json> npx tsx … <out.jpg> <him|her>[.phone] <name>,…    people: { name: { hair, beard, colour, tone: '#rrggbb', shapes: { faceLong: 0.8, … } } }
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { Matrix, NullEngine, Quaternion, Scene, SceneLoader, Vector3, VertexBuffer, type AbstractMesh, type Mesh, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../../../lib/babylon/anim/rigNormalize';
import { finishHeroOne } from '../../../lib/babylon/core/heroOne';
import { skinOf } from '../../../lib/babylon/core/heroOneDress';
import type { AccessoryId } from '../../../lib/babylon/core/accessories';
import { chainOf, clothOf, cutsOf, both, hoodOf } from '../../../lib/babylon/core/finishedAcc';
import { absRest } from '../../../lib/babylon/creator/paint/surfaceMap';
import { bareBoneName } from '../../../lib/babylon/anim/boneLookup';
import type { CreatorSkin } from '../../../lib/creator/look/doc';
import { atomIndex } from '../../../lib/babylon/creator/paint/bodyChart';
import { faceFrame, marksAt } from '../../../lib/babylon/creator/paint/skinMarks';
import { shapeAmounts } from '../../../lib/creator/look/faces';
import { shapedRef } from '../../../lib/babylon/core/finishedRef';
import { ownMaterials } from '../../../lib/babylon/core/mirrorLook';
import { clothFieldOf } from '../../../lib/babylon/creator/clothes/bodyField';
import { angOf, withPlainOf, headFieldOf } from '../../../lib/babylon/creator/hair/headField';
import { noise3 } from '../../../lib/babylon/creator/hair/geo';
import { buildHair } from '../../../lib/babylon/creator/hair/build';
import { clearHair, hairColours, hairMeshesOf, hairSwingRigOf, scalpGrain, scalpInk, beardInk, syncHair } from '../../../lib/babylon/creator/hair/renderHair';
import { stepSwing } from '../../../lib/babylon/creator/parts/swing';
import { rigFrames } from '../../../lib/babylon/creator/parts/rigFrames';
import { boneNode, findBone } from '../../../lib/babylon/anim/boneLookup';
import { FINE_FILES } from '../../../lib/babylon/creator/hair/fine';

type V = [number, number, number];
interface Person { acc?: AccessoryId[]; skin?: CreatorSkin; hair?: string; beard?: string; colour?: string; tone?: string; shapes?: Record<string, number> }
/** Smooth normals of a mesh by its places (seams together). */
function normals(P: ArrayLike<number>, I: ArrayLike<number>): Float32Array {
  const N = new Float32Array(P.length), at = new Map<string, number>(), w = new Int32Array(P.length / 3); for (let v = 0; v < w.length; v++) { const k = `${Math.round(P[v * 3] * 2e4)},${Math.round(P[v * 3 + 1] * 2e4)},${Math.round(P[v * 3 + 2] * 2e4)}`; if (!at.has(k)) at.set(k, v); w[v] = at.get(k)!; }
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const v of [a, b, c]) for (let j = 0; j < 3; j++) N[w[v / 3] * 3 + j] += n[j]; }
  for (let v = 0; v < w.length; v++) { const o = w[v] * 3, l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; if (w[v] === v) for (let j = 0; j < 3; j++) N[o + j] /= l; else for (let j = 0; j < 3; j++) N[v * 3 + j] = N[o + j]; }
  return N;
}
/** Vertices carried by a skeleton as the graphics card would. */
function skinned(P: ArrayLike<number>, N: ArrayLike<number>, m: Mesh, extra: Matrix | null): { P: Float32Array; N: Float32Array } {
  const J = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!, K = m.getVerticesData(VertexBuffer.MatricesWeightsKind)!, T = m.skeleton!.getTransformMatrices(m), op = new Float32Array(P.length), on = new Float32Array(P.length), q = new Vector3();
  for (let v = 0; v < P.length / 3; v++) {
    const i = v * 3, M = new Float32Array(16); for (let j = 0; j < 4; j++) { const w = K[v * 4 + j]; if (w) for (let k = 0; k < 16; k++) M[k] += w * T[J[v * 4 + j] * 16 + k]; }
    for (let k = 0; k < 3; k++) { op[i + k] = P[i] * M[k] + P[i + 1] * M[4 + k] + P[i + 2] * M[8 + k] + M[12 + k]; on[i + k] = N[i] * M[k] + N[i + 1] * M[4 + k] + N[i + 2] * M[8 + k]; }
    if (extra) { Vector3.TransformCoordinatesFromFloatsToRef(op[i], op[i + 1], op[i + 2], extra, q); op.set([q.x, q.y, q.z], i); Vector3.TransformNormalFromFloatsToRef(on[i], on[i + 1], on[i + 2], extra, q); on.set([q.x, q.y, q.z], i); }
  }
  return { P: op, N: on };
}
interface Tex { w: number; h: number; d: Uint8Array }
interface Part { P: ArrayLike<number>; N: ArrayLike<number>; UV: ArrayLike<number>; I: ArrayLike<number>; C?: ArrayLike<number>; tex: Tex | null; nrm: Tex | null; cut: number; tint: V; gloss: number; marks?: (x: number, y: number, z: number, out: Float32Array) => void; /** where it was at rest (marks and paint are placed there) */ P0?: ArrayLike<number>; ink?: { of: (x: number, y: number, z: number) => number; c: V }; inkB?: { of: (x: number, y: number, z: number) => [number, number]; c: V } }
const load = async (b: Buffer | string): Promise<Tex> => { const r = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { w: r.info.width, h: r.info.height, d: new Uint8Array(r.data) }; };
const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);

const MK = new Float32Array(4), MEAN = [0.2];
function draw(parts: Part[], eye: V, look: V, px: number, fov: number): Buffer {
  const SS = 2, W = px * SS, Z = new Float32Array(W * W).fill(1e9), O = new Float32Array(W * W * 3); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const g = 0.16 + 0.1 * (1 - y / W); O.set([g, g * 1.02, g * 1.06], (y * W + x) * 3); }
  const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nz = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, crs = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const f = nz(sub(look, eye)), r = nz(crs(f, [0, 1, 0])), u = crs(r, f), foc = W / 2 / Math.tan(fov / 2), sun = nz([0.55 * r[0] + 0.7 * u[0] - 0.65 * f[0], 0.55 * r[1] + 0.7 * u[1] - 0.65 * f[1], 0.55 * r[2] + 0.7 * u[2] - 0.65 * f[2]]), rim = nz([-0.8 * r[0] + 0.4 * u[0] + 0.5 * f[0], 0.5, -0.8 * r[2] + 0.4 * u[2] + 0.5 * f[2]]);
  for (const p of parts) for (let t = 0; t + 2 < p.I.length; t += 3) {
    const id = [p.I[t], p.I[t + 1], p.I[t + 2]], w = id.map((i) => [p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]] as V), s = w.map((q) => { const e = sub(q, eye), z = dot(e, f); return [W / 2 + (dot(e, r) / z) * foc, W / 2 - (dot(e, u) / z) * foc, z]; });
    const A = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if (Math.abs(A) < 1e-6) continue;
    const x0 = Math.max(0, Math.floor(Math.min(s[0][0], s[1][0], s[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(s[0][0], s[1][0], s[2][0]))), y0 = Math.max(0, Math.floor(Math.min(s[0][1], s[1][1], s[2][1]))), y1 = Math.min(W - 1, Math.ceil(Math.max(s[0][1], s[1][1], s[2][1]))); if (x0 > x1 || y0 > y1) continue;
    const uv = id.map((i) => [p.UV[i * 2], p.UV[i * 2 + 1]]), e1 = sub(w[1], w[0]), e2 = sub(w[2], w[0]), a1 = uv[1][0] - uv[0][0], b1 = uv[1][1] - uv[0][1], a2 = uv[2][0] - uv[0][0], b2 = uv[2][1] - uv[0][1], D = a1 * b2 - a2 * b1 || 1e-12;
    const T = nz([(e1[0] * b2 - e2[0] * b1) / D, (e1[1] * b2 - e2[1] * b1) / D, (e1[2] * b2 - e2[2] * b1) / D]), B = nz([(e2[0] * a1 - e1[0] * a2) / D, (e2[1] * a1 - e1[1] * a2) / D, (e2[2] * a1 - e1[2] * a2) / D]);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + 0.5, Y = y + 0.5, k1 = ((X - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (Y - s[0][1])) / A, k2 = ((s[1][0] - s[0][0]) * (Y - s[0][1]) - (X - s[0][0]) * (s[1][1] - s[0][1])) / A, k0 = 1 - k1 - k2; if (k0 < 0 || k1 < 0 || k2 < 0) continue;
      const z = 1 / (k0 / s[0][2] + k1 / s[1][2] + k2 / s[2][2]), o = y * W + x; if (z >= Z[o]) continue; const c0 = (k0 * z) / s[0][2], c1 = (k1 * z) / s[1][2], c2 = (k2 * z) / s[2][2], mixv = (F: ArrayLike<number>, n: number, j: number) => F[id[0] * n + j] * c0 + F[id[1] * n + j] * c1 + F[id[2] * n + j] * c2;
      const U = mixv(p.UV, 2, 0), VV = mixv(p.UV, 2, 1); let col: V = [...p.tint]; let al = 1;
      if (p.tex) { const q = ((Math.floor((((VV % 1) + 1) % 1) * p.tex.h) % p.tex.h) * p.tex.w + Math.min(p.tex.w - 1, Math.max(0, Math.floor(U * p.tex.w)))) * 4; col = [col[0] * lin[p.tex.d[q]], col[1] * lin[p.tex.d[q + 1]], col[2] * lin[p.tex.d[q + 2]]]; al = p.tex.d[q + 3] / 255; }
      if (p.marks) {   // (composite.ts own marks: brown, pale, red, dark)
        p.marks(mixv(p.P0 ?? p.P, 3, 0), mixv(p.P0 ?? p.P, 3, 1), mixv(p.P0 ?? p.P, 3, 2), MK); const [brown, pale, red, dark] = MK, m = (col[0] + col[1] + col[2]) / 3, lift = Math.max(0.3, Math.min(1.5, m / MEAN[0])) ** 0.6, bare = [0.72, 0.47, 0.36];
        col = col.map((q, j) => { let c = q + (bare[j] * lift - q) * pale; c *= 1 - brown * [0.45, 0.62, 0.72][j]; c *= 1 - red * [0, 0.3, 0.26][j]; return c * (1 - 0.75 * dark); }) as V;
      }
      if (p.ink) { const R0 = p.P0 ?? p.P, k = p.ink.of(mixv(R0, 3, 0), mixv(R0, 3, 1), mixv(R0, 3, 2)); if (k > 0) col = col.map((q, j) => (q ** 0.4545 + (p.ink!.c[j] ** 0.4545 - q ** 0.4545) * k) ** 2.2) as V; }
      if (p.inkB) { const R0 = p.P0 ?? p.P, [k, n] = p.inkB.of(mixv(R0, 3, 0), mixv(R0, 3, 1), mixv(R0, 3, 2)); if (k > 0) col = col.map((q, j) => (q ** 0.4545 + ((p.inkB!.c[j] * (0.55 + 0.9 * n)) ** 0.4545 - q ** 0.4545) * k) ** 2.2) as V; }
      if (p.C) { col = [col[0] * mixv(p.C, 4, 0), col[1] * mixv(p.C, 4, 1), col[2] * mixv(p.C, 4, 2)]; al *= mixv(p.C, 4, 3); }
      if (p.cut && al < p.cut) continue; Z[o] = z;
      let n = nz([mixv(p.N, 3, 0), mixv(p.N, 3, 1), mixv(p.N, 3, 2)]); const v = nz(sub(eye, [w[0][0] * c0 + w[1][0] * c1 + w[2][0] * c2, w[0][1] * c0 + w[1][1] * c1 + w[2][1] * c2, w[0][2] * c0 + w[1][2] * c1 + w[2][2] * c2])); if (dot(n, v) < 0) n = [-n[0], -n[1], -n[2]];
      if (p.nrm) { const q = ((Math.floor((((VV % 1) + 1) % 1) * p.nrm.h) % p.nrm.h) * p.nrm.w + Math.min(p.nrm.w - 1, Math.max(0, Math.floor(U * p.nrm.w)))) * 4, nx = p.nrm.d[q] / 127.5 - 1, ny = p.nrm.d[q + 1] / 127.5 - 1; n = nz([n[0] + T[0] * nx + B[0] * ny, n[1] + T[1] * nx + B[1] * ny, n[2] + T[2] * nx + B[2] * ny]); }
      const L = 2.3 * Math.max(0, dot(n, sun)) + 0.8 * Math.max(0, dot(n, rim)) + 0.42 + 0.3 * n[1], h = nz([sun[0] + v[0], sun[1] + v[1], sun[2] + v[2]]), sp = p.gloss * Math.max(0, dot(n, h)) ** 22; for (let j = 0; j < 3; j++) O[o * 3 + j] = col[j] * L + sp;
    }
  }
  const out = Buffer.alloc(px * px * 3); for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) for (let j = 0; j < 3; j++) { let a = 0; for (let b = 0; b < SS * SS; b++) a += Math.min(1, O[((y * SS + (b >> 1)) * W + x * SS + (b & 1)) * 3 + j]); out[(y * px + x) * 3 + j] = Math.round(255 * (a / (SS * SS)) ** (1 / 2.2)); }
  return out;
}

async function main(): Promise<void> {
  const [out, who, list, views = 'front,three,side,back', pxs = '360'] = process.argv.slice(2), px = +pxs, phone = who.endsWith('.phone'), him = who.startsWith('him'), id = him ? 'hero-one' : 'cast-one', dir = `public/models/players/${id}/`, glb = readFileSync(`${dir}${id}.glb`), tier = phone ? 'mobile' : 'desktop';
  const jl = glb.readUInt32LE(12), J = JSON.parse(glb.subarray(20, 20 + jl).toString()), bin = glb.subarray(28 + jl), img = async (i: number | undefined): Promise<Tex | null> => { if (i == null) return null; const t = J.textures[i], im = J.images[t.source ?? t.extensions.EXT_texture_webp.source], bv = J.bufferViews[im.bufferView]; return load(Buffer.from(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength))); };
  const scene = new Scene(new NullEngine()); (scene.metadata ??= {}).felTier = tier; const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + glb.toString('base64'), scene, undefined, '.glb'); gateContainerRig(c, dir + id + '.glb');
  const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[]; ownMaterials(root, meshes); finishHeroOne(meshes, scene, 'desktop');
  const people: Record<string, Person> = process.env.PEOPLE ? JSON.parse(readFileSync(process.env.PEOPLE, 'utf8')) : {}, ref = skinOf({ root, skeleton: inst.skeletons[0], meshes }, scene)!; let H = headFieldOf(ref.body)!; const F = clothFieldOf(ref.body)!, s = H.local.scale, o = H.local.offset, base: (Part & { mesh: Mesh; kind: string })[] = []; let own: (Part & { mesh: Mesh }) | null = null;
  const clean = J.materials.find((m: { name: string }) => m.name === 'skin.face')?.extras?.felDress?.clean; void clean;
  for (const m of meshes as Mesh[]) {
    const P = m.getVerticesData(VertexBuffer.PositionKind); if (!P) continue; const jm = J.materials.find((x: { name: string }) => x.name === m.material?.name); if (!jm || /shoes|shorts/i.test(m.name)) continue; const b = jm.pbrMetallicRoughness, W = new Float32Array(P.length); for (let i = 0; i < P.length; i++) W[i] = P[i] * s + o[i % 3];
    const face = m.name === 'Body_face', hair = /^Hair_(?!lashes)/.test(m.name), tex = face ? await load(`${dir}${id.replace('-', '_')}.clean.webp`).catch(() => null) ?? (await img(b.baseColorTexture?.index)) : await img(b.baseColorTexture?.index), part: Part = { P: W, N: m.getVerticesData(VertexBuffer.NormalKind)!, UV: m.getVerticesData(VertexBuffer.UVKind)!, I: m.getIndices()!, tex, nrm: hair ? await img(jm.normalTexture?.index) : null, cut: hair ? 0.42 : /lash/.test(m.name) ? 0.4 : 0, tint: (b.baseColorFactor ?? [1, 1, 1]).slice(0, 3) as V, gloss: hair ? 0.02 : 0.05 };
    // standing, not arms out (POSE=0: as the file rests): what hangs over a shoulder is judged over the shoulder it will have
    if (process.env.POSE !== '0') {
      const JI = m.getVerticesData(VertexBuffer.MatricesIndicesKind), JW = m.getVerticesData(VertexBuffer.MatricesWeightsKind), bones = m.skeleton?.bones ?? [], Nn = Float32Array.from(part.N); if (JI && JW) {
        for (const [side, sg] of [['Left', 1], ['Right', -1]] as const) for (const [jn, turn] of [['Arm', 66], ['Shoulder', 6]] as const) {
          const top = bones.find((q) => bareBoneName(q.name) === side + jn); if (!top) continue; const t0 = absRest(top).getTranslation(), under = bones.map((q) => { for (let u: typeof q | null = q; u; u = u.getParent()) if (u === top) return true; return false; }), an = (-sg * turn * Math.PI) / 180, cs = Math.cos(an), sn = Math.sin(an);
          const turnBy = (A: Float32Array, i: number, ox: number, oy: number, w: number): void => { const dx = (A[i] - ox) * H.X[0] + (A[i + 1] - oy) * H.X[1], dy = (A[i] - ox) * H.Y[0] + (A[i + 1] - oy) * H.Y[1], nx = dx * cs - dy * sn - dx, ny = dx * sn + dy * cs - dy; A[i] += w * (nx * H.X[0] + ny * H.Y[0]); A[i + 1] += w * (nx * H.X[1] + ny * H.Y[1]); };
          for (let q = 0; q < W.length / 3; q++) { let w = 0; for (let j = 0; j < 4; j++) if (under[JI[q * 4 + j]]) w += JW[q * 4 + j]; if (w > 0.001) { turnBy(W, q * 3, t0.x, t0.y, w); turnBy(Nn, q * 3, 0, 0, w); } }
        }
        part.N = Nn;
      }
    }
    if (hair) own = { ...part, mesh: m }; else base.push({ ...part, mesh: m, kind: face || /^Body/.test(m.name) ? 'skin' : 'x' });
  }
  const sheet = await load('public' + (phone ? FINE_FILES.phone : FINE_FILES.albedo)), rel = phone ? null : await load('public' + FINE_FILES.normal), tiles: { input: Buffer; raw: { width: number; height: number; channels: 3 }; left: number; top: number }[] = [], V_ = views.split(',');
  const sk = ref.body.skeleton!, turn = (process.env.TURN ?? '30,14,8').split(',').map((x) => (+x * Math.PI) / 180), worn = turn.some((x) => x), fr = rigFrames(sk, root)!, toSkel = fr.restInv.get('Head')!.clone().multiply(absRest(findBone(sk, 'Head')!));
  const asRest = new Map(sk.bones.map((b) => { const n = b.getTransformNode()!; return [n, n.rotationQuaternion?.clone() ?? Quaternion.FromEulerVector(n.rotation)] as const; }));
  const settle = (): void => { root.computeWorldMatrix(true); for (const n of root.getDescendants(false)) (n as TransformNode).computeWorldMatrix?.(true); };
  const stand = (on: boolean): void => {
    for (const [n, q] of asRest) n.rotationQuaternion = q.clone(); settle(); if (on) {
      const back = Matrix.Invert(toSkel), ax = (d: ArrayLike<number>): Vector3 => Vector3.TransformNormal(Vector3.TransformNormal(new Vector3(d[0], d[1], d[2]), back), root.getWorldMatrix()).normalize();
      for (const [b, yaw, nod] of [['Spine2', 0, turn[2]], ['Neck', turn[0] * 0.4, turn[1] * 0.4], ['Head', turn[0] * 0.6, turn[1] * 0.6]] as const) { const n = boneNode(sk, b)!; n.rotate(ax(H.X), -nod, 1); settle(); n.rotate(ax(H.Y), yaw, 1); settle(); }
    }
    sk.prepare(true); for (const m of meshes) if (m.skeleton && m.skeleton !== sk) m.skeleton.prepare(true);
  };
  const styles = list.split(','); let row = 0;
  const FF = faceFrame((meshes.find((m) => m.name === 'eyes') as Mesh).getVerticesData('position')!, ref.body.getVerticesData('position')!);
  const asMade = base.map((b) => ({ ...b })), H0 = H;
  for (const st of styles) {
    const who_ = people[st], [, name, beard, hex] = who_ ? [st, who_.hair ?? 'own', who_.beard, who_.colour] : /^([^+#]+)(?:\+(\w+))?(#\w+)?$/.exec(st)!, t = Date.now(); let part = own!; H = H0; base.splice(0, base.length, ...asMade.map((b) => ({ ...b })));
    if (who_) {
      const W = shapeAmounts(who_.shapes ?? {}); const made = shapedRef(ref, W, scene); H = withPlainOf(headFieldOf(made)!, made, H0, ref.body); const q = who_.tone ? [1, 3, 5].map((i) => (parseInt(who_.tone!.slice(i, i + 2), 16) / 255) ** 2.2 / (him ? [0.27, 0.135, 0.075] : [0.36, 0.2, 0.115])[(i - 1) / 2]) : null;
      for (const b of base) {
        if (b.kind === 'skin') b.marks = undefined; if (who_.skin && b.kind === 'skin') { const K2 = who_.skin, lab = atomIndex(b.mesh.name === 'Body_face' ? 'face' : 'neck') + 1; b.marks = (x, y, z, out) => marksAt(K2, FF, (x - o[0]) / s, (y - o[1]) / s, (z - o[2]) / s, lab, 0.00025, out); }
        if (q && b.kind === 'skin') b.tint = [b.tint[0] * q[0], b.tint[1] * q[1], b.tint[2] * q[2]];
        const M = b.mesh.morphTargetManager, B = b.mesh.getVerticesData(VertexBuffer.PositionKind)!; if (!M) continue; const P = Float32Array.from(b.P), was = normals(b.P, b.I); let any = false;
        for (let i = 0; i < M.numTargets; i++) { const T = M.getTarget(i), w = W[T.name] ?? 0, d = w ? T.getPositions() : null; if (!d) continue; any = true; for (let j = 0; j < P.length; j++) P[j] += (d[j] - B[j]) * w * s; }
        if (any) { const now = normals(P, b.I), N = Float32Array.from(b.N); for (let j = 0; j < N.length; j++) N[j] += now[j] - was[j]; b.P = P; b.N = N; }
      }
    }
    if (name !== 'own') { const look = { style: name, beard: beard ?? null, acc: [], colour: hex ?? '#1C1614', colour2: null, tone: 'tips', accColour: '#C0A040', beardColour: hex ?? '#1C1614', skin: who_?.tone ?? '#8A5A3C' } as never, g = buildHair(H, look, { tier, winding: F.winding, follow: true, fine: true }); const ink = scalpInk(look), grain = scalpGrain(look); for (const b of base) b.ink = b.kind === 'skin' && g.skin ? { c: [...ink] as V, of: (x, y, z) => { const v = [x - H.c[0], y - H.c[1], z - H.c[2]], p = [H.X, H.Y, H.Z].map((A) => v[0] * A[0] + v[1] * A[1] + v[2] * A[2]) as V, [a, b2] = angOf(p[0], p[1], p[2]); if (p[1] < -0.12) return 0; const k = g.skin!(a, b2, p), n = k > 0 ? noise3(p[0] * 2900, p[1] * 700, p[2] * 2900) : 0.5; return k + (Math.min(1, Math.max(0, k + (n - 0.5) * 2.8 * k * (1.1 - k))) - k) * grain; } } : undefined; if (g.beard) { const inkB = beardInk(look); for (const b of base) if (b.kind === 'skin') b.inkB = { c: [...inkB] as V, of: (x, y, z) => { const v = [x - H.c[0], y - H.c[1], z - H.c[2]], p = [H.X, H.Y, H.Z].map((A) => v[0] * A[0] + v[1] * A[1] + v[2] * A[2]) as V; if (p[1] > 0.04 || p[1] < -0.21) return [0, 0]; const d = g.beard!(p), n = d > 0 ? 0.65 * noise3(p[0] * 2900, p[1] * 700, p[2] * 2900) + 0.35 * noise3(p[0] * 5500, p[1] * 1400, p[2] * 5500) : 0; return [d > 0 ? Math.min(1, Math.max(0, d + (n - 0.5) * 3.4 * d * (1.12 - d))) : 0, n]; } }; } else for (const b of base) b.inkB = undefined;
      part = { P: g.P, N: g.N, UV: g.UV, I: g.ind, C: hairColours(g, H, look, true), tex: sheet, nrm: rel, cut: 0.4, tint: [1, 1, 1], gloss: 0.025 } as never; console.log(st, 'triangles', g.tris, 'chains', g.chains.length, Date.now() - t, 'ms'); }
    const extra: Part[] = []; if (worn) {
      const W = shapeAmounts(who_?.shapes ?? {}), fit = shapedRef(ref, W, scene), look = { style: name === 'own' ? 'Bald' : name, beard: beard ?? null, acc: [], colour: hex ?? '#1C1614', colour2: null, tone: 'tips', accColour: '#C0A040', beardColour: hex ?? '#1C1614', skin: who_?.tone ?? '#8A5A3C' } as never; stand(false);
      if (name !== 'own') {
        syncHair({ root, skeleton: sk, meshes: [fit] }, look, { cover: 'none', fit, from: ref.body }); stand(true); const rig = hairSwingRigOf(root); if (rig) { for (let i = 0; i < 240; i++) stepSwing(rig, 1 / 60); rig.skeleton.prepare(true); }
        const parts = hairMeshesOf(root).map((m) => { const g = m.getVerticesData(VertexBuffer.PositionKind)!, sway = m.skeleton !== sk, q = skinned(g, m.getVerticesData(VertexBuffer.NormalKind)!, m, sway ? toSkel : null); return { P: q.P, N: q.N, UV: m.getVerticesData(VertexBuffer.UVKind)!, I: m.getIndices()!, C: m.getVerticesData(VertexBuffer.ColorKind)!, tex: sheet, nrm: rel, cut: 0.4, tint: [1, 1, 1] as V, gloss: 0.025 } as never; });
        part = parts[0]; extra.push(...parts.slice(1)); clearHair(root);
      } else stand(true);
      if (fit !== ref.body) fit.dispose();
      for (const b of name === 'own' && own ? [...base, own] : base) { const m = b.mesh; if (!m.skeleton) continue; const q = skinned(b.P, b.N, m, null); b.P0 = b.P; b.P = q.P; b.N = q.N; }
    }
    if (who_?.acc) {
      const F2 = clothFieldOf(ref.body)!, js: Record<string, [number, number, number]> = {}; for (const b of ref.body.skeleton!.bones) { const q = absRest(b).getTranslation(); js[bareBoneName(b.name)] = [q.x, q.y, q.z]; }
      const knit = [1, 3, 5].map((i) => (parseInt((who_.colour ?? '#2B3A67').slice(i, i + 2), 16) / 255) ** 2.2) as V, g = both(clothOf(F2, cutsOf(F2, H0, js, who_.acc as Parameters<typeof cutsOf>[3], 'Right', (() => { const u = new Uint8Array(F2.n); for (const p of ref.parts) if (p.under) u.fill(1, p.start, p.start + p.count); return u; })()), { scarf: knit, accent: [0.7, 0.05, 0.05], dark: [0.02, 0.02, 0.03], white: [0.75, 0.75, 0.72] }), (who_.acc as string[]).includes('scarf') ? hoodOf(F2, H0, knit, phone, Uint8Array.from(ref.atom, (q) => Number(q === atomIndex('ears')))) : null), c2 = who_.acc.includes('chain') ? chainOf(F2, H0, phone) : null;
      if ((who_.acc as string[]).includes('scarf')) for (const p of ref.parts) { const b = base.find((q) => q.mesh === p.mesh); if (!b) continue; const I0 = [...(b.I as number[])], no = atomIndex('ears'); b.I = I0.filter((_, i) => { const t = i - (i % 3); return ![0, 1, 2].some((j) => ref.atom[p.start + I0[t + j]] === no); }); }   // (the ears are off under it, as in the game)
      for (const [q, tint] of [[g, [1, 1, 1]], [c2, [0.75, 0.5, 0.15]]] as const) if (q) { extra.push({ P: q.P, N: q.N, UV: q.UV, I: q.I, C: q.C, tex: null, nrm: null, cut: 0, tint: [...tint] as V, gloss: q === c2 ? 1.2 : 0.02 }); console.log('acc triangles', q.I.length / 3); }
    }
    for (const [i, v] of V_.entries()) {
      const spot = ({ body: [0, -0.75, 0, 3.4, 0.62], armR: [-0.42, -0.2, 0, 1.3, 0.62], armL: [0.42, -0.2, 0, 1.3, 0.62], legs: [0, -1.25, 0, 1.9, 0.6], neck: [0, -0.14, 0.05, 0.62, 0.5] } as Record<string, number[]>)[v];
      if (spot) { const L2 = [0, 1, 2].map((j) => H.c[j] + spot[0] * H.X[j] + spot[1] * H.Y[j] + spot[2] * H.Z[j]) as V, E = [0, 1, 2].map((j) => L2[j] + spot[3] * (H.Z[j] * 0.93 + H.Y[j] * 0.12 + H.X[j] * 0.3)) as V; tiles.push({ input: draw([...base, part, ...extra], E, L2, px, spot[4]), raw: { width: px, height: px, channels: 3 }, left: i * px, top: row * px }); continue; }
      const a = { front: 0, three: 38, side: 90, back: 180, close: 25, top: 0 }[v] ?? +v, d = v === 'close' ? 0.42 : 0.92, el = v === 'top' ? 0.9 : 0.05, R = (x: number, y: number, z: number): V => [H.c[0] + x * H.X[0] + y * H.Y[0] + z * H.Z[0], H.c[1] + x * H.X[1] + y * H.Y[1] + z * H.Z[1], H.c[2] + x * H.X[2] + y * H.Y[2] + z * H.Z[2]], A = (a * Math.PI) / 180;
      tiles.push({ input: draw([...base, part, ...extra], R(Math.sin(A) * d * Math.cos(el), Math.sin(el) * d, Math.cos(A) * d * Math.cos(el)), R(0, v === 'close' ? 0 : -0.045, 0), px, v === 'close' ? 0.52 : 0.46), raw: { width: px, height: px, channels: 3 }, left: i * px, top: row * px });
    }
    row++;
  }
  await sharp({ create: { width: V_.length * px, height: row * px, channels: 3, background: '#222' } }).composite(tiles).jpeg({ quality: 90 }).toFile(out); process.exit(0);
}
void main();
