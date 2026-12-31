/**
 * WHAT CARRIES YOUR FRIENDS (lane/travel, travel.friendsAir): the planes and partners under the party's figures (cityPresenceView.ts), all in ONE small
 * mesh of their own: made with the first, hidden with none. Boxes with their colours in the vertices, in the figures' material; no texture, no file.
 */
import { Color3, Mesh, VertexBuffer, VertexData, type Material, type Scene, type TransformNode } from '@babylonjs/core';
import { CRAFT, CRAFT_BOXES } from './cityPresenceAir';

export interface Carried { air: 'plane' | 'partner'; x: number; y: number; z: number; yaw: number; bank: number }
export interface CraftView { draw(on: readonly Carried[]): void; hide(): void; dispose(): void }

/** A slot the smaller craft has no box for: folded away inside it. */
const NO_BOX = [0, 0, 0.5, 0.5, 0, 0] as const;
/** A box's six faces: the way each looks, and its corners as (x, y, z) ends, in the figures' winding. */
const FACES: ReadonlyArray<readonly [readonly [number, number, number], ReadonlyArray<readonly [0 | 1, 0 | 1, 0 | 1]>]> = [
  [[0, 1, 0], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]], [[1, 0, 0], [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]]],
  [[0, 0, 1], [[1, 0, 1], [0, 0, 1], [0, 1, 1], [1, 1, 1]]], [[-1, 0, 0], [[0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 1, 1]]], [[0, -1, 0], [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]]],
];

export function mountCrafts(scene: Scene, parent: TransformNode, mat: Material): CraftView {
  let craft: Mesh | null = null, craftPos = new Float32Array(0), craftKey = '';
  return {
    draw(on) {
      const key = on.map((s) => s.air).join();
      if (!on.length) { craft?.setEnabled(false); return; }
      if (!craft || key !== craftKey) {
        craftKey = key; craft?.dispose();
        const N = on.length * CRAFT_BOXES * 24, c = new Float32Array(N * 4), nr = new Float32Array(N * 3), idx: number[] = [];
        craftPos = new Float32Array(N * 3);
        on.forEach((s, f) => CRAFT[s.air].forEach(([, hex], b) => {
          const q = Color3.FromHexString(hex).toLinearSpace(), at = (f * CRAFT_BOXES + b) * 24;
          for (let v = 0; v < 24; v++) c.set([q.r, q.g, q.b, 1], (at + v) * 4);
          for (let k = 0; k < 6; k++) { const i = at + k * 4; idx.push(i, i + 1, i + 2, i, i + 2, i + 3); }
        }));
        const vd = new VertexData(); vd.positions = craftPos; vd.normals = nr; vd.colors = c; vd.indices = idx;
        craft = new Mesh('city_friends_craft', scene); vd.applyToMesh(craft, true); craft.parent = parent; craft.isPickable = false; craft.material = mat;
      }
      const nr = craft.getVerticesData(VertexBuffer.NormalKind)!;
      on.forEach((s, f) => {
        const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), cb = Math.cos(s.bank), sb = Math.sin(s.bank);
        const put = (i: number, l: readonly number[], n: readonly number[]): void => {
          const x = l[0] * cb + l[1] * sb, y = l[1] * cb - l[0] * sb, a = n[0] * cb + n[1] * sb, b = n[1] * cb - n[0] * sb;
          craftPos[i * 3] = s.x + x * cy + l[2] * sy; craftPos[i * 3 + 1] = s.y + y; craftPos[i * 3 + 2] = s.z - x * sy + l[2] * cy;
          nr[i * 3] = a * cy + n[2] * sy; nr[i * 3 + 1] = b; nr[i * 3 + 2] = -a * sy + n[2] * cy;
        };
        const parts = CRAFT[s.air];
        for (let b = 0; b < CRAFT_BOXES; b++) { const box = parts[b]?.[0] ?? NO_BOX; FACES.forEach(([n, cs], k) => cs.forEach((c, v) => put((f * CRAFT_BOXES + b) * 24 + k * 4 + v, [box[c[0]], box[2 + c[1]], box[4 + c[2]]], n))); }
      });
      craft.updateVerticesData(VertexBuffer.PositionKind, craftPos); craft.updateVerticesData(VertexBuffer.NormalKind, nr);
      craft.refreshBoundingInfo(); craft.setEnabled(true);
    },
    hide() { craft?.setEnabled(false); },
    dispose() { craft?.dispose(); craft = null; },
  };
}
