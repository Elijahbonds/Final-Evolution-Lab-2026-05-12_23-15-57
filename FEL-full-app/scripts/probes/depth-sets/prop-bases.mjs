// DEPTH-SETS (lane V, phase 5, 2026-11-25): where a shipped prop meets the ground — read straight from its GLB, no engine.
// For each file: the whole model's box and its BASE (the vertices within `band` metres of its lowest point), in the file's own
// units and frame (node TRS applied; the glTF loader's x flip is NOT applied). The phase's footprint table (venuePropSets.ts
// PROP_FOOTPRINTS) was sized from this. Draco-compressed meshes give their accessor box only (no vertex decode here).
//   node scripts/probes/depth-sets/prop-bases.mjs [band=0.25] <file.glb> [...]
import fs from 'node:fs';
const args = process.argv.slice(2);
const band = /^[\d.]+$/.test(args[0] ?? '') ? Number(args.shift()) : 0.25;
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const trs = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
};
const ap = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
for (const f of args) {
  const d = fs.readFileSync(f);
  const jl = d.readUInt32LE(12), j = JSON.parse(d.subarray(20, 20 + jl).toString());
  const binAt = 20 + jl + 8;
  const pts = [], boxes = [];
  const walk = (ni, parent) => {
    const n = j.nodes[ni], m = mul(parent, trs(n));
    if (n.mesh !== undefined) for (const pr of j.meshes[n.mesh].primitives) {
      const acc = j.accessors[pr.attributes.POSITION];
      if (pr.extensions?.KHR_draco_mesh_compression || acc.bufferView === undefined) {
        for (const x of [acc.min[0], acc.max[0]]) for (const y of [acc.min[1], acc.max[1]]) for (const z of [acc.min[2], acc.max[2]]) boxes.push(ap(m, [x, y, z]));
        continue;
      }
      const bv = j.bufferViews[acc.bufferView], stride = bv.byteStride ?? 12, off = binAt + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
      for (let i = 0; i < acc.count; i++) { const o = off + i * stride; pts.push([n.name, ap(m, [d.readFloatLE(o), d.readFloatLE(o + 4), d.readFloatLE(o + 8)])]); }
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of j.scenes[j.scene ?? 0].nodes) walk(r, I);
  const all = [...pts.map((p) => p[1]), ...boxes];
  const box = (ps) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of ps) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } return { lo: lo.map((v) => +v.toFixed(3)), hi: hi.map((v) => +v.toFixed(3)) }; };
  const whole = box(all), y0 = whole.lo[1];
  const base = box(all.filter((p) => p[1] <= y0 + band));
  const byNode = {};
  for (const [nm, p] of pts) (byNode[nm] ??= []).push(p);
  const nodes = Object.fromEntries(Object.entries(byNode).map(([k, ps]) => { const b = box(ps); return [k, { ...b, base: box(ps.filter((p) => p[1] <= b.lo[1] + band)) }]; }));
  console.log(JSON.stringify({ file: f.split('/').slice(-2).join('/'), whole, base, draco: boxes.length > 0, nodes: Object.keys(nodes).length > 1 ? nodes : undefined }));
}
