// lane/builder-bar: the smooth tangents a finished body gets on a computer (heroOne.smoothTangents).
import { describe, expect, it } from 'vitest';
import { Mesh, NullEngine, PBRMaterial, RawTexture, Scene, VertexBuffer, VertexData } from '@babylonjs/core';
import { smoothTangents } from './heroOne';

describe('smoothTangents', () => {
  const make = (uvs: number[]) => {
    const scene = new Scene(new NullEngine()), m = new Mesh('Body', scene), d = new VertexData(), mat = new PBRMaterial('skin', scene);
    d.positions = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]; d.normals = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]; d.uvs = uvs; d.indices = [0, 1, 2, 0, 2, 3]; d.applyToMesh(m);
    m.material = mat; return { scene, m, mat };
  };
  it('points along the picture, its green up the picture, mirrored skin the other way round', () => {
    // the file counts v downwards: u grows with x, v shrinks with y
    const { m, mat, scene } = make([0, 1, 1, 1, 1, 0, 0, 0]);
    expect(smoothTangents(m)).toBe(false);               // no normal map, nothing to do
    mat.bumpTexture = RawTexture.CreateRGBATexture(new Uint8Array([128, 128, 255, 255]), 1, 1, scene);
    expect(smoothTangents(m)).toBe(true); expect(smoothTangents(m)).toBe(false);
    const t = Array.from(m.getVerticesData(VertexBuffer.TangentKind)!); for (let i = 0; i < 4; i++) expect(t.slice(i * 4, i * 4 + 4).map((x) => Math.round(x) + 0)).toEqual([1, 0, 0, 1]);
    const f = make([1, 1, 0, 1, 0, 0, 1, 0]); f.mat.bumpTexture = RawTexture.CreateRGBATexture(new Uint8Array([128, 128, 255, 255]), 1, 1, f.scene); smoothTangents(f.m);
    expect(Array.from(f.m.getVerticesData(VertexBuffer.TangentKind)!).slice(0, 4).map((x) => Math.round(x) + 0)).toEqual([-1, 0, 0, -1]);
  });
});
