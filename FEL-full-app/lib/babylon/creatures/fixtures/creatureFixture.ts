/**
 * A SMALL CREATURE FILE, MADE IN CODE (lane/models-k, models pass phase 9): the fixture the creature gate and loader are proven on, beside
 * the shipped dragon. A real glTF 2.0 binary (.glb) on the art brief's own pattern: a skinned body (a four-sided column, one ring of
 * vertices a bone) on its own prefixed bone chain, morph targets named in `mesh.extras.targetNames`, one material, and clips either in
 * the file or as separate animation-only files on the same skeleton (the same node names). Bad variants (a wrong prefix, a missing clip,
 * 71 bones) are the same call with other options, so no binary is committed and every case is readable here.
 *
 * Pure (no Babylon, no file system): it returns the bytes.
 */

export interface FixtureOpts {
  /** The bones' prefix (`<prefix>_Root`, `<prefix>_Bone1`, …). */
  prefix: string;
  /** How many bones in the chain (≥ 2). */
  bones: number;
  /** The clips in the file (each turns `<prefix>_Bone1` a little). */
  clips?: readonly string[];
  /** The morph target names. */
  morphs?: readonly string[];
  /** Only the skeleton's nodes and the clips (a clip file on the same skeleton): no mesh, no skin. */
  animationOnly?: boolean;
  /** Override one bone's name (a bad prefix). */
  rename?: { index: number; name: string };
  /** Height of the body (m). */
  height?: number;
}

const BONE = (o: FixtureOpts, i: number): string => (o.rename && o.rename.index === i ? o.rename.name : `${o.prefix}_${i === 0 ? 'Root' : `Bone${i}`}`);

/** The fixture's .glb bytes. */
export function creatureFixtureGlb(o: FixtureOpts): Uint8Array {
  const N = Math.max(2, Math.round(o.bones));
  const H = o.height ?? 0.8, h = H / (N - 1), w = 0.12;
  const bin: number[] = [];   // bytes
  const views: { buffer: 0; byteOffset: number; byteLength: number; target?: number }[] = [];
  const accessors: Record<string, unknown>[] = [];
  const pushF32 = (arr: number[]): number => { const off = bin.length; const b = new Uint8Array(new Float32Array(arr).buffer); for (const x of b) bin.push(x); while (bin.length % 4) bin.push(0); views.push({ buffer: 0, byteOffset: off, byteLength: b.length }); return views.length - 1; };
  const pushU16 = (arr: number[]): number => { const off = bin.length; const b = new Uint8Array(new Uint16Array(arr).buffer); for (const x of b) bin.push(x); while (bin.length % 4) bin.push(0); views.push({ buffer: 0, byteOffset: off, byteLength: b.length }); return views.length - 1; };
  const acc = (view: number, type: string, componentType: number, count: number, extra: Record<string, unknown> = {}): number => { accessors.push({ bufferView: view, componentType, count, type, ...extra }); return accessors.length - 1; };
  const minmax = (a: number[], n: number) => { const mn = Array(n).fill(Infinity), mx = Array(n).fill(-Infinity); for (let i = 0; i < a.length; i++) { mn[i % n] = Math.min(mn[i % n], a[i]); mx[i % n] = Math.max(mx[i % n], a[i]); } return { min: mn, max: mx }; };

  // the skeleton: a chain up +y, the root at the origin
  const nodes: Record<string, unknown>[] = [];
  const jointBase = o.animationOnly ? 0 : 1;
  if (!o.animationOnly) nodes.push({ name: `${o.prefix}_mesh`, mesh: 0, skin: 0 });
  for (let i = 0; i < N; i++) nodes.push({ name: BONE(o, i), translation: [0, i === 0 ? 0 : h, 0], ...(i < N - 1 ? { children: [jointBase + i + 1] } : {}) });

  const meshes: Record<string, unknown>[] = [], skins: Record<string, unknown>[] = [], materials: Record<string, unknown>[] = [];
  if (!o.animationOnly) {
    // a four-sided column: a ring of 4 vertices at each bone, each ring weighted wholly to its bone
    const pos: number[] = [], nrm: number[] = [], jnt: number[] = [], wgt: number[] = [], idx: number[] = [];
    const ring: [number, number][] = [[w, w], [-w, w], [-w, -w], [w, -w]];
    for (let i = 0; i < N; i++) for (const [x, z] of ring) { pos.push(x, i * h, z); const l = Math.hypot(x, z); nrm.push(x / l, 0, z / l); jnt.push(i, 0, 0, 0); wgt.push(1, 0, 0, 0); }
    for (let i = 0; i < N - 1; i++) for (let s = 0; s < 4; s++) {
      const a = i * 4 + s, b = i * 4 + ((s + 1) % 4), c = a + 4, d = b + 4;
      idx.push(a, c, b, b, c, d);
    }
    const P = acc(pushF32(pos), 'VEC3', 5126, pos.length / 3, minmax(pos, 3));
    const Nn = acc(pushF32(nrm), 'VEC3', 5126, nrm.length / 3);
    const J = acc(pushU16(jnt), 'VEC4', 5123, jnt.length / 4);
    const W = acc(pushF32(wgt), 'VEC4', 5126, wgt.length / 4);
    const I = acc(pushU16(idx), 'SCALAR', 5123, idx.length);
    const targets = (o.morphs ?? []).map((_, t) => {
      const d: number[] = [];
      for (let v = 0; v < pos.length / 3; v++) d.push(0.01 * (t + 1) * Math.sign(pos[v * 3]), 0, 0);
      return { POSITION: acc(pushF32(d), 'VEC3', 5126, d.length / 3, minmax(d, 3)) };
    });
    meshes.push({
      name: `${o.prefix}_body`, extras: o.morphs?.length ? { targetNames: [...o.morphs] } : undefined,
      primitives: [{ attributes: { POSITION: P, NORMAL: Nn, JOINTS_0: J, WEIGHTS_0: W }, indices: I, material: 0, ...(targets.length ? { targets } : {}) }],
      ...(targets.length ? { weights: targets.map(() => 0) } : {}),
    });
    // inverse bind matrices: bone i sits at (0, i h, 0) in the bind pose
    const ibm: number[] = [];
    for (let i = 0; i < N; i++) ibm.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -i * h, 0, 1);
    skins.push({ joints: Array.from({ length: N }, (_, i) => jointBase + i), skeleton: jointBase, inverseBindMatrices: acc(pushF32(ibm), 'MAT4', 5126, N) });
    materials.push({ name: `${o.prefix}_body`, pbrMetallicRoughness: { baseColorFactor: [0.92, 0.35, 0.05, 1], metallicFactor: 0, roughnessFactor: 0.8 } });
  }

  // the clips: each turns the first bone about z (a sway), 0 → 1 s, a different amount each
  const animations: Record<string, unknown>[] = [];
  if (o.clips?.length) {
    const tIn = acc(pushF32([0, 0.5, 1]), 'SCALAR', 5126, 3, { min: [0], max: [1] });
    o.clips.forEach((name, c) => {
      const a = 0.1 + 0.05 * c, q = [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
      const out = acc(pushF32([0, 0, 0, 1, ...q, 0, 0, 0, 1]), 'VEC4', 5126, 3);
      animations.push({ name, samplers: [{ input: tIn, output: out, interpolation: 'LINEAR' }], channels: [{ sampler: 0, target: { node: jointBase + 1, path: 'rotation' } }] });
    });
  }

  const json: Record<string, unknown> = {
    asset: { version: '2.0', generator: 'FEL creature fixture (lane/models-k)' },
    scene: 0, scenes: [{ nodes: o.animationOnly ? [0] : [0, 1] }], nodes,
    ...(meshes.length ? { meshes, skins, materials } : {}),
    ...(animations.length ? { animations } : {}),
    buffers: [{ byteLength: bin.length }], bufferViews: views, accessors,
  };
  const enc = new TextEncoder().encode(JSON.stringify(json));
  const jLen = Math.ceil(enc.length / 4) * 4, bLen = Math.ceil(bin.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + jLen + 8 + bLen);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jLen, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(enc, 20); for (let i = enc.length; i < jLen; i++) out[20 + i] = 0x20;
  const b0 = 20 + jLen;
  dv.setUint32(b0, bLen, true); dv.setUint32(b0 + 4, 0x004e4942, true);
  out.set(bin, b0 + 8);
  return out;
}

/** The fixture as a data URL (the loader's `url`; Babylon reads a .glb from one). */
export function fixtureDataUrl(o: FixtureOpts): string {
  const b = creatureFixtureGlb(o);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:model/gltf-binary;base64,${typeof btoa === 'function' ? btoa(s) : Buffer.from(b).toString('base64')}`;
}
