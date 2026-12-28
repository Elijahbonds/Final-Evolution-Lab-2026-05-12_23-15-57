// quality pass 9 (docs/CHARACTERS-ART-BRIEF.md): measure the character bodies on disk, so the Blender work starts from numbers.
//
// Reads each GLB's JSON chunk and the image headers in its binary chunk. No engine, no dependency, nothing written.
//   node --import tsx scripts/probes/_characters-measure.mts            (the default list: the hero bodies and the cast)
//   node --import tsx scripts/probes/_characters-measure.mts a.glb b.glb
//   node --import tsx scripts/probes/_characters-measure.mts --json     (machine-readable)
//
// What it reports per file: file size, vertices, triangles, skinned meshes, joints, the 22 FEL bones that are missing, morph
// targets, images with their pixel sizes, and rest-pose landmarks from the joint hierarchy (metres, in the skin's own space):
// hips, neck, head joint, shoulder span, each arm and each leg, and the highest and lowest vertex bound.
// A rest pose is what the file binds at (a T-pose or an A-pose); none of this says how a body looks.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

type Vec3 = [number, number, number];
type Mat = number[];   // 16, column-major (glTF)

interface GltfNode { name?: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[]; mesh?: number; skin?: number }
interface Gltf {
  nodes?: GltfNode[]; scenes?: { nodes?: number[] }[]; scene?: number;
  meshes?: { name?: string; primitives: { attributes: Record<string, number>; indices?: number; targets?: unknown[]; extensions?: Record<string, unknown> }[]; extras?: { targetNames?: string[] } }[];
  accessors?: { count: number; min?: number[]; max?: number[]; componentType: number; type: string }[];
  skins?: { joints: number[]; name?: string }[];
  images?: { bufferView?: number; mimeType?: string; uri?: string; name?: string }[];
  bufferViews?: { byteOffset?: number; byteLength: number }[];
  animations?: { name?: string }[];
  extensionsUsed?: string[];
}

/** The 22 joints every FEL body is skinned to (lib/babylon/anim: Gate 0's required bones, bare names). */
export const FEL_BONES = [
  'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
] as const;

const bare = (n: string): string => n.replace(/^mixamorig:?/i, '').replace(/_c\d+$/, '').replace(/_p\d+$/, '');

function mul(a: Mat, b: Mat): Mat {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
const IDENT: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function trs(n: GltfNode): Mat {
  if (n.matrix && n.matrix.length === 16) return n.matrix.slice();
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [
    (1 - 2 * (yy + zz)) * sx, (2 * (xy + wz)) * sx, (2 * (xz - wy)) * sx, 0,
    (2 * (xy - wz)) * sy, (1 - 2 * (xx + zz)) * sy, (2 * (yz + wx)) * sy, 0,
    (2 * (xz + wy)) * sz, (2 * (yz - wx)) * sz, (1 - 2 * (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const pos = (m: Mat): Vec3 => [m[12], m[13], m[14]];
const dist = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Pixel size of a PNG, JPEG, WebP or KTX2 image from its first bytes; null when the format is not one of those. */
export function imageSize(b: Uint8Array): { w: number; h: number; kind: string } | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { w: dv.getUint32(16), h: dv.getUint32(20), kind: 'png' };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: dv.getUint16(i + 7), h: dv.getUint16(i + 5), kind: 'jpeg' };
      if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
      i += 2 + dv.getUint16(i + 2);
    }
    return null;
  }
  if (b.length > 28 && b[0] === 0xab && b[1] === 0x4b && b[2] === 0x54 && b[3] === 0x58 && b[5] === 0x32) return { w: dv.getUint32(20, true), h: dv.getUint32(24, true), kind: 'ktx2' };
  if (b.length > 30 && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) {
    const tag = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (tag === 'VP8X') return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)), kind: 'webp' };
    if (tag === 'VP8 ') return { w: dv.getUint16(26, true) & 0x3fff, h: dv.getUint16(28, true) & 0x3fff, kind: 'webp' };
    if (tag === 'VP8L') { const v = dv.getUint32(21, true); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1, kind: 'webp' }; }
  }
  return null;
}

export interface BodyMeasure {
  file: string; bytes: number;
  vertices: number; triangles: number; meshes: number; skinnedMeshes: number;
  joints: number; missingBones: string[]; extraJoints: number;
  morphTargets: number; morphNames: string[];
  images: { w: number; h: number; kind: string }[];
  animations: number; extensions: string[];
  /** rest-pose landmarks, metres in the skin's space; null when the bone is missing */
  hipsY: number | null; neckY: number | null; headY: number | null; shoulderSpan: number | null;
  armL: number | null; armR: number | null; upperArmL: number | null; foreArmL: number | null;
  legL: number | null; legR: number | null; thighL: number | null; shinL: number | null;
  footY: number | null;
  /** the vertex bounds of the skinned meshes, bind space (min y, max y); null with no bounds */
  boundsY: [number, number] | null;
  /** 'T' when the upper arm lies within 20 degrees of level at rest, 'A' when it hangs lower, null with no arm */
  restPose: 'T' | 'A' | null;
  armDropDeg: number | null;
}

export function measureGlb(path: string): BodyMeasure {
  const buf = readFileSync(path);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error(`${path}: not a GLB`);
  const jsonLen = dv.getUint32(12, true);
  const g = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as Gltf;
  const binStart = 20 + jsonLen + 8;
  const nodes = g.nodes ?? [];

  // world rest matrices
  const world: (Mat | null)[] = nodes.map(() => null);
  const parent = nodes.map(() => -1);
  nodes.forEach((n, i) => (n.children ?? []).forEach((c) => { parent[c] = i; }));
  const worldOf = (i: number): Mat => {
    const got = world[i];
    if (got) return got;
    const m = parent[i] >= 0 ? mul(worldOf(parent[i]), trs(nodes[i])) : mul(IDENT, trs(nodes[i]));
    world[i] = m;
    return m;
  };

  let vertices = 0, triangles = 0, skinnedMeshes = 0, morphTargets = 0;
  const morphNames = new Set<string>();
  let lo = Infinity, hi = -Infinity;
  const meshSkinned = new Set<number>();
  nodes.forEach((n) => { if (n.mesh != null && n.skin != null) meshSkinned.add(n.mesh); });
  (g.meshes ?? []).forEach((m, mi) => {
    if (meshSkinned.has(mi)) skinnedMeshes++;
    (m.extras?.targetNames ?? []).forEach((t) => morphNames.add(t));
    for (const p of m.primitives) {
      const a = g.accessors?.[p.attributes.POSITION];
      if (a) {
        vertices += a.count;
        if (meshSkinned.has(mi) && a.min && a.max) { lo = Math.min(lo, a.min[1]); hi = Math.max(hi, a.max[1]); }
      }
      const idx = p.indices != null ? g.accessors?.[p.indices] : null;
      triangles += Math.floor((idx ? idx.count : a?.count ?? 0) / 3);
      morphTargets = Math.max(morphTargets, p.targets?.length ?? 0);
    }
  });

  const jointIdx = new Map<string, number>();
  let joints = 0;
  for (const s of g.skins ?? []) {
    joints = Math.max(joints, s.joints.length);
    for (const j of s.joints) { const nm = bare(nodes[j]?.name ?? ''); if (nm && !jointIdx.has(nm)) jointIdx.set(nm, j); }
  }
  const at = (name: string): Vec3 | null => { const j = jointIdx.get(name); return j == null ? null : pos(worldOf(j)); };
  const chain = (...names: string[]): number | null => {
    let sum = 0;
    for (let i = 1; i < names.length; i++) { const a = at(names[i - 1]), b = at(names[i]); if (!a || !b) return null; sum += dist(a, b); }
    return sum;
  };
  const la = at('LeftArm'), ra = at('RightArm'), lf = at('LeftForeArm');
  let armDropDeg: number | null = null;
  if (la && lf) {
    const dx = lf[0] - la[0], dy = lf[1] - la[1], dz = lf[2] - la[2];
    armDropDeg = Math.atan2(-dy, Math.hypot(dx, dz)) * 180 / Math.PI;
  }

  const images: BodyMeasure['images'] = [];
  for (const im of g.images ?? []) {
    const bv = im.bufferView != null ? g.bufferViews?.[im.bufferView] : null;
    if (!bv) continue;
    const s = imageSize(buf.subarray(binStart + (bv.byteOffset ?? 0), binStart + (bv.byteOffset ?? 0) + Math.min(bv.byteLength, 1 << 16)));
    if (s) images.push(s);
  }

  const missingBones = FEL_BONES.filter((b) => !jointIdx.has(b));
  const r = (v: number | null): number | null => (v == null || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000);
  return {
    file: path, bytes: statSync(path).size,
    vertices, triangles, meshes: g.meshes?.length ?? 0, skinnedMeshes,
    joints, missingBones: [...missingBones], extraJoints: Math.max(0, jointIdx.size - (FEL_BONES.length - missingBones.length)),
    morphTargets, morphNames: [...morphNames],
    images, animations: g.animations?.length ?? 0, extensions: g.extensionsUsed ?? [],
    hipsY: r(at('Hips')?.[1] ?? null), neckY: r(at('Neck')?.[1] ?? null), headY: r(at('Head')?.[1] ?? null),
    shoulderSpan: r(la && ra ? dist(la, ra) : null),
    armL: r(chain('LeftArm', 'LeftForeArm', 'LeftHand')), armR: r(chain('RightArm', 'RightForeArm', 'RightHand')),
    upperArmL: r(chain('LeftArm', 'LeftForeArm')), foreArmL: r(chain('LeftForeArm', 'LeftHand')),
    legL: r(chain('LeftUpLeg', 'LeftLeg', 'LeftFoot')), legR: r(chain('RightUpLeg', 'RightLeg', 'RightFoot')),
    thighL: r(chain('LeftUpLeg', 'LeftLeg')), shinL: r(chain('LeftLeg', 'LeftFoot')),
    footY: r(at('LeftFoot')?.[1] ?? null),
    boundsY: Number.isFinite(lo) && Number.isFinite(hi) ? [r(lo) as number, r(hi) as number] : null,
    restPose: armDropDeg == null ? null : Math.abs(armDropDeg) <= 20 ? 'T' : 'A',
    armDropDeg: r(armDropDeg),
  };
}

/** The default list: the hero bodies, the kit bodies, the coach, the crowd and each rival's full-detail file. */
export function defaultFiles(root = 'public/models'): string[] {
  const out: string[] = [];
  const add = (dir: string, keep: (f: string) => boolean) => {
    let names: string[] = [];
    try { names = readdirSync(join(root, dir)); } catch { return; }
    for (const f of names.sort()) if (f.endsWith('.glb') && keep(f)) out.push(join(root, dir, f));
  };
  add('', (f) => /^(fel-hero|elijah)/.test(f));
  add('candidates', (f) => /^(fel-kit|fel-hero|elijah)/.test(f));
  add('coach', () => true);
  add('rivals', (f) => !/\.lod\d\.glb$/.test(f) && !/\.mobile/.test(f));
  add('crowd', () => true);
  return out;
}

function main(): void {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const files = args.filter((a) => !a.startsWith('--'));
  const list = files.length ? files : defaultFiles();
  const rows: BodyMeasure[] = [];
  for (const f of list) {
    try { rows.push(measureGlb(f)); } catch (e) { console.error(`skip ${f}: ${(e as Error).message}`); }
  }
  if (json) { console.log(JSON.stringify(rows, null, 1)); return; }
  const f3 = (v: number | null) => (v == null ? '-' : v.toFixed(3));
  console.log('file | KB | verts | tris | skinned/meshes | joints (+extra) | missing | morphs | images | rest | arm drop | hips | neck | head | shoulders | armL | armR | upper | fore | legL | legR | thigh | shin | foot | bounds y');
  for (const m of rows) {
    const imgs = m.images.length ? m.images.map((i) => `${i.w}x${i.h} ${i.kind}`).join(', ') : 'none read';
    console.log([
      relative('public/models', m.file), Math.round(m.bytes / 1024), m.vertices, m.triangles, `${m.skinnedMeshes}/${m.meshes}`,
      `${m.joints} (+${m.extraJoints})`, m.missingBones.length ? m.missingBones.join(' ') : 'none', m.morphTargets, imgs,
      m.restPose ?? '-', f3(m.armDropDeg), f3(m.hipsY), f3(m.neckY), f3(m.headY), f3(m.shoulderSpan), f3(m.armL), f3(m.armR),
      f3(m.upperArmL), f3(m.foreArmL), f3(m.legL), f3(m.legR), f3(m.thighL), f3(m.shinL), f3(m.footY),
      m.boundsY ? `${m.boundsY[0]} .. ${m.boundsY[1]}` : '-',
    ].join(' | '));
  }
}

if (process.argv[1] && /_characters-measure\.mts$/.test(process.argv[1])) main();
