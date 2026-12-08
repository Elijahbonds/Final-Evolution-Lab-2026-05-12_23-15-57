// mouth-check — where the mouth part sits against the lips in base space, at rest and under jawDrop (read-only; lane/players-cc0)
import { readFileSync } from 'node:fs';
import * as frNs from '../../../lib/babylon/core/faceRig';
const { decodeFaceRig } = ((frNs as unknown as { default?: typeof frNs }).default ?? frNs);
const man = JSON.parse(readFileSync('public/models/players/face-cc0/face-rig.json', 'utf8'));
const raw = readFileSync('public/models/players/face-cc0/face-rig.bin');
const pack = decodeFaceRig(man, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const m = pack.parts.find((p) => p.name === 'mouth')!;
const jd = pack.names.indexOf('jawDrop'); const sh = pack.shapes[jd];
const d = new Map<number, number[]>(); for (let e = 0; e < sh.rows.length; e++) d.set(sh.rows[e], [sh.pos[e * 3], sh.pos[e * 3 + 1], sh.pos[e * 3 + 2]]);
const stat = (lo: number, hi: number, w: number) => { let zmax = -9, ymin = 9, ymax = -9, xs = 0; for (let v = lo; v < hi; v++) { const dd = d.get(m.rowOffset + v) ?? [0, 0, 0]; const y = m.pos[v * 3 + 1] + w * dd[1], z = m.pos[v * 3 + 2] + w * dd[2]; zmax = Math.max(zmax, z); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); } return { zmax: +zmax.toFixed(3), ymin: +ymin.toFixed(3), ymax: +ymax.toFixed(3) }; };
// the tongue is the tail of the part (tongue01: 448 tris); find where the teeth end by the UV (teeth u < 0.5)
let n = 0; for (let v = 0; v < m.verts; v++) if (m.uv[v * 2] < 0.5) n = v + 1;
console.log('verts', m.verts, 'teeth', n);
for (const w of [0, 0.85]) console.log(`w ${w}: teeth`, stat(0, n, w), 'tongue', stat(n, m.verts, w));
// lips: body vertices near the mouth corner line, their front z
let lz = -9; for (let g = 0; g < pack.bodyVerts; g++) { const x = pack.basePos[g * 3], y = pack.basePos[g * 3 + 1], z = pack.basePos[g * 3 + 2]; if (Math.abs(x) < 0.2 && y > 6.4 && y < 6.9) lz = Math.max(lz, z); }
console.log('lips front z', lz.toFixed(3));
