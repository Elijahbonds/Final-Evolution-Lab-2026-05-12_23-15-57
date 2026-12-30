/**
 * A MESH'S BONE NUMBERS, READ ONCE (lane/travel, 2026-12-29). glTF keeps which bones move a vertex, and how much, as bytes in one interleaved
 * buffer; Babylon turns them into floats anew at every getVerticesData. Fitting a body's clothes and accessories asked for the same ones a dozen
 * times a body: 1.1 s of a 2.4 s stop on the phone profile when three people walked into the Coast's street.
 *
 * Kept by the very data they came from, so a mesh given new weights is read anew, and gone with it. The answer is the same array for every asker:
 * read it, never write it.
 */
import type { AbstractMesh, Mesh } from '@babylonjs/core';

export type SkinKind = 'matricesIndices' | 'matricesWeights' | 'matricesIndicesExtra' | 'matricesWeightsExtra';
const kept = new WeakMap<object, Map<string, ArrayLike<number>>>();

export function skinFloats(mesh: AbstractMesh, kind: SkinKind): ArrayLike<number> | null {
  const vb = (mesh as unknown as Partial<Mesh>).getVertexBuffer?.(kind), data = vb?.getData?.();
  if (!vb || !data || typeof data !== 'object') return mesh.getVerticesData(kind);
  // plain floats already: nothing to turn
  if (data instanceof Float32Array && vb.byteOffset === 0 && vb.byteStride === vb.getSize() * 4) return mesh.getVerticesData(kind);
  const key = `${kind}|${vb.type}|${vb.byteOffset}|${vb.byteStride}|${vb.getSize()}|${mesh.getTotalVertices()}`;
  let by = kept.get(data as object);
  if (!by) kept.set(data as object, (by = new Map()));
  let got = by.get(key);
  if (!got) { const f = mesh.getVerticesData(kind); if (!f) return null; by.set(key, (got = f)); }
  return got;
}
