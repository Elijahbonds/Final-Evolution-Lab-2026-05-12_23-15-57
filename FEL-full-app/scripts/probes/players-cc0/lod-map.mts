// lod-map — how much of each LOD skin finds its face-rig rows by UV (read-only; lane/players-cc0)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { readFileSync } from 'node:fs';
import * as frNs from '../../../lib/babylon/core/faceRig';
const { decodeFaceRig, lodVertexMap } = ((frNs as unknown as { default?: typeof frNs }).default ?? frNs);
const man = JSON.parse(readFileSync('public/models/players/face-cc0/face-rig.json', 'utf8'));
const raw = readFileSync('public/models/players/face-cc0/face-rig.bin');
const pack = decodeFaceRig(man, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  for (const n of doc.getRoot().listNodes()) {
    const p = n.getMesh()?.listPrimitives()[0]; if (!p || !/^skin/.test(p.getMaterial()?.getName() ?? '')) continue;
    const a = p.getAttribute('TEXCOORD_0')!; const arr = a.getArray()!; const d = a.getNormalized() ? (arr instanceof Uint16Array ? 65535 : arr instanceof Uint8Array ? 255 : 1) : 1;
    const uv = Float32Array.from(arr as ArrayLike<number>, (x) => x / d);
    const m = lodVertexMap(uv, pack.uv!); const hit = m.filter((x) => x >= 0).length; const rows = Array.from(m).filter((g) => g >= 0 && pack.bodyRow[g] >= 0).length;
    console.log(`${f} ${n.getName()}: ${uv.length / 2} verts, ${hit} matched (${((hit / (uv.length / 2)) * 100).toFixed(1)} %), ${rows} on face rows`);
  }
}
