/**
 * THE OLD LAMPS, drawn (lane/world-change, world.changeReact): one mesh for all five, one draw, and only from Palm Key and near it. The glass is
 * dark until its lamp is woken, then it comes up over a second (no flash) and lays a pool of light on the ground in the magic effects' own draws.
 */
import { Color3, Matrix, Mesh, MeshBuilder, StandardMaterial, VertexBuffer, type Scene } from '@babylonjs/core';
import { holdKit } from '@/lib/babylon/visual/magicFx/worldMarks';
import { magicOneOn } from '@/lib/babylon/visual/magicFx/switches';
import { LAMP, type OldLamps } from './zoneLamps';

/** Drawn within this of the nearest lamp (m). */
export const LAMP_SEEN_M = 90;
export const LAMP_WAKE_SEC = 1;
const POST = new Color3(0.32, 0.34, 0.36), DARK = new Color3(0.2, 0.22, 0.26), LIT = new Color3(2.4, 1.9, 1.1);
export interface LampsView { frame(tSec: number, me: { x: number; z: number }): void; tris: number; dispose(): void }

export function mountLamps(scene: Scene, lamps: OldLamps): LampsView {
  const parts: Mesh[] = [], glass: number[] = [];   // for each lamp: a foot, a post, the glass, a cap
  const box = (w: number, h: number, y: number, x: number, z: number): void => { const m = MeshBuilder.CreateBox('l', { width: w, depth: w, height: h }, scene); m.bakeTransformIntoVertices(Matrix.Translation(x, y + h / 2, z)); parts.push(m); };
  for (const l of lamps.lamps) { box(0.44, 0.3, l.y - 0.1, l.x, l.z); box(0.16, LAMP.h - 0.8, l.y + 0.15, l.x, l.z); glass.push(parts.length); box(0.4, 0.5, l.y + LAMP.h - 0.65, l.x, l.z); box(0.52, 0.14, l.y + LAMP.h - 0.15, l.x, l.z); }
  const per = parts[0].getTotalVertices(), mesh = Mesh.MergeMeshes(parts, true, true)!, mat = new StandardMaterial('__change_lamps_mat', scene);
  mesh.name = '__change_lamps'; mat.specularColor = Color3.Black(); mat.emissiveColor = new Color3(0.3, 0.3, 0.3); mesh.material = mat; mesh.isPickable = false; mesh.receiveShadows = true; mesh.freezeWorldMatrix(); mesh.refreshBoundingInfo();
  const col = new Float32Array(mesh.getTotalVertices() * 4);
  const paint = (part: number, c: Color3): void => { for (let v = part * per; v < (part + 1) * per; v++) { col[v * 4] = c.r; col[v * 4 + 1] = c.g; col[v * 4 + 2] = c.b; col[v * 4 + 3] = 1; } };
  for (let p = 0; p < lamps.lamps.length * 4; p++) paint(p, glass.includes(p) ? DARK : POST);
  mesh.setVerticesData(VertexBuffer.ColorKind, col, true);
  let now = 0;
  const up = (id: string): number => { const t = lamps.lit.get(id); return t === undefined ? 0 : Math.min(1, Math.max(0, (now - t) / LAMP_WAKE_SEC)); };
  const off = magicOneOn() ? holdKit(scene).add({ ground: (k) => { if (mesh.isEnabled()) for (const l of lamps.lamps) { const a = up(l.id); if (a > 0) k.lit(l.x, l.y + 0.03, l.z, LAMP.nearM * 1.7, [1, 0.8, 0.45], 0.75 * a); } } }) : null;
  const c = new Color3(); let done = 0;
  return {
    tris: mesh.getTotalIndices() / 3,
    frame(tSec, me) {
      now = tSec; const near = lamps.distTo(me.x, me.z) <= LAMP_SEEN_M; if (mesh.isEnabled() !== near) mesh.setEnabled(near);
      const sum = lamps.lamps.reduce((n, l) => n + up(l.id), 0);
      if (sum !== done) { done = sum; lamps.lamps.forEach((l, i) => { Color3.LerpToRef(DARK, LIT, up(l.id), c); paint(glass[i], c); }); mesh.updateVerticesData(VertexBuffer.ColorKind, col); }
    },
    dispose() { off?.(); mesh.dispose(); mat.dispose(); },
  };
}
