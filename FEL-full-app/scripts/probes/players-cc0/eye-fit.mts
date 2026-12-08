// eye-fit — a body file's eye meshes in its skin's space: each eye's box against the base fit (read-only; lane/players-cc0)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { readFileSync } from 'node:fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const man = JSON.parse(readFileSync('public/models/players/face-cc0/face-rig.json', 'utf8'));
const inv = (m: number[]) => { const a = m; const r = new Array(16).fill(0);
  const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
  const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
  const det = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  const o = [a[5] * b11 - a[6] * b10 + a[7] * b09, a[2] * b10 - a[1] * b11 - a[3] * b09, a[13] * b05 - a[14] * b04 + a[15] * b03, a[10] * b04 - a[9] * b05 - a[11] * b03,
    a[6] * b08 - a[4] * b11 - a[7] * b07, a[0] * b11 - a[2] * b08 + a[3] * b07, a[14] * b02 - a[12] * b05 - a[15] * b01, a[8] * b05 - a[10] * b02 + a[11] * b01,
    a[4] * b10 - a[5] * b08 + a[7] * b06, a[1] * b08 - a[0] * b10 - a[3] * b06, a[12] * b04 - a[13] * b02 + a[15] * b00, a[9] * b02 - a[8] * b04 - a[11] * b00,
    a[5] * b07 - a[4] * b09 - a[6] * b06, a[0] * b09 - a[1] * b07 + a[2] * b06, a[13] * b01 - a[12] * b03 - a[14] * b00, a[8] * b03 - a[9] * b01 + a[10] * b00];
  for (let i = 0; i < 16; i++) r[i] = o[i] * det; return r; };
const mul = (m: number[], p: number[]) => [0, 1, 2].map((k) => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const nodes = doc.getRoot().listNodes();
  const ibmOf = (n: (typeof nodes)[number]) => { const sk = n.getSkin()!; const j = sk.listJoints().findIndex((x) => x.getName() === 'Head'); return sk.getInverseBindMatrices()!.getElement(j, []) as number[]; };
  const body = nodes.find((n) => n.getName() === 'Body')!; const toBody = inv(ibmOf(body));
  for (const n of nodes) { const mesh = n.getMesh(); if (!mesh || !/^eyes/.test(n.getName())) continue;
    for (const p of mesh.listPrimitives()) {
      const a = p.getAttribute('POSITION')!; const arr = a.getArray()! as ArrayLike<number>; const d = a.getNormalized() ? 32767 : 1;
      const I = ibmOf(n); const pts: number[][] = []; for (let i = 0; i < arr.length; i += 3) pts.push(mul(toBody, mul(I, [arr[i] / d, arr[i + 1] / d, arr[i + 2] / d])));
      const raw: number[][] = []; for (let i = 0; i < arr.length; i += 3) raw.push([arr[i] / d, arr[i + 1] / d]);
      const box = (side: number, src: number[][]) => { const s = src.filter((q) => (q[0] > 0 ? 0 : 1) === side); const lo = [0, 1].map((k) => Math.min(...s.map((q) => q[k]))), hi = [0, 1].map((k) => Math.max(...s.map((q) => q[k]))); return { n: s.length, w: +(hi[0] - lo[0]).toFixed(3), h: +(hi[1] - lo[1]).toFixed(3), cy: +((hi[1] + lo[1]) / 2).toFixed(3) }; };
      console.log(f.split('/').pop(), mesh.getName(), p.getMaterial()?.getBaseColorTexture()?.getName(), a.getCount(), 'raw', JSON.stringify([box(0, raw), box(1, raw)]), 'inBody', JSON.stringify([box(0, pts), box(1, pts)]));
    }
  }
}
