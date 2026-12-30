/**
 * A LANDING STRIP, DRAWN (lane/travel): asphalt, edge lines, a dashed middle, bars at both ends and a windsock beside it, in one mesh with its
 * colours in the vertices: one draw, no texture, no file. Skyfield's needs none (it is painted into the city's ground).
 */
import { Color3, Mesh, StandardMaterial, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import type { TravelPiece } from './templates';

const ASPHALT = '#3E4044', PAINT = '#E8E4D8', POLE = '#9AA0A8', SOCK = '#E07A3A';
/** Over the grass, and the paint over the asphalt (m). */
const LIFT = 0.03, PAINT_UP = 0.02;

export interface StripView { readonly mesh: Mesh; dispose(): void }

export function mountStripView(scene: Scene, parent: TransformNode | null, strip: TravelPiece): StripView {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  /** Four corners in the strip's own frame (x across, z along), seen from the side `n` points to. */
  const quad = (c: readonly (readonly [number, number, number])[], n: readonly [number, number, number], hex: string): void => {
    const v = pos.length / 3, k = Color3.FromHexString(hex);
    for (const p of c) { pos.push(...p); nor.push(...n); col.push(k.r, k.g, k.b, 1); }
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  };
  const flat = (x0: number, x1: number, z0: number, z1: number, y: number, hex: string): void => quad([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, 1, 0], hex);
  const L = strip.length / 2, W = strip.width / 2, up = LIFT + PAINT_UP;
  flat(-W, W, -L, L, LIFT, ASPHALT);
  for (const s of [-1, 1]) flat(s * (W - 0.5) - 0.12, s * (W - 0.5) + 0.12, -L + 1, L - 1, up, PAINT);
  for (let z = -L + 14; z + 5 <= L - 12; z += 10) flat(-0.2, 0.2, z, z + 5, up, PAINT);
  for (const e of [-1, 1]) for (let x = -W + 1.6; x <= W - 1.5; x += 2) flat(x, x + 1, e < 0 ? -L + 2 : L - 9, e < 0 ? -L + 9 : L - 2, up, PAINT);
  // the windsock, clear of the wings: a thin pole and a cone of cloth
  const px = W + 3.5, pz = L - 26, H = 4.2;
  const tube = (a: (t: number) => [number, number, number], b: (t: number) => [number, number, number], n: (t: number) => [number, number, number], sides: number, hex: (i: number) => string): void => {
    for (let i = 0; i < sides; i++) { const t0 = (i / sides) * Math.PI * 2, t1 = ((i + 1) / sides) * Math.PI * 2; quad([a(t0), a(t1), b(t1), b(t0)], n((t0 + t1) / 2), hex(i)); }
  };
  tube((t) => [px + Math.cos(t) * 0.06, 0, pz + Math.sin(t) * 0.06], (t) => [px + Math.cos(t) * 0.06, H, pz + Math.sin(t) * 0.06], (t) => [Math.cos(t), 0, Math.sin(t)], 5, () => POLE);
  for (let k = 0; k < 4; k++) {
    const r = (q: number): number => 0.38 - 0.055 * q, at = (q: number, t: number): [number, number, number] => [px + Math.cos(t) * r(q), H - 0.3 - q * 0.08 + Math.sin(t) * r(q), pz - q * 0.55];
    tube((t) => at(k, t), (t) => at(k + 1, t), (t) => [Math.cos(t), Math.sin(t), 0], 8, () => (k % 2 ? PAINT : SOCK));
  }
  const mesh = new Mesh('travel_strip', scene), vd = new VertexData(), mat = new StandardMaterial('travel_strip_mat', scene);
  vd.positions = pos; vd.normals = nor; vd.colors = col; vd.indices = idx;
  vd.applyToMesh(mesh);
  mat.specularColor = Color3.Black(); mat.backFaceCulling = false; mat.zOffset = -2;
  mesh.material = mat; mesh.isPickable = false; mesh.metadata = { felNoFade: true };
  mesh.parent = parent;
  mesh.position.set(strip.at[0], strip.at[1], strip.at[2]); mesh.rotation.y = strip.yaw;
  mesh.freezeWorldMatrix();
  return { mesh, dispose() { mesh.dispose(); mat.dispose(); } };
}
