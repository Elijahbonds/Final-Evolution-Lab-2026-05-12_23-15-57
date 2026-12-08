// face-cc0-build — the CC0 face rig every MakeHuman body in the game can wear (lane/players-cc0, owner 2026-12-07: "Did we improve our
// models? Trying to close the gap between us and 2k." → "Both": a players job now with free CC0 parts, while the owner's art agent makes
// the console-grade players of docs/ART-BRIEF-CONSOLE-GRADE.md §1.7, which replace these when they arrive).
//
// WHAT IT MAKES (public/models/players/face-cc0/, read by lib/babylon/core/faceRig.ts at run time):
//   face-rig.json + face-rig.bin  the rig: 51 face shapes (the brief's §1.2 performance set and the rest of the 52-name standard set,
//                                 from MakeHuman's CC0 "faceunits01" targets), sparse, per vertex row; the parts (§1.3): eyeballs
//                                 (MakeHuman's high-poly eyes), a cornea shell and a lid-occlusion / tear-line strip (made here), the
//                                 teeth and gums (MakeHuman teeth_base, simplified to the brief's budget), the tongue (tongue01) and the
//                                 lashes (eyelashes01); every part carries the same shapes (blink moves the lashes, jaw moves the lower
//                                 teeth and tongue, eye looks turn the eyeballs).
//   teeth.webp, lashes.webp       the parts' maps (teeth + tongue in one atlas; the lashes' alpha card).
//
// HOW (MakeHuman's own method, no Blender): every input is on MakeHuman's hm08 base mesh. A target is a list of (base vertex, delta in
// decimetres); a part (.mhclo) places each of its vertices on three base vertices (weights + a scaled offset), so a part's shape under a
// target is the part re-fitted on the base mesh plus the target, minus its rest fit. The game's bodies (the kit bodies and the forge
// rivals) are that base mesh's 13,380 body vertices split at the UV seams (14,517 in every file), so a body vertex finds its base vertex by
// its UV (nearest, measured ≤ 2e-4). The parts are placed on each body at run time (faceRig.ts): the eyes by the body's own fitted eyes,
// every other part by the displacement of its nearest body vertices.
//
//   npx tsx scripts/art/face-cc0-build.mts --src <dir> [--out public/models/players/face-cc0] [--kit public/models/candidates/fel-kit-male.glb]
//
// <dir> holds the CC0 sources, fetched once (none are committed; their sha256 go into the manifest):
//   mh/  git clone --depth 1 --filter=blob:none --no-checkout https://github.com/makehumancommunity/makehuman mh && (cd mh && git checkout
//        HEAD -- makehuman/data/3dobjs/base.obj makehuman/data/eyes LICENSE.ASSETS.md)
//   fu/  https://files2.makehumancommunity.org/functional/faceunits01.zip, unzipped (targets/faceunits/*.target, packs/faceunits01.json)
//   sys/ from https://files2.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip:
//        teeth/teeth_base/, tongue/tongue01/, eyelashes/eyelashes01/
// Licences (checked 2026-12-07): MakeHuman's assets are CC0 1.0 (LICENSE.ASSETS.md; static.makehumancommunity.org/about/license.html:
// "All core assets are shared under Creative Commons, CC0"); faceunits01 is CC0 by Mika Suominen (packs/faceunits01.json "license": "CC0").
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const arg = (k: string, d?: string): string => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : (d ?? ''); };
const SRC = arg('--src'); const OUT = arg('--out', 'public/models/players/face-cc0'); const KIT = arg('--kit', 'public/models/candidates/fel-kit-male.glb');
if (!SRC) { console.error('usage: face-cc0-build.mts --src <dir> [--out dir] [--kit glb]'); process.exit(2); }
const P = (...p: string[]) => path.join(SRC, ...p);
// every source's `licence` is the string lib/credits/credits.ts's `makehuman` entry claims (credits.test reads every licence in a
// public JSON); what the source itself says is in `terms`
const LICENCE = 'CC0 (MakeHuman community assets)';
const sources: { file: string; sha256: string; licence: string; terms: string; from: string }[] = [];
const read = (rel: string, terms: string, from: string): string => {
  const buf = readFileSync(P(rel));
  sources.push({ file: rel, sha256: createHash('sha256').update(buf).digest('hex'), licence: LICENCE, terms, from });
  return buf.toString('utf8');
};
const MH_GIT = 'https://github.com/makehumancommunity/makehuman (makehuman/data, CC0 1.0: LICENSE.ASSETS.md)';
const SYS = 'makehuman_system_assets_cc0.zip (static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html, CC0)';
const FU = 'faceunits01.zip (static.makehumancommunity.org/assets/assetpacks/faceunits01.html, CC0, Mika Suominen)';

// ── the face shapes: the brief's §1.2 performance set first, then the rest of the standard set (jawOpen comes in as `jawDrop`: the
//    name `jawOpen` is the Creator's own slider on the kit body, a much smaller shape, and stays exactly as it is) ──
export const PERFORMANCE = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight',
  'eyeLookUpLeft', 'eyeLookUpRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft',
  'eyeLookOutRight', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'jawForward',
  'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight',
  'mouthStretchLeft', 'mouthStretchRight', 'mouthPressLeft', 'mouthPressRight', 'cheekPuff', 'noseSneerLeft', 'noseSneerRight'];
const REST = ['jawDrop', 'jawLeft', 'jawRight', 'mouthLeft', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower',
  'mouthShrugUpper', 'mouthDimpleLeft', 'mouthDimpleRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'mouthLowerDownLeft',
  'mouthLowerDownRight', 'cheekSquintLeft', 'cheekSquintRight'];
const TARGETS = [...PERFORMANCE, ...REST];
const fileOf = (name: string) => (name === 'jawDrop' ? 'jawOpen' : name);

// ── readers ──
type V3 = [number, number, number];
interface Obj { v: V3[]; vt: [number, number][]; faces: { v: number[]; t: number[]; g: string }[] }
function readObj(txt: string): Obj {
  const o: Obj = { v: [], vt: [], faces: [] }; let g = '';
  for (const l of txt.split('\n')) {
    if (l.startsWith('v ')) { const p = l.trim().split(/\s+/); o.v.push([+p[1], +p[2], +p[3]]); }
    else if (l.startsWith('vt ')) { const p = l.trim().split(/\s+/); o.vt.push([+p[1], +p[2]]); }
    else if (l.startsWith('g ')) g = l.trim().slice(2);
    else if (l.startsWith('f ')) {
      const c = l.trim().split(/\s+/).slice(1).map((x) => x.split('/'));
      o.faces.push({ v: c.map((x) => +x[0] - 1), t: c.map((x) => (x[1] ? +x[1] - 1 : -1)), g });
    }
  }
  return o;
}
interface Clo { scale: [[number, number, number], [number, number, number], [number, number, number]]; refs: { r: number[]; w: number[]; d: number[] }[] }
function readClo(txt: string): Clo {
  const sc: Record<string, [number, number, number]> = {}; const refs: Clo['refs'] = []; let inVerts = false;
  for (const raw of txt.split('\n')) {
    const l = raw.trim(); if (!l || l.startsWith('#')) continue;
    const p = l.split(/\s+/);
    if (/^[xyz]_scale$/.test(p[0])) { sc[p[0][0]] = [+p[1], +p[2], +p[3]]; continue; }
    if (p[0] === 'verts') { inVerts = true; continue; }
    if (!inVerts) continue;
    if (!/^\d/.test(p[0])) { inVerts = false; continue; }   // the next section (delete_verts …)
    if (p.length === 1) refs.push({ r: [+p[0]], w: [1], d: [0, 0, 0] });
    else refs.push({ r: [+p[0], +p[1], +p[2]], w: [+p[3], +p[4], +p[5]], d: [+p[6], +p[7], +p[8]] });
  }
  return { scale: [sc.x, sc.y, sc.z], refs };
}
/** MakeHuman's proxy fit (proxy.py getCoords): Σ wᵢ·V[rᵢ] + offset ⊙ scale, scale per axis = |V[a]−V[b]|ₐₓᵢₛ / den. */
function fit(clo: Clo, V: ArrayLike<number>): Float64Array {
  const s = clo.scale.map(([a, b, den], k) => Math.abs(V[a * 3 + k] - V[b * 3 + k]) / den);
  const out = new Float64Array(clo.refs.length * 3);
  clo.refs.forEach(({ r, w, d }, i) => {
    for (let k = 0; k < 3; k++) { let x = 0; for (let j = 0; j < r.length; j++) x += w[j] * V[r[j] * 3 + k]; out[i * 3 + k] = x + d[k] * s[k]; }
  });
  return out;
}
function readTarget(txt: string): Map<number, V3> {
  const m = new Map<number, V3>();
  for (const l of txt.split('\n')) { const p = l.trim().split(/\s+/); if (p.length === 4 && /^\d/.test(p[0])) m.set(+p[0], [+p[1], +p[2], +p[3]]); }
  return m;
}

// ── the base mesh ──
const base = readObj(read('mh/makehuman/data/3dobjs/base.obj', 'CC0 1.0', MH_GIT));
const NB = base.v.length; const BODY_VERTS = 13380;
const V0 = new Float64Array(NB * 3); base.v.forEach((p, i) => V0.set(p, i * 3));
const targets = TARGETS.map((name) => ({ name, d: readTarget(read(`fu/targets/faceunits/${fileOf(name)}.target`, 'CC0 (Mika Suominen, faceunits01)', FU)) }));
const fuPack = JSON.parse(read('fu/packs/faceunits01.json', 'CC0', FU)) as Record<string, { license: string; author: string }>;
for (const t of TARGETS) { const e = fuPack[fileOf(t)]; if (!e || e.license !== 'CC0') throw new Error(`faceunit ${t}: licence ${e?.license}`); }
read('mh/LICENSE.ASSETS.md', 'CC0 1.0', MH_GIT);
const applied = (t: Map<number, V3>, w = 1): Float64Array => { const V = Float64Array.from(V0); for (const [i, d] of t) for (let k = 0; k < 3; k++) V[i * 3 + k] += w * d[k]; return V; };

// ── the game's body: its vertices → base vertices, by UV ──
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const dq = (a: { getArray(): unknown; getNormalized(): boolean } | null): Float64Array => {
  const arr = a!.getArray() as ArrayLike<number> & { constructor: unknown };
  if (!a!.getNormalized()) return Float64Array.from(arr);
  const d = arr instanceof Int16Array ? 32767 : arr instanceof Uint16Array ? 65535 : arr instanceof Int8Array ? 127 : arr instanceof Uint8Array ? 255 : 1;
  return Float64Array.from(arr, (x) => Math.max(x / d, -1));
};
async function bodyUv(file: string): Promise<{ uv: Float64Array; n: number }> {
  const doc = await io.read(file);
  const node = doc.getRoot().listNodes().find((x) => x.getName() === 'Body');
  if (!node) throw new Error(`${file}: no Body`);
  const prim = node.getMesh()!.listPrimitives()[0];
  const uv = dq(prim.getAttribute('TEXCOORD_0') as never);
  return { uv, n: uv.length / 2 };
}
const kit = await bodyUv(KIT);
const NG = kit.n;
const pairToBase = new Map<number, number>();   // base vt → base v (body faces only)
for (const f of base.faces) if (f.v[0] < BODY_VERTS) f.t.forEach((t, j) => pairToBase.set(t, f.v[j]));
const G = 200; const grid = new Map<string, [number, number, number][]>();
for (const [t, vi] of pairToBase) { const k = `${Math.floor(base.vt[t][0] * G)},${Math.floor(base.vt[t][1] * G)}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push([base.vt[t][0], base.vt[t][1], vi]); }
function mapUv(uv: Float64Array): { map: Int32Array; worst: number } {
  const n = uv.length / 2; const map = new Int32Array(n).fill(-1); let worst = 0;
  for (let i = 0; i < n; i++) {
    const u = uv[i * 2], w = 1 - uv[i * 2 + 1]; let best = Infinity;
    const cu = Math.floor(u * G), cw = Math.floor(w * G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [x, y, vi] of grid.get(`${cu + a},${cw + b}`) ?? []) { const d = Math.hypot(x - u, y - w); if (d < best) { best = d; map[i] = vi; } }
    worst = Math.max(worst, best);
  }
  return { map, worst };
}
const { map: g2b, worst } = mapUv(kit.uv);
if (worst > 1e-3 || [...g2b].some((x) => x < 0)) throw new Error(`UV map: worst ${worst}`);
// every body file the game spawns must be the same vertex order (the rig is indexed by it)
const bodies = [KIT, KIT.replace('male', 'female'), ...readdirSync('public/models/rivals').filter((f) => /^[a-z0-9_-]+\.glb$/.test(f)).map((f) => `public/models/rivals/${f}`)];
let checked = 0;
for (const f of bodies) {
  if (!existsSync(f)) continue;
  const b = await bodyUv(f); if (b.n !== NG) throw new Error(`${f}: ${b.n} body vertices, not ${NG}`);
  const m = mapUv(b.uv).map; for (let i = 0; i < NG; i++) if (m[i] !== g2b[i]) throw new Error(`${f}: vertex ${i} is base ${m[i]}, not ${g2b[i]}`);
  checked++;
}
console.log(`UV map: ${NG} body vertices → base (worst ${worst.toExponential(2)}); same order in ${checked} body files`);

// ── base-mesh normals (body faces), rest and per target, for the body rows' normal deltas ──
const bodyFaces = base.faces.filter((f) => f.v[0] < BODY_VERTS && f.v.every((x) => x < BODY_VERTS));
function normals(V: ArrayLike<number>): Float64Array {
  const N = new Float64Array(BODY_VERTS * 3);
  for (const f of bodyFaces) for (let j = 1; j + 1 < f.v.length; j++) {
    const a = f.v[0], b = f.v[j], c = f.v[j + 1];
    const e1 = [V[b * 3] - V[a * 3], V[b * 3 + 1] - V[a * 3 + 1], V[b * 3 + 2] - V[a * 3 + 2]], e2 = [V[c * 3] - V[a * 3], V[c * 3 + 1] - V[a * 3 + 1], V[c * 3 + 2] - V[a * 3 + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v * 3 + k] += n[k];
  }
  for (let i = 0; i < BODY_VERTS; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[i * 3 + k] /= l; }
  return N;
}
const N0 = normals(V0);

// ── the parts, fitted on the rest base mesh ──
interface Part { name: string; material: string; place: 'eye' | 'idw'; pos: Float64Array; uv: Float32Array; idx: Uint32Array; clo?: Clo; src?: Int32Array; deltas?: Float64Array[]; eye?: Int8Array }
/** Split an obj by (v, vt) pairs into a vertex list (src = obj vertex), triangulated. */
function splitObj(o: Obj, fitted: Float64Array, keep?: (f: Obj['faces'][number]) => boolean) {
  const key = new Map<string, number>(); const src: number[] = []; const uv: number[] = []; const idx: number[] = [];
  for (const f of o.faces) {
    if (keep && !keep(f)) continue;
    const ids = f.v.map((v, j) => { const k = `${v}/${f.t[j]}`; let id = key.get(k); if (id === undefined) { id = src.length; key.set(k, id); src.push(v); const t = o.vt[f.t[j]] ?? [0, 0]; uv.push(t[0], 1 - t[1]); } return id; });
    for (let j = 1; j + 1 < ids.length; j++) idx.push(ids[0], ids[j], ids[j + 1]);
  }
  const pos = new Float64Array(src.length * 3); src.forEach((v, i) => { for (let k = 0; k < 3; k++) pos[i * 3 + k] = fitted[v * 3 + k]; });
  return { pos, uv: Float32Array.from(uv), idx: Uint32Array.from(idx), src: Int32Array.from(src) };
}
/** Simplify a part to about `tris` triangles (meshoptimizer; borders and UV seams kept), dropping vertices no triangle uses. */
async function simplifyPart(p: { pos: Float64Array; uv: Float32Array; idx: Uint32Array; src: Int32Array }, tris: number, err = 0.02) {
  await MeshoptSimplifier.ready;
  if (p.idx.length / 3 <= tris) return p;
  const [out] = MeshoptSimplifier.simplify(p.idx, Float32Array.from(p.pos), 3, tris * 3, err, ['LockBorder']);
  const used = new Map<number, number>(); const remap = (i: number) => { let j = used.get(i); if (j === undefined) { j = used.size; used.set(i, j); } return j; };
  const idx = Uint32Array.from(out, remap);
  const n = used.size; const pos = new Float64Array(n * 3), uv = new Float32Array(n * 2), src = new Int32Array(n);
  for (const [o, j] of used) { for (let k = 0; k < 3; k++) pos[j * 3 + k] = p.pos[o * 3 + k]; uv[j * 2] = p.uv[o * 2]; uv[j * 2 + 1] = p.uv[o * 2 + 1]; src[j] = p.src[o]; }
  return { pos, uv, idx, src };
}
const parts: Part[] = [];
const cloPart = async (dir: string, name: string, from: string, lic: string) => {
  const clo = readClo(read(`${dir}/${name}.mhclo`, lic, from)); const obj = readObj(read(`${dir}/${name}.obj`, lic, from));
  return { clo, obj, fitted: fit(clo, V0) };
};
// eyeballs: MakeHuman's high-poly eyes (2,040 triangles) simplified to the brief's ≤ 1,000 for the pair
const hp = await cloPart('mh/makehuman/data/eyes/high-poly', 'high-poly', MH_GIT, 'CC0 1.0');
{
  const s = await simplifyPart(splitObj(hp.obj, hp.fitted), 1000, 0.01);
  const eye = Int8Array.from({ length: s.src.length }, (_, i) => (s.pos[i * 3] > 0 ? 0 : 1));   // 0 = the character's left (+x)
  parts.push({ name: 'eyeballs', material: 'eyes', place: 'eye', ...s, clo: hp.clo, eye });
}
// the low-poly eyes every game body carries (its file's `eyes` mesh): their fit here is the frame the eyes are placed by
const lp = await cloPart('mh/makehuman/data/eyes/low-poly', 'low-poly', MH_GIT, 'CC0 1.0');
const eyeBox = (pos: ArrayLike<number>, n: number, side: 0 | 1) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) { if ((pos[i * 3] > 0 ? 0 : 1) !== side) continue; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i * 3 + k]); hi[k] = Math.max(hi[k], pos[i * 3 + k]); } }
  return { c: lo.map((x, k) => (x + hi[k]) / 2), r: Math.max(...hi.map((x, k) => (x - lo[k]) / 2)) };
};
const lpBox = [eyeBox(lp.fitted, lp.clo.refs.length, 0), eyeBox(lp.fitted, lp.clo.refs.length, 1)];
const hpBox = [eyeBox(hp.fitted, hp.clo.refs.length, 0), eyeBox(hp.fitted, hp.clo.refs.length, 1)];
// the cornea: a clear shell over each eye's front, a little proud of the ball (radius 1.035), the front 52° — and a slight bulge at the iris
{
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], eye: number[] = [];
  const RINGS = 6, SEG = 16, CAP = (52 * Math.PI) / 180;
  for (const side of [0, 1] as const) {
    const { c, r } = hpBox[side]; const base0 = pos.length / 3;
    pos.push(c[0], c[1], c[2] + r * 1.07); uv.push(0.5, 0.5); eye.push(side);
    for (let ring = 1; ring <= RINGS; ring++) {
      const th = (CAP * ring) / RINGS; const bulge = 1.035 + 0.035 * Math.max(0, 1 - th / (CAP * 0.55));
      for (let s = 0; s < SEG; s++) {
        const ph = (2 * Math.PI * s) / SEG;
        pos.push(c[0] + r * bulge * Math.sin(th) * Math.cos(ph), c[1] + r * bulge * Math.sin(th) * Math.sin(ph), c[2] + r * bulge * Math.cos(th));
        uv.push(0.5 + 0.5 * (ring / RINGS) * Math.cos(ph), 0.5 + 0.5 * (ring / RINGS) * Math.sin(ph)); eye.push(side);
      }
    }
    for (let s = 0; s < SEG; s++) idx.push(base0, base0 + 1 + s, base0 + 1 + ((s + 1) % SEG));
    for (let ring = 1; ring < RINGS; ring++) for (let s = 0; s < SEG; s++) {
      const a = base0 + 1 + (ring - 1) * SEG + s, b = base0 + 1 + (ring - 1) * SEG + ((s + 1) % SEG), c2 = a + SEG, d = b + SEG;
      idx.push(a, c2, b, b, c2, d);
    }
  }
  parts.push({ name: 'cornea', material: 'eyes.cornea', place: 'eye', pos: Float64Array.from(pos), uv: Float32Array.from(uv), idx: Uint32Array.from(idx), eye: Int8Array.from(eye) });
}
// teeth and gums (teeth_base, 7,120 triangles → ≤ 2,200) and the tongue (448): one atlas, teeth on the left half, the tongue on the right
const th = await cloPart('sys/teeth/teeth_base', 'teeth_base', SYS, 'CC0');
const tg = await cloPart('sys/tongue/tongue01', 'tongue01', SYS, 'CC0');
{
  const t = await simplifyPart(splitObj(th.obj, th.fitted), 2200, 0.05);
  const g = splitObj(tg.obj, tg.fitted);
  const n = t.src.length, m = g.src.length;
  const pos = new Float64Array((n + m) * 3); pos.set(t.pos); pos.set(g.pos, n * 3);
  // the teeth sit 1.2 mm further back than MakeHuman's fit: on the game's closed-mouth faces its front teeth showed between the lips
  for (let i = 0; i < n; i++) pos[i * 3 + 2] -= 0.012;
  const uv = new Float32Array((n + m) * 2); for (let i = 0; i < n; i++) { uv[i * 2] = t.uv[i * 2] * 0.5; uv[i * 2 + 1] = t.uv[i * 2 + 1]; }
  for (let i = 0; i < m; i++) { uv[(n + i) * 2] = 0.5 + g.uv[i * 2] * 0.5; uv[(n + i) * 2 + 1] = g.uv[i * 2 + 1]; }
  const idx = new Uint32Array(t.idx.length + g.idx.length); idx.set(t.idx); idx.set(Array.from(g.idx, (x) => x + n), t.idx.length);
  const part: Part = { name: 'mouth', material: 'teeth', place: 'idw', pos, uv, idx };
  // per-target deltas: each half re-fitted on the base mesh plus the target
  part.deltas = targets.map(({ d }) => {
    const V = applied(d); const ft = fit(th.clo, V), fg = fit(tg.clo, V); const out = new Float64Array((n + m) * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = ft[t.src[i] * 3 + k] - th.fitted[t.src[i] * 3 + k];
    for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) out[(n + i) * 3 + k] = fg[g.src[i] * 3 + k] - tg.fitted[g.src[i] * 3 + k];
    return out;
  });
  // each tooth and each piece of gum moves as one (its pieces' mean): fitted vertex by vertex, a tooth whose helper references straddle
  // the jaw tore across the open mouth (seen in the first shout strip)
  {
    const up = Int32Array.from({ length: n }, (_, i) => i);
    const find = (x: number): number => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
    for (let k = 0; k < t.idx.length; k += 3) for (const j of [1, 2]) { const a = find(t.idx[k]), b = find(t.idx[k + j]); if (a !== b) up[a] = b; }
    const groups = new Map<number, number[]>(); for (let i = 0; i < n; i++) (groups.get(find(i)) ?? groups.set(find(i), []).get(find(i))!).push(i);
    for (const D of part.deltas) for (const g of groups.values()) {
      const m3 = [0, 0, 0]; for (const i of g) for (let k = 0; k < 3; k++) m3[k] += D[i * 3 + k] / g.length;
      for (const i of g) for (let k = 0; k < 3; k++) D[i * 3 + k] = m3[k];
    }
    const jd = TARGETS.indexOf('jawDrop');
    console.log(`teeth: ${groups.size} rigid pieces; y / jawDrop dy (mm): ` + [...groups.values()].map((g) => { let y = 0; for (const i of g) y += pos[i * 3 + 1] / g.length; return `${(y * 100).toFixed(0)}/${(part.deltas![jd][g[0] * 3 + 1] * 100).toFixed(1)}`; }).join(' '));
  }
  parts.push(part);
}
// the lashes (eyelashes01: upper and lower, cards with alpha)
const la = await cloPart('sys/eyelashes/eyelashes01', 'eyelashes01', SYS, 'CC0');
{ const s = splitObj(la.obj, la.fitted); parts.push({ name: 'lashes', material: 'hair.brows', place: 'idw', ...s, clo: la.clo }); }
// the eyeballs' and lashes' deltas: re-fitted per target (the targets move MakeHuman's eye and lash helpers)
for (const p of parts) if (p.clo && p.src && !p.deltas) {
  const rest = fit(p.clo, V0);
  p.deltas = targets.map(({ d }) => { const f = fit(p.clo!, applied(d)); const out = new Float64Array(p.src!.length * 3); p.src!.forEach((v, i) => { for (let k = 0; k < 3; k++) out[i * 3 + k] = f[v * 3 + k] - rest[v * 3 + k]; }); return out; });
}
// the cornea turns with its eyeball: each cornea vertex takes the delta of the eyeball vertex nearest it (same eye)
{
  const eb = parts.find((p) => p.name === 'eyeballs')!, co = parts.find((p) => p.name === 'cornea')!;
  const near = Array.from({ length: co.pos.length / 3 }, (_, i) => {
    let best = Infinity, bi = 0; for (let j = 0; j < eb.pos.length / 3; j++) { if (eb.eye![j] !== co.eye![i]) continue; const d = Math.hypot(eb.pos[j * 3] - co.pos[i * 3], eb.pos[j * 3 + 1] - co.pos[i * 3 + 1], eb.pos[j * 3 + 2] - co.pos[i * 3 + 2]); if (d < best) { best = d; bi = j; } }
    return bi;
  });
  co.deltas = eb.deltas!.map((D) => { const out = new Float64Array(co.pos.length); near.forEach((j, i) => { for (let k = 0; k < 3; k++) out[i * 3 + k] = D[j * 3 + k]; }); return out; });
}
// the lid occlusion and tear line: a strip round each eye opening (the base mesh's hole), from the lid margin onto the eyeball
{
  // the eye opening is a seam in the game's body (the lid's skin and the socket's are separate UV islands): its open edges, in the
  // body file's own vertex order, walked into one loop per eye; each loop vertex stands for its base vertex
  const kdoc = await io.read(KIT);
  const kprim = kdoc.getRoot().listNodes().find((x) => x.getName() === 'Body')!.getMesh()!.listPrimitives()[0];
  const kidx = kprim.getIndices()!.getArray()!;
  const edge = new Map<string, number>();
  for (let t = 0; t < kidx.length; t += 3) for (let j = 0; j < 3; j++) { const a = kidx[t + j], b = kidx[t + ((j + 1) % 3)]; const k = a < b ? `${a},${b}` : `${b},${a}`; edge.set(k, (edge.get(k) ?? 0) + 1); }
  const adj = new Map<number, number[]>();
  for (const [k, c] of edge) if (c === 1) { const [a, b] = k.split(',').map(Number); for (const [x, y] of [[a, b], [b, a]]) (adj.get(x) ?? adj.set(x, []).get(x)!).push(y); }
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], eye: number[] = [], margin: number[] = [];
  for (const side of [0, 1] as const) {
    const { c, r } = hpBox[side];
    const bp = (g: number) => [V0[g2b[g] * 3], V0[g2b[g] * 3 + 1], V0[g2b[g] * 3 + 2]];
    // the loops of open edges round this eye (each seam is two loops, one per island: the one nearest the ball is the margin)
    const cand = [...adj.keys()].filter((g) => { const q = bp(g); return Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < r * 1.5; });
    if (cand.length < 8) throw new Error(`eye ${side}: opening has ${cand.length} vertices`);
    const set = new Set(cand); const loops: number[][] = []; const seen = new Set<number>();
    for (const s0 of cand) {
      if (seen.has(s0)) continue;
      const loop = [s0]; seen.add(s0);
      for (;;) { const nx = (adj.get(loop[loop.length - 1]) ?? []).find((x) => set.has(x) && !seen.has(x)); if (nx === undefined) break; loop.push(nx); seen.add(nx); }
      if (loop.length >= 8) loops.push(loop);
    }
    const ballDist = (l: number[]) => l.reduce((a, g) => { const q = bp(g); return a + Math.abs(Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) - r); }, 0) / l.length;
    loops.sort((a, b) => ballDist(a) - ballDist(b));
    if (!loops.length) throw new Error(`eye ${side}: no loop`);
    const gl = loops[0]; const loop = gl.map((g) => g2b[g]);
    console.log(`eye ${side}: ${loops.length} open loops, margin ${gl.length} vertices (mean ${(ballDist(gl) * 10).toFixed(2)} mm off the ball)`);
    const ctr = [0, 0, 0]; for (const v of loop) for (let k = 0; k < 3; k++) ctr[k] += V0[v * 3 + k] / loop.length;
    const b0 = pos.length / 3; const n = loop.length;
    loop.forEach((v, j) => {
      const m = [V0[v * 3], V0[v * 3 + 1], V0[v * 3 + 2]];
      const onBall = (t: number) => { const d = [m[0] + (ctr[0] - m[0]) * t - c[0], m[1] + (ctr[1] - m[1]) * t - c[1], m[2] + (ctr[2] - m[2]) * t - c[2]]; const l = Math.hypot(...d) || 1; return d.map((x, k) => c[k] + (x / l) * r * 1.012); };
      const upper = m[1] > ctr[1];
      // three rows: tucked under the margin, on the ball at the margin, and on the ball a little inward (the fade)
      const rows = [onBall(-0.12), onBall(0.02), onBall(upper ? 0.34 : 0.16)];
      rows.forEach((p, ri) => { pos.push(...p); uv.push(j / n, ri / 2); eye.push(side); margin.push(v); });
    });
    for (let j = 0; j < n; j++) { const a = b0 + j * 3, b = b0 + ((j + 1) % n) * 3; for (let ri = 0; ri < 2; ri++) idx.push(a + ri, b + ri, a + ri + 1, b + ri, b + ri + 1, a + ri + 1); }
  }
  const part: Part = { name: 'occlusion', material: 'eyes.occlusion', place: 'idw', pos: Float64Array.from(pos), uv: Float32Array.from(uv), idx: Uint32Array.from(idx), eye: Int8Array.from(eye) };
  // it moves with its lid margin vertex (the inner row a little less, as the lid slides over the ball)
  part.deltas = targets.map(({ d }) => { const out = new Float64Array(pos.length); margin.forEach((v, i) => { const t = d.get(v); if (!t) return; const s = i % 3 === 2 ? 0.7 : 1; for (let k = 0; k < 3; k++) out[i * 3 + k] = t[k] * s; }); return out; });
  parts.push(part);
}

// ── the body rows: every body vertex some target moves ──
const bodyRow = new Int32Array(NG).fill(-1); let rows = 0;
const moved = new Set<number>(); for (const { d } of targets) for (const [i, v] of d) if (i < BODY_VERTS && Math.hypot(...v) > 1e-5) moved.add(i);
for (let g = 0; g < NG; g++) if (moved.has(g2b[g])) bodyRow[g] = rows++;
const bodyRows = rows;
const bodyNrm = targets.map(({ d }) => { const n = normals(applied(d)); for (let i = 0; i < n.length; i++) n[i] -= N0[i]; return n; });
// IDW placement for the non-eye parts: each vertex on its 4 nearest body vertices (base space), by inverse distance²
const headBody = [...new Set(g2b)].filter((b) => V0[b * 3 + 1] > 6.2);   // the head and neck region of the base mesh (y in dm)
const glbOfBase = new Map<number, number>(); g2b.forEach((b, g) => { if (!glbOfBase.has(b)) glbOfBase.set(b, g); });
const K = 4;
const partRec = parts.map((p) => {
  const n = p.pos.length / 3; const rowOffset = rows; rows += n;
  let idw: { i: Int32Array; w: Float32Array } | null = null;
  if (p.place === 'idw') {
    const I = new Int32Array(n * K), W = new Float32Array(n * K);
    for (let v = 0; v < n; v++) {
      const best: [number, number][] = [];
      for (const b of headBody) { const d = Math.hypot(V0[b * 3] - p.pos[v * 3], V0[b * 3 + 1] - p.pos[v * 3 + 1], V0[b * 3 + 2] - p.pos[v * 3 + 2]); if (best.length < K || d < best[K - 1][0]) { best.push([d, b]); best.sort((a, c) => a[0] - c[0]); if (best.length > K) best.pop(); } }
      let sw = 0; const ws = best.map(([d]) => 1 / Math.max(1e-4, d * d)); for (const w of ws) sw += w;
      best.forEach(([, b], k) => { I[v * K + k] = glbOfBase.get(b)!; W[v * K + k] = ws[k] / sw; });
    }
    idw = { i: I, w: W };
  }
  return { p, rowOffset, idw };
});

// ── the binary: sections, each 4-byte aligned; the json says where ──
const chunks: Buffer[] = []; let off = 0; const where: Record<string, [number, number, string]> = {};
const put = (name: string, a: ArrayBufferView, type: string) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); const pad = (4 - (b.length % 4)) % 4; where[name] = [off, a.byteLength, type]; chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; };
// base positions of every body vertex (dm): the run-time scale fit and the IDW placement
const basePos = new Float32Array(NG * 3); for (let g = 0; g < NG; g++) for (let k = 0; k < 3; k++) basePos[g * 3 + k] = V0[g2b[g] * 3 + k];
put('basePos', basePos, 'f32'); put('bodyRow', bodyRow, 'i32');
// the body vertices' UVs (glTF's), so a LOD file (its own vertex order, a subset of these vertices) finds its rows by UV at run time
put('uv', Float32Array.from(kit.uv), 'f32');
// sparse deltas per target: rows (u16/i32), positions and normals quantized to int16 with a per-target scale
const tInfo: { name: string; n: number; nb: number; pq: number; nq: number }[] = [];
targets.forEach(({ name, d }, t) => {
  const rowIdx: number[] = [], pd: number[] = [], nd: number[] = [];
  for (let g = 0; g < NG; g++) { const r = bodyRow[g]; if (r < 0) continue; const v = d.get(g2b[g]); const nn = bodyNrm[t].subarray(g2b[g] * 3, g2b[g] * 3 + 3); if (!v && Math.hypot(nn[0], nn[1], nn[2]) < 1e-4) continue; rowIdx.push(r); pd.push(...(v ?? [0, 0, 0])); nd.push(nn[0], nn[1], nn[2]); }
  const nb = rowIdx.length;   // the body's entries carry a normal delta; the parts' do not (their normals are rebuilt from the shape)
  for (const { p, rowOffset } of partRec) { const D = p.deltas![t]; for (let v = 0; v < D.length / 3; v++) { if (Math.hypot(D[v * 3], D[v * 3 + 1], D[v * 3 + 2]) < 1e-5) continue; rowIdx.push(rowOffset + v); pd.push(D[v * 3], D[v * 3 + 1], D[v * 3 + 2]); } }
  const pq = Math.max(1e-6, ...pd.map(Math.abs)) / 32767, nq = Math.max(1e-6, ...nd.map(Math.abs)) / 32767;
  if (rows > 65535) throw new Error('rows overflow u16');
  put(`t${t}.rows`, Uint16Array.from(rowIdx), 'u16'); put(`t${t}.pos`, Int16Array.from(pd, (x) => Math.round(x / pq)), 'i16'); put(`t${t}.nrm`, Int16Array.from(nd, (x) => Math.round(x / nq)), 'i16');
  tInfo.push({ name, n: rowIdx.length, nb, pq, nq });
});
const partJson = partRec.map(({ p, rowOffset, idw }) => {
  put(`${p.name}.pos`, Float32Array.from(p.pos), 'f32'); put(`${p.name}.uv`, p.uv, 'f32');
  put(`${p.name}.idx`, p.idx.length < 65536 * 3 && p.pos.length / 3 < 65536 ? Uint16Array.from(p.idx) : p.idx, p.pos.length / 3 < 65536 ? 'u16' : 'u32');
  if (p.eye) put(`${p.name}.eye`, p.eye, 'i8');
  if (idw) { put(`${p.name}.idwI`, idw.i, 'i32'); put(`${p.name}.idwW`, idw.w, 'f32'); }
  return { name: p.name, material: p.material, place: p.place, verts: p.pos.length / 3, tris: p.idx.length / 3, rowOffset };
});
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, 'face-rig.bin'), Buffer.concat(chunks));
// the maps: the teeth + tongue atlas (1024×512) and the lashes' card (256²), WebP like the kit files' maps
const teethPng = P('sys/teeth/teeth_base/teeth.png'), tonguePng = P('sys/tongue/tongue01/tongue01_diffuse.png'), lashPng = P('sys/eyelashes/eyelashes01/eyelashes01.png');
for (const f of [teethPng, tonguePng, lashPng]) sources.push({ file: path.relative(SRC, f), sha256: createHash('sha256').update(readFileSync(f)).digest('hex'), licence: LICENCE, terms: 'CC0', from: SYS });
const half = async (f: string) => sharp(f).resize(512, 512, { fit: 'fill' }).removeAlpha().png().toBuffer();
await sharp({ create: { width: 1024, height: 512, channels: 3, background: { r: 0, g: 0, b: 0 } } })
  .composite([{ input: await half(teethPng), left: 0, top: 0 }, { input: await half(tonguePng), left: 512, top: 0 }]).webp({ quality: 86 }).toFile(path.join(OUT, 'teeth.webp'));
await sharp(lashPng).resize(256, 256, { fit: 'fill' }).ensureAlpha().webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(OUT, 'lashes.webp'));
// how far each eye-look shape turns the eye (the front pole of the eye it names), for the driver's gaze → weight
const eyeLookDeg: Record<string, number> = {};
{
  const eb = parts.find((q) => q.name === 'eyeballs')!;
  TARGETS.forEach((name, t) => {
    if (!/^eyeLook/.test(name)) return;
    const side = /Left$/.test(name) ? 0 : 1; const c = hpBox[side].c;
    let pole = -1; for (let v = 0; v < eb.pos.length / 3; v++) if (eb.eye![v] === side && (pole < 0 || eb.pos[v * 3 + 2] > eb.pos[pole * 3 + 2])) pole = v;
    const a = [0, 1, 2].map((k) => eb.pos[pole * 3 + k] - c[k]), b = a.map((x, k) => x + eb.deltas![t][pole * 3 + k]);
    const cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
    eyeLookDeg[name] = +((Math.acos(Math.min(1, cos)) * 180) / Math.PI).toFixed(2);
  });
  console.log('eye looks (deg):', JSON.stringify(eyeLookDeg));
}
const manifest = {
  generatedBy: 'scripts/art/face-cc0-build.mts (lane/players-cc0, 2026-12-07)', bodyVerts: NG, baseUnit: 'dm (MakeHuman hm08)',
  targets: tInfo, parts: partJson, rows, bodyRows, idwK: K,
  eyeLookDeg,
  eyes: { lowPolyBase: lpBox.map((b) => ({ c: b.c.map((x) => +x.toFixed(5)), r: +b.r.toFixed(5) })) },
  sections: where, sources,
};
writeFileSync(path.join(OUT, 'face-rig.json'), JSON.stringify(manifest, null, 1));
console.log(`wrote ${OUT}: ${TARGETS.length} shapes, ${rows} rows (${bodyRows} body), parts ${partJson.map((p) => `${p.name} ${p.tris}`).join(', ')}; bin ${(off / 1024).toFixed(0)} KB; entries ${tInfo.reduce((a, t) => a + t.n, 0)}`);
