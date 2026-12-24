// THE BALLPARK'S FIELD, THE TENNIS NET AND PENALTY'S MELTED STANDS IN THE ONE LOOK (lane/one-look-c, 2026-12-24; docs/ONE-LOOK.md).
//
// The Derby and Baseball stand in one baked ballpark whose grass, clay and seats share one shattered picture: up close its field is a smear of
// olive and orange, and it slopes (0.8 m under the plate's level behind the batter, 1 m over it at the wall), so it covered the mode's own
// painted diamond and the pitcher and fielders stood in it to the shin. Under the look the scan's field goes under the floor and its stands
// stay: the painted diamond the mode already builds (and already pays for) shows, level with the feet and the ball.
import { Color3, PBRMaterial, RawTexture, Texture, VertexBuffer } from '@babylonjs/core';
import type { Mesh, Scene, TransformNode } from '@babylonjs/core';
import { flattenMapBoxes, type FlattenBox } from '../visual/mapSurgery';

/** The part of a stage model that is its own field, in world metres: everything lower than its first row of seats, inside its stands. */
export const STAGE_FIELDS: Readonly<Record<string, readonly FlattenBox[]>> = {
  ballpark: [{ x: [-52, 52], z: [-58, 66], yAbove: -3, yBelow: 1.3, floorY: -0.3 },
    { x: [-26, 26], z: [-38, 39], yAbove: -3, yBelow: 12, floorY: -0.3 }],   // between the plate and the wall nothing of the scan stands: a loose shard did
  stadium: [{ x: [-34, 34], z: [-32, 36], yAbove: -3, yBelow: 0.5, floorY: -0.3 }],
};
/** Put a stage model's own field under the mode's floor. Returns the vertices moved (0 for a model with a good field of its own). */
export function sinkStageField(stage: TransformNode, model: string): number {
  const boxes = STAGE_FIELDS[model];
  return boxes ? flattenMapBoxes(stage, [...boxes]) : 0;
}

/** Scans whose every piece is a melted lump, and which the place no longer needs: Penalty's 22 m stadium scan was its stage until the real
 *  bowl came to stand round the pitch; since then it was grey rubble behind the glass and draped sheets beside the goal. */
export const MELTED_SCANS: ReadonlySet<string> = new Set(['soccer-stadium']);
/** Stop drawing a melted scan (its height and its walls still answer whoever asks). Returns the meshes hidden. */
export function hideMeltedScan(node: TransformNode, key: string): number {
  if (!MELTED_SCANS.has(key)) return 0;
  const list = node.getChildMeshes(false);
  for (const m of list) m.isVisible = false;
  roughGrass(node.getScene());
  return list.length;
}
/** Penalty's own ground (44 x 58 m, hidden since the scan came) comes back as the rough grass past the painted pitch: 5 cm under it, no marks, and
 *  wide enough to reach the bowl. The bowl's grass burned lime there under the lamps. */
export const ROUGH_GRASS = { color: '#2f5f2c', y: -0.05, wide: 1.45 };
function roughGrass(scene: Scene): void {
  const g = scene.getMeshByName('venue_ground'); if (!g || g.isVisible) return;
  const m = new PBRMaterial('one_rough_grass', scene);
  m.albedoColor = Color3.FromHexString(ROUGH_GRASS.color).toLinearSpace(); m.metallic = 0; m.roughness = 1; m.environmentIntensity = 0.35;
  g.material = m; g.position.y = ROUGH_GRASS.y; g.scaling.x *= ROUGH_GRASS.wide; g.scaling.z *= ROUGH_GRASS.wide; g.isVisible = true;
  g.onDisposeObservable.addOnce(() => m.dispose());
}

/** One stretch of a court's net, repeated along it: this many holes wide and high in the picture, how many times over a net's length. */
export const NET = { w: 64, h: 128, across: 4, down: 8, tape: 0.13, foot: 0.04, repeat: 14 } as const;
/** Pure: a net's colour and cover at pixel (x, y), y from the bottom: a white tape along the top, cords under it, air between. */
export function netAt(x: number, y: number): readonly [number, number, number, number] {
  const v = y / NET.h;
  if (v > 1 - NET.tape) { const hem = v < 1 - NET.tape + 0.02 || v > 0.985; return hem ? [206, 208, 206, 255] : [246, 246, 240, 255]; }
  if (v < NET.foot) return [70, 76, 84, 235];
  const cw = NET.w / NET.across, ch = NET.h * (1 - NET.tape) / NET.down, cord = x % cw < 1.6 || y % ch < 1.6;
  return cord ? [58, 66, 76, 225] : [58, 66, 76, 14];   // the holes keep the cords' colour, so a far net thins out instead of turning grey
}
/** A box's two faces carry their picture opposite ways up: set the net's own from its shape, so the tape is the top of both. */
export function uprightNet(m: Mesh): number[] | null {
  const p = m.getVerticesData(VertexBuffer.PositionKind), was = m.getVerticesData(VertexBuffer.UVKind); if (!p || !was) return null;
  let lx = Infinity, hx = -Infinity, ly = Infinity, hy = -Infinity;
  for (let i = 0; i < p.length; i += 3) { lx = Math.min(lx, p[i]); hx = Math.max(hx, p[i]); ly = Math.min(ly, p[i + 1]); hy = Math.max(hy, p[i + 1]); }
  const uv: number[] = []; for (let i = 0; i < p.length; i += 3) uv.push((p[i] - lx) / (hx - lx || 1), (p[i + 1] - ly) / (hy - ly || 1));
  m.setVerticesData(VertexBuffer.UVKind, uv); return Array.from(was);
}
export function netTexture(scene: Scene): RawTexture {
  const d = new Uint8Array(NET.w * NET.h * 4);
  for (let y = 0; y < NET.h; y++) for (let x = 0; x < NET.w; x++) d.set(netAt(x, y), (y * NET.w + x) * 4);
  const t = RawTexture.CreateRGBATexture(d, NET.w, NET.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = 'fel_one_net'; t.hasAlpha = true; t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.CLAMP_ADDRESSMODE; t.uScale = NET.repeat; t.anisotropicFilteringLevel = 4;
  return t;
}
