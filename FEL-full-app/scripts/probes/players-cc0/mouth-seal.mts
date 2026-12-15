// mouth-seal — which skin triangles the jaw-drop shape stretches most (a membrane across the open mouth?) (read-only; lane/players-cc0)
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import * as frNs from '../../../lib/babylon/core/faceRig';
const { decodeFaceRig } = ((frNs as unknown as { default?: typeof frNs }).default ?? frNs);
const man = JSON.parse(readFileSync('public/models/players/face-cc0/face-rig.json', 'utf8'));
const raw = readFileSync('public/models/players/face-cc0/face-rig.bin');
const pack = decodeFaceRig(man, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read('public/models/candidates/fel-kit-male.glb');
const idx = doc.getRoot().listNodes().find((n) => n.getName() === 'Body')!.getMesh()!.listPrimitives()[0].getIndices()!.getArray()!;
const jd = pack.names.indexOf('jawDrop'); const sh = pack.shapes[jd];
const byRow = new Map<number, number[]>(); for (let e = 0; e < sh.rows.length; e++) byRow.set(sh.rows[e], [sh.pos[e * 3], sh.pos[e * 3 + 1], sh.pos[e * 3 + 2]]);
const P = (g: number, w: number) => { const r = pack.bodyRow[g]; const d = r >= 0 ? byRow.get(r) ?? [0, 0, 0] : [0, 0, 0]; return [0, 1, 2].map((k) => pack.basePos[g * 3 + k] + w * d[k]); };
const len = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const out: { t: number; ratio: number; y: number; z: number }[] = [];
for (let t = 0; t < idx.length; t += 3) {
  const v = [idx[t], idx[t + 1], idx[t + 2]]; let r = 0;
  for (let j = 0; j < 3; j++) { const a = v[j], b = v[(j + 1) % 3]; const l0 = len(P(a, 0), P(b, 0)), l1 = len(P(a, 1), P(b, 1)); r = Math.max(r, l1 / Math.max(1e-6, l0)); }
  const c = P(v[0], 0); if (r > 2) out.push({ t: t / 3, ratio: +r.toFixed(1), y: +c[1].toFixed(2), z: +c[2].toFixed(2) });
}
out.sort((a, b) => b.ratio - a.ratio);
console.log(out.length, 'triangles stretched > 2x by jawDrop'); console.log(JSON.stringify(out.slice(0, 40)));
