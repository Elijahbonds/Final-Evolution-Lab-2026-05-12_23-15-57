/**
 * THE FINDS, DRAWN (lane/travel, travel.finds): the ones near you and not yet found, in one mesh with their colours in the vertices: one draw, or
 * none where there is nothing near. Built again only when what is near has changed. Unlit, breathing a little; no texture, no file.
 */
import { Color3, Mesh, StandardMaterial, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import { FIND, type TravelFind } from './finds';

/** Seen from this near (m), phone and computer. [TUNE] */
const SHOW_M = { phone: 170, desk: 300 } as const;
const GOLD = '#FFC65A', TEAL = '#5EEAD4', GLASS = '#FFE9B0', IRON = '#3E4044';
const LOOK_SEC = 0.25, TUBE = 0.28;
/** A ramp's ring this near the camera (m) is not drawn: two of them hang where you arrive, right across the view (2026-12-30). You take it before the camera gets there. */
const IN_THE_LENS_M = 6;
/** The lantern's size against its first drawing: seen from the next district. [TUNE] by eye */
const TALL = 1.6;

export interface FindsView { frame(dt: number, p: { x: number; y: number; z: number }): void; readonly shown: number; readonly mesh: Mesh; dispose(): void }

type Out = { pos: number[]; col: number[]; idx: number[] };
const rgb = (hex: string): [number, number, number] => { const c = Color3.FromHexString(hex); return [c.r, c.g, c.b]; };

function ring(o: Out, f: TravelFind, hex: string, sides: number): void {
  const base = o.pos.length / 3, [r, g, b] = rgb(hex), sx = Math.cos(f.yaw), sz = -Math.sin(f.yaw), nx = Math.sin(f.yaw), nz = Math.cos(f.yaw), t = f.kind === 'ramp' ? TUBE * 0.5 : TUBE;
  for (let i = 0; i < sides; i++) for (let k = 0; k < 4; k++) {
    const a = (i / sides) * Math.PI * 2, q = (k / 4) * Math.PI * 2, R = f.r + Math.cos(q) * t, d = Math.sin(q) * t, u = Math.cos(a) * R;
    o.pos.push(f.x + sx * u + nx * d, f.y + Math.sin(a) * R, f.z + sz * u + nz * d);
    const lit = 0.78 + 0.22 * Math.cos(q + Math.PI);   // the inner edge a little brighter
    o.col.push(r * lit, g * lit, b * lit, 1);
  }
  for (let i = 0; i < sides; i++) for (let k = 0; k < 4; k++) {
    const p = base + i * 4 + k, q = base + i * 4 + ((k + 1) % 4), p2 = base + ((i + 1) % sides) * 4 + k, q2 = base + ((i + 1) % sides) * 4 + ((k + 1) % 4);
    o.idx.push(p, p2, q2, p, q2, q);
  }
}

/** A standing lantern: a post, a glowing body, a cap. Square, tapering tiers. */
function lantern(o: Out, f: TravelFind): void {
  const y0 = f.y - FIND.roofUp;
  const tier = (h0: number, w0: number, h1: number, w1: number, hex: string): void => {
    const v = o.pos.length / 3, [r, g, b] = rgb(hex);
    for (const [h, w] of [[h0 * TALL, w0 * TALL], [h1 * TALL, w1 * TALL]] as const) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { o.pos.push(f.x + sx * w, y0 + h, f.z + sz * w); o.col.push(r, g, b, 1); }
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; o.idx.push(v + k, v + k + 4, v + n + 4, v + k, v + n + 4, v + n); }
    o.idx.push(v + 4, v + 6, v + 5, v + 4, v + 7, v + 6);
  };
  tier(0, 0.35, 0.12, 0.35, IRON); tier(0.12, 0.07, 0.6, 0.07, IRON); tier(0.6, 0.3, 1.5, 0.42, GLASS); tier(1.5, 0.55, 1.95, 0.08, GOLD);
}

export function mountFindsView(scene: Scene, parent: TransformNode | null, open: () => readonly TravelFind[], phone: boolean): FindsView {
  const mesh = new Mesh('travel_finds', scene), mat = new StandardMaterial('travel_finds_mat', scene);
  mat.disableLighting = true; mat.emissiveColor = Color3.White(); mat.backFaceCulling = false;
  mesh.material = mat; mesh.isPickable = false; mesh.metadata = { felNoFade: true }; mesh.parent = parent; mesh.setEnabled(false);
  const far = phone ? SHOW_M.phone : SHOW_M.desk;
  let key = '', sec = LOOK_SEC, t = 0, shown = 0;
  return {
    mesh,
    get shown() { return shown; },
    frame(dt, p) {
      t += dt; sec += dt;
      if (shown) { const k = 0.9 + 0.1 * Math.sin(t * 2.4); mat.emissiveColor.set(k, k, k); }
      if (sec < LOOK_SEC) return;
      sec = 0;
      const c = scene.activeCamera?.globalPosition, o3 = parent?.getAbsolutePosition(), cx = c ? c.x - (o3?.x ?? 0) : NaN, cy = c ? c.y - (o3?.y ?? 0) : NaN, cz = c ? c.z - (o3?.z ?? 0) : NaN;
      const near = open().filter((f) => Math.hypot(f.x - p.x, f.z - p.z) < far && !(f.kind === 'ramp' && Math.hypot(f.x - cx, f.y - cy, f.z - cz) < IN_THE_LENS_M)), now = near.map((f) => f.id).join();
      if (now === key) return;
      key = now; shown = near.length;
      mesh.setEnabled(shown > 0);
      if (!shown) return;
      const o: Out = { pos: [], col: [], idx: [] }, vd = new VertexData();
      for (const f of near) if (f.kind === 'roof') lantern(o, f); else ring(o, f, f.kind === 'sky' ? GOLD : TEAL, f.kind === 'sky' ? 28 : 18);
      vd.positions = o.pos; vd.colors = o.col; vd.indices = o.idx;
      vd.applyToMesh(mesh, true);
      mesh.refreshBoundingInfo();
    },
    dispose() { mesh.dispose(); mat.dispose(); },
  };
}
