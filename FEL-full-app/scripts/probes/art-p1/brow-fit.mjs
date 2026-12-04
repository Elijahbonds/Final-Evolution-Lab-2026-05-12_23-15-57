// brow-fit — measure, once, what lib/babylon/core/heroBrowsData.ts carries (lane/art-p1, 2026-12-04). Read-only on public/.
//
// The kit body (every guest's and player's hero) has no brows and no lashes; the forge rivals carry MakeHuman's eyebrow003 card on the
// same MakeHuman base mesh (14,517 vertices, the same topology in every kit and rival file — checked below). So the brow is BOUND to the
// body's surface: each brow vertex is written as a point on its nearest body triangle (three vertex indices and two barycentric weights)
// plus a lift along the surface normal (in the Head bone's units), and its UV. At run time heroBrows.ts rebuilds it on any body of that
// topology, in that body's own mesh space, skinned to its Head — so it fits the kit male, the kit female and the face morphs alike.
// The brow's alpha is measured off eyebrow003 as a shape per column (centre line and half-thickness); heroBrows draws strands into it.
// The lashes come from the body itself: the eye opening is a hole in the base mesh, so the upper lid's margin is the upper half of the
// hole's boundary loop, in order, per eye.
//
//   node scripts/probes/art-p1/brow-fit.mjs > /tmp/brow-fit.json        # then paste into heroBrowsData.ts (the script prints TS with --ts)
//   node scripts/probes/art-p1/brow-fit.mjs --ts > lib/babylon/core/heroBrowsData.ts
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
// tiny column-major 4×4 and vector helpers (no dependency)
const vec3 = {
  create: () => [0, 0, 0],
  transformMat4: (o, a, m) => { const [x, y, z] = a; const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1; o[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w; o[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w; o[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w; return o; },
  sub: (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  normalize: (o, a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; o[0] = a[0] / l; o[1] = a[1] / l; o[2] = a[2] / l; return o; },
};
const mat4 = {
  fromValues: (...v) => v.slice(0, 16),
  create: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  invert: (o, m) => {   // general 4×4 inverse (gl-matrix's formula)
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    const det = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    const r = [a11 * b11 - a12 * b10 + a13 * b09, a02 * b10 - a01 * b11 - a03 * b09, a31 * b05 - a32 * b04 + a33 * b03, a22 * b04 - a21 * b05 - a23 * b03,
      a12 * b08 - a10 * b11 - a13 * b07, a00 * b11 - a02 * b08 + a03 * b07, a32 * b02 - a30 * b05 - a33 * b01, a20 * b05 - a22 * b02 + a23 * b01,
      a10 * b10 - a11 * b08 + a13 * b06, a01 * b08 - a00 * b10 - a03 * b06, a30 * b04 - a31 * b02 + a33 * b00, a21 * b02 - a20 * b04 - a23 * b00,
      a11 * b07 - a10 * b09 - a12 * b06, a00 * b09 - a01 * b07 + a02 * b06, a31 * b01 - a30 * b03 - a32 * b00, a20 * b03 - a21 * b01 + a22 * b00].map((x) => x * det);
    for (let i = 0; i < 16; i++) o[i] = r[i]; return o;
  },
  transpose: (o, m) => { const r = [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], m[3], m[7], m[11], m[15]]; for (let i = 0; i < 16; i++) o[i] = r[i]; return o; },
};
import sharp from 'sharp';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const SRC = 'public/models/rivals/ace.glb', KIT = ['public/models/candidates/fel-kit-male.glb', 'public/models/candidates/fel-kit-female.glb'];

/** A primitive's positions/normals in the Head joint's space (IBM_head × q): the same metric space for every mesh of a file. */
function headLocal(node, prim) {
  const skin = node.getSkin(); const joints = skin.listJoints(); const hi = joints.findIndex((j) => j.getName() === 'Head');
  const ibmAcc = skin.getInverseBindMatrices(); const ibm = mat4.fromValues(...ibmAcc.getElement(hi, []));
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL');
  const n = P.getCount(); const pos = new Float64Array(n * 3), nrm = new Float64Array(n * 3);
  const nm = mat4.create(); mat4.invert(nm, ibm); mat4.transpose(nm, nm);
  for (let i = 0; i < n; i++) {
    const p = vec3.transformMat4(vec3.create(), P.getElement(i, []), ibm); pos.set(p, i * 3);
    const q = N.getElement(i, []); const t = vec3.transformMat4(vec3.create(), [q[0], q[1], q[2]], nm); const z = vec3.transformMat4(vec3.create(), [0, 0, 0], nm);
    vec3.sub(t, t, z); vec3.normalize(t, t); nrm.set(t, i * 3);
  }
  return { pos, nrm, n, ibm, hi };
}
const nodeBy = (doc, pred) => doc.getRoot().listNodes().filter((n) => n.getMesh() && pred(n));

const src = await io.read(SRC);
const body = nodeBy(src, (n) => n.getName() === 'Body')[0];
const bodyPrim = body.getMesh().listPrimitives()[0];
const B = headLocal(body, bodyPrim);
const browNode = nodeBy(src, (n) => n.getName() === 'eyes' && /brow/.test(n.getMesh().listPrimitives()[0].getMaterial().getBaseColorTexture()?.getName() ?? ''))[0];
const browPrim = browNode.getMesh().listPrimitives()[0];
const W = headLocal(browNode, browPrim);
const tri = bodyPrim.getIndices().getArray();
// only the triangles near the brows (a 6 cm box round them) are searched
let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < W.n; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], W.pos[i * 3 + k]); hi[k] = Math.max(hi[k], W.pos[i * 3 + k]); }
const near = [];
for (let t = 0; t < tri.length; t += 3) {
  let inside = true;
  for (const v of [tri[t], tri[t + 1], tri[t + 2]]) for (let k = 0; k < 3; k++) if (B.pos[v * 3 + k] < lo[k] - 0.03 || B.pos[v * 3 + k] > hi[k] + 0.03) inside = false;
  if (inside) near.push(t);
}
function closestOnTri(p, a, b, c) {   // Ericson, real-time collision detection 5.1.5: returns barycentrics
  const ab = vec3.sub([], b, a), ac = vec3.sub([], c, a), ap = vec3.sub([], p, a);
  const d1 = vec3.dot(ab, ap), d2 = vec3.dot(ac, ap); if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = vec3.sub([], p, b); const d3 = vec3.dot(ab, bp), d4 = vec3.dot(ac, bp); if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const cp = vec3.sub([], p, c); const d5 = vec3.dot(ab, cp), d6 = vec3.dot(ac, cp); if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [0, 1 - w, w]; }
  const den = 1 / (va + vb + vc); const v = vb * den, w = vc * den; return [1 - v - w, v, w];
}
const at = (arr, i) => [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]];
const browVerts = [];
let maxLift = 0, minLift = Infinity;
const U = browPrim.getAttribute('TEXCOORD_0');
for (let i = 0; i < W.n; i++) {
  const p = at(W.pos, i); let best = null;
  for (const t of near) {
    const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]].map((v) => at(B.pos, v));
    const bc = closestOnTri(p, a, b, c);
    const q = [0, 1, 2].map((k) => bc[0] * a[k] + bc[1] * b[k] + bc[2] * c[k]);
    const d = vec3.dist(p, q);
    if (!best || d < best.d) best = { d, t, bc, q };
  }
  const [ia, ib, ic] = [tri[best.t], tri[best.t + 1], tri[best.t + 2]];
  const nn = [0, 1, 2].map((k) => best.bc[0] * B.nrm[ia * 3 + k] + best.bc[1] * B.nrm[ib * 3 + k] + best.bc[2] * B.nrm[ic * 3 + k]); vec3.normalize(nn, nn);
  const lift = vec3.dot(vec3.sub([], p, best.q), nn);
  maxLift = Math.max(maxLift, lift); minLift = Math.min(minLift, lift);
  const uv = U.getElement(i, []);
  browVerts.push([ia, ib, ic, +best.bc[1].toFixed(5), +best.bc[2].toFixed(5), +lift.toFixed(5), +uv[0].toFixed(4), +uv[1].toFixed(4)]);
}
const browTris = Array.from(browPrim.getIndices().getArray());

// the brow's alpha, measured per column: for each brow island, the alpha-weighted centre row and the half-thickness (alpha > 0.3)
const tex = browPrim.getMaterial().getBaseColorTexture();
const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const TW = info.width, TH = info.height, A = (x, y) => data[(y * TW + x) * 4 + 3] / 255;
// two islands: rows above and below the middle of the texture's brow content
const shape = [];
for (const [y0, y1] of [[0, Math.floor(TH / 2)], [Math.floor(TH / 2), TH]]) {
  const cols = [];
  for (let s = 0; s <= 32; s++) {
    const x = Math.min(TW - 1, Math.round((s / 32) * (TW - 1)));
    let sw = 0, sy = 0, top = -1, bot = -1;
    for (let y = y0; y < y1; y++) { const a = A(x, y); sw += a; sy += a * y; if (a > 0.3) { if (top < 0) top = y; bot = y; } }
    cols.push(sw > 0.5 && top >= 0 ? [+(x / TW).toFixed(3), +((sy / sw) / TH).toFixed(4), +(((bot - top + 1) / 2) / TH).toFixed(4), +Math.min(1, sw / ((bot - top + 1) || 1)).toFixed(2)] : [+(x / TW).toFixed(3), 0, 0, 0]);
  }
  shape.push(cols);
}

// the upper lid margins: boundary edges of the body near each eye, in loop order; the upper half
function lidLoops(pos, tri) {
  const edges = new Map(); const key = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  for (let t = 0; t < tri.length; t += 3) for (const [a, b] of [[tri[t], tri[t + 1]], [tri[t + 1], tri[t + 2]], [tri[t + 2], tri[t]]]) { const k = key(a, b); edges.set(k, (edges.get(k) ?? 0) + 1); }
  const adj = new Map();
  for (const [k, c] of edges) if (c === 1) { const [a, b] = k.split('_').map(Number); (adj.get(a) ?? adj.set(a, []).get(a)).push(b); (adj.get(b) ?? adj.set(b, []).get(b)).push(a); }
  const seen = new Set(), loops = [];
  for (const s of adj.keys()) {
    if (seen.has(s)) continue;
    const loop = [s]; seen.add(s); let prev = -1, cur = s;
    for (;;) { const nx = (adj.get(cur) ?? []).find((v) => v !== prev && !seen.has(v)); if (nx === undefined) break; loop.push(nx); seen.add(nx); prev = cur; cur = nx; }
    loops.push(loop);
  }
  return loops;
}
const loops = lidLoops(B.pos, tri).map((l) => { const c = [0, 0, 0]; for (const v of l) for (let k = 0; k < 3; k++) c[k] += B.pos[v * 3 + k] / l.length; let r = 0; for (const v of l) r = Math.max(r, vec3.dist(at(B.pos, v), c)); return { l, c, r }; });
// the eye holes: small loops (radius 1–3 cm), high on the head, either side of the middle
// the eye holes: small loops (radius 1–2 cm) high on the face (well above the mouth's loop); each eye's opening is found twice (the
// skin's margin and the lid's inner face share their positions), so one per side
const eyeCand = loops.filter((o) => o.r > 0.008 && o.r < 0.02 && o.l.length >= 8 && o.c[1] > 0.06).sort((a, b) => a.c[0] - b.c[0]);
const eyeLoops = [eyeCand[0], eyeCand[eyeCand.length - 1]].filter((o, i, a) => o && (i === 0 || o.c[0] - a[0].c[0] > 0.03));
const lids = eyeLoops.map((o) => {
  // the upper half: the loop's vertices above its centre, ordered from the inner corner to the outer one (by |x|)
  const up = o.l.filter((v) => B.pos[v * 3 + 1] > o.c[1] - o.r * 0.12);
  // keep the loop order: rotate the loop so it starts at the lowest-|x| vertex of the upper set and walk the direction that stays up
  // the inner corner: the upper vertex nearest the face's middle line (the midpoint of the two eye holes in x)
  const midX = (eyeCand[0].c[0] + eyeCand[eyeCand.length - 1].c[0]) / 2;
  const ring = o.l; const start = up.reduce((a, b) => (Math.abs(B.pos[b * 3] - midX) < Math.abs(B.pos[a * 3] - midX) ? b : a));
  const i0 = ring.indexOf(start);
  const walk = (dir) => { const out = []; for (let k = 0; k < ring.length; k++) { const v = ring[(i0 + dir * k + ring.length) % ring.length]; if (!up.includes(v)) break; out.push(v); } return out; };
  const a = walk(1), b = walk(-1); const path = a.length >= b.length ? a : b;
  return { loop: path, centre: o.c.map((x) => +x.toFixed(4)), radius: +o.r.toFixed(4) };
});

// the kit files share the topology (the binding is valid there)
const kitCheck = [];
for (const f of KIT) { const d = await io.read(f); const n = nodeBy(d, (x) => x.getName() === 'Body')[0]; kitCheck.push([f, n.getMesh().listPrimitives()[0].getAttribute('POSITION').getCount(), n.getMesh().listPrimitives()[0].getIndices().getCount()]); }
const out = { source: SRC, bodyVerts: B.n, bodyIndices: tri.length, kitCheck, liftRange: [minLift, maxLift], browVerts, browTris, shape, lids, eyeLoopsFound: eyeLoops.length };
if (process.argv.includes('--ts')) {
  console.log(`// GENERATED by scripts/probes/art-p1/brow-fit.mjs (lane/art-p1, 2026-12-04) from ${SRC} — do not edit by hand; re-run the probe.
// The brows bound to the MakeHuman base mesh (${B.n} vertices; the kit files: ${kitCheck.map((k) => k[1]).join(', ')}), the brow's measured
// alpha shape, and the upper lid margins. See heroBrows.ts for what each number means.
/** The base mesh these indices belong to: a body whose skin mesh has another vertex count gets no brows. */
export const BROW_BODY_VERTS = ${B.n};
/** Per brow vertex: body vertex indices a, b, c; barycentric weights of b and c (a's is 1 − both); lift along the normal (Head-bone units); u, v. */
export const BROW_VERTS: readonly (readonly number[])[] = ${JSON.stringify(browVerts)};
export const BROW_TRIS: readonly number[] = ${JSON.stringify(browTris)};
/** The brow's alpha per column, two islands (upper half of the map, lower half): [u, centre v, half-thickness in v, density]. */
export const BROW_SHAPE: readonly (readonly (readonly number[])[])[] = ${JSON.stringify(shape)};
/** The upper lid margins (body vertex indices from the inner corner outwards), one per eye; the hole's centre and radius (Head units). */
export const LID_MARGINS: readonly { loop: readonly number[]; centre: readonly number[]; radius: number }[] = ${JSON.stringify(lids)};`);
} else console.log(JSON.stringify({ ...out, browVerts: out.browVerts.length, browTris: out.browTris.length / 3, shape: out.shape.map((s) => s.filter((c) => c[3] > 0).length) , lids: out.lids.map((l) => ({ n: l.loop.length, c: l.centre, r: l.radius, loop: l.loop })) }, null, 1));
if (process.argv.includes('--loops')) {
  for (const o of loops.filter((o) => o.r < 0.05)) console.error('loop', o.l.length, o.c.map((x) => x.toFixed(4)).join(','), o.r.toFixed(4), o.l.slice(0, 6).join(' '), 'p0', at(B.pos, o.l[0]).map((x) => x.toFixed(4)).join(','));
  console.error('1203', at(B.pos, 1203), '1202', at(B.pos, 1202));
}
