// lane/travel: a mesh's bone numbers are turned from bytes once, are the same numbers, and are read anew when the mesh is given new ones.
import { Buffer, Mesh, NullEngine, Scene, VertexBuffer } from '@babylonjs/core';
import { expect, it, vi } from 'vitest';
import { skinFloats } from './skinFloats';

it('once per data, the same numbers, anew for new data', () => {
  const scene = new Scene(new NullEngine()), m = new Mesh('m', scene);
  m.setVerticesData('position', new Float32Array(6));
  const bytes = (v: number[]) => { const b = new Buffer(scene.getEngine(), new Uint8Array(v), false, 4, false, false, true); m.setVerticesBuffer(new VertexBuffer(scene.getEngine(), b, 'matricesIndices', false, false, 4, false, 0, 4, VertexBuffer.UNSIGNED_BYTE, false, true)); };
  bytes([1, 2, 3, 4, 5, 6, 7, 8]);
  const read = vi.spyOn(m, 'getVerticesData');
  const a = skinFloats(m, 'matricesIndices')!, b = skinFloats(m, 'matricesIndices')!;
  expect(Array.from(a)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(b).toBe(a);
  expect(read).toHaveBeenCalledTimes(1);
  bytes([9, 9, 9, 9, 0, 0, 0, 0]);
  expect(Array.from(skinFloats(m, 'matricesIndices')!)).toEqual([9, 9, 9, 9, 0, 0, 0, 0]);
  m.setVerticesData('matricesWeights', new Float32Array([1, 0, 0, 0, 1, 0, 0, 0]), true);
  expect(skinFloats(m, 'matricesWeights')![0]).toBe(1);
  expect(skinFloats(m, 'matricesWeightsExtra')).toBeNull();
});
