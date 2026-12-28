/** HOMES AND BUILDINGS: a document as the room you walk in (lane/homes-cities): where it stands in the city's room bay, and what is solid there. Pure. */
import { ROOM_BAY } from '@/lib/adventure/city/interior/roomBay';
import { block, flat, type GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import { CELL, cellX, cellZ, edgePoint, floorCells, frontDoor, type BuildDoc } from './doc';
import { insideBoxes } from './plan';

/** The middle of the house (it stands at the middle of the bay). */
export function houseMid(d: BuildDoc): [number, number] {
  let [a, b, c, e] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of d.parts) if (p.p === 'floor') { const x = cellX(d, p.c[0]), z = cellZ(d, p.c[2]); a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); e = Math.max(e, z); }
  return Number.isFinite(a) ? [(a + b) / 2, (c + e) / 2] : [0, 0];
}
/** A point of the document, in the bay. */
export const toBay = (mid: readonly [number, number], x: number, z: number): [number, number] => [ROOM_BAY[0] + x - mid[0], ROOM_BAY[1] + z - mid[1]];
export const fromBay = (mid: readonly [number, number], x: number, z: number): [number, number] => [x - ROOM_BAY[0] + mid[0], z - ROOM_BAY[1] + mid[1]];

/** The room's floor, everything past its walls, its walls and its things. */
export function roomPieces(d: BuildDoc, mid: readonly [number, number], id: string): GroundPiece[] {
  const [x0, z0] = [ROOM_BAY[0] - 24, ROOM_BAY[1] - 24], out: GroundPiece[] = [flat(`${id}.floor`, x0, x0 + 48, z0, z0 + 48, 0)], cells = floorCells(d), H = CELL / 2 + 0.1;
  for (let z = -1; z <= d.size[1]; z++) for (let x = -1; x <= d.size[0]; x++) {
    if (cells.has(`0:${x}:${z}`)) continue;
    const [wx, wz] = toBay(mid, cellX(d, x), cellZ(d, z));
    if (Math.abs(wx - ROOM_BAY[0]) < 26 && Math.abs(wz - ROOM_BAY[1]) < 26) out.push(block(`${id}.out.${x}.${z}`, wx - H, wx + H, wz - H, wz + H, 6));
  }
  for (const b of insideBoxes(d)) { const [ax, az] = toBay(mid, b.minX, b.minZ), [bx, bz] = toBay(mid, b.maxX, b.maxZ); out.push(block(`${id}.${b.id}`, ax, bx, az, bz, b.y1 - b.y0 < 0.45 ? b.y1 : Math.max(1.2, b.y1), b.y0)); }
  return out;
}
/** Where you stand when you come in, and where you look. */
export function roomEntry(d: BuildDoc, mid: readonly [number, number]): { at: [number, number]; look: [number, number] } {
  const f = frontDoor(d);
  return { at: toBay(mid, ...(f ? edgePoint(d, f.c, f.t, -1.3) : [0, 0] as [number, number])), look: toBay(mid, ...(f ? edgePoint(d, f.c, f.t, -7) : [0, -5] as [number, number])) };
}
