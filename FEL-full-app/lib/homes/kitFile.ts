/**
 * HOMES: reading the kit (lane/homes-cities). public/models/homes/kit.glb is a plain glTF binary that scripts/homes-kit/build_kit.py
 * writes; this reads exactly what that writes (positions, normals, uvs, own colours, and _FEL = paint slot, sheet row, glow, shade) into
 * flat arrays, so the game, the tests and Nexus all merge the same pieces. Pure: no Babylon.
 */
export interface KitPiece { pos: Float32Array; nrm: Float32Array; uv: Float32Array; rgb: Float32Array; fel: Uint8Array; idx: Uint16Array }
export type Kit = ReadonlyMap<string, KitPiece>;
/** _FEL's paint slots, as the script names them. */
export const SLOT = { own: 0, paint: 1, trim: 2, light: 3, dark: 4, finish: 5 } as const;

interface Acc { bufferView: number; componentType: number; count: number }
interface Gltf {
  nodes: Array<{ name: string; mesh: number; scale?: [number, number, number] }>;
  meshes: Array<{ primitives: Array<{ attributes: Record<string, number>; indices: number }> }>;
  accessors: Acc[]; bufferViews: Array<{ byteOffset?: number; byteStride?: number }>;
}

export function readKit(file: ArrayBuffer): Kit {
  const v = new DataView(file);
  if (v.byteLength < 28 || v.getUint32(0, true) !== 0x46546c67) throw new Error('homes kit: not a glb file');
  const jl = v.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, jl))) as Gltf, bin = 20 + jl + 8;
  const read = (ai: number, n: number, size: number, get: (at: number) => number): Float32Array => {
    const a = g.accessors[ai], b = g.bufferViews[a.bufferView], stride = b.byteStride || n * size, out = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = get(bin + (b.byteOffset ?? 0) + i * stride + k * size);
    return out;
  };
  const kit = new Map<string, KitPiece>();
  for (const node of g.nodes) {
    const p = g.meshes[node.mesh].primitives[0], A = p.attributes, s = node.scale?.[0] ?? 1;
    const pos = read(A.POSITION, 3, 2, (at) => (v.getInt16(at, true) / 32767) * s), nrm = read(A.NORMAL, 3, 1, (at) => v.getInt8(at) / 127);
    const uv = read(A.TEXCOORD_0, 2, 2, (at) => v.getInt16(at, true) / 32767), c4 = read(A.COLOR_0, 4, 1, (at) => v.getUint8(at) / 255), rgb = new Float32Array((c4.length / 4) * 3);
    for (let i = 0; i < c4.length / 4; i++) { rgb[i * 3] = c4[i * 4]; rgb[i * 3 + 1] = c4[i * 4 + 1]; rgb[i * 3 + 2] = c4[i * 4 + 2]; }
    const fel = Uint8Array.from(read(A._FEL, 4, 1, (at) => v.getUint8(at)));
    const ia = g.accessors[p.indices], ib = g.bufferViews[ia.bufferView], idx = new Uint16Array(ia.count);
    for (let i = 0; i < ia.count; i++) idx[i] = v.getUint16(bin + (ib.byteOffset ?? 0) + i * 2, true);
    kit.set(node.name, { pos, nrm, uv, rgb, fel, idx });
  }
  return kit;
}

/** The trim sheet's rows, as sheet.py's ROWS: [top pixel, height] of 2048, metres up the row. `homes.test.ts` holds them to that file. */
export const SHEET_ROWS: ReadonlyArray<readonly [top: number, h: number, metres: number]> = [
  [0, 384, 3], [384, 384, 3], [768, 256, 3], [1024, 320, 3], [1344, 192, 2], [1536, 128, 2], [1664, 128, 1.2], [1792, 64, 0.25], [1856, 64, 0.3], [1920, 64, 0.6], [1984, 64, 1],
];
export const SHEET_M = 4;
/** v on the sheet (up from its bottom, as Babylon reads a picture) for a point `k` 0..1 up a row; the row's edge pixels are kept out. */
export function sheetV(row: number, k: number): number {
  const [top, h] = SHEET_ROWS[row] ?? SHEET_ROWS[10], pad = 9;
  return 1 - (top + h - pad - Math.min(1, Math.max(0, k)) * (h - 2 * pad)) / 2048;
}
