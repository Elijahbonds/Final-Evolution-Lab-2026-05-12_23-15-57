// lodCheck — what a LOD file must keep from its source, measured (lane/art-pipeline, art plan phase 2). Read by the build script
// (scripts/art/lod-build.mts, which refuses to write a level that fails) and the ci guard (scripts/art-lod-tests.ts). The art
// plan's trial measured these by hand on two bodies (scripts/probes/art-plan/lod-trial.mjs); here they are the contract:
//   * every skin keeps its joints, by name and in order (the clips key the 22 bones by name; the vertex joint indices key the order);
//   * every morph target name the source carries is still there, on the same mesh (the Creator's sliders drive them by name);
//   * every material name is still there, except the parts the level drops (playerIdentity / kit / skinShading match by name);
//   * triangles at most the level's share of the source;
//   * every map is KTX2 (KHR_texture_basisu, required) and no side larger than the level's cap.
import type { Document, Texture } from '@gltf-transform/core';
import { read as readKtx } from 'ktx-parse';
import type { LodSpec } from '../../lib/babylon/core/lodSpec';

export interface DocMeasure {
  triangles: number;
  vertices: number;
  skins: string[][];
  morphs: Record<string, string[]>;
  materials: string[];
  textures: Array<{ name: string; mime: string; w: number; h: number; bytes: number; colorModel: number | null }>;
  /** GPU memory if every map were uploaded as RGBA8 with mips (the rows' textureMb basis: w × h × 4 × 1.33). */
  textureMbRaw: number;
  /** GPU memory as the phone holds a Basis map after transcoding (ASTC 4×4 or BC7 or ETC2 RGBA: 1 byte a pixel, with mips). An
   *  uncompressed map counts 4 bytes a pixel. */
  textureMbGpu: number;
  extensionsRequired: string[];
}

function sizeOf(t: Texture): [number, number] {
  const s = t.getSize();
  if (s) return [s[0], s[1]];
  const img = t.getImage();
  if (img && t.getMimeType() === 'image/ktx2') { const k = readKtx(img); return [k.pixelWidth, k.pixelHeight]; }
  return [0, 0];
}

/** The node and mesh names a level drops: a part is dropped when its node or mesh name contains a listed word. */
export function dropsPart(names: Array<string | null | undefined>, drop: readonly string[]): boolean {
  const lower = names.filter(Boolean).map((n) => String(n).toLowerCase());
  return drop.some((w) => lower.some((n) => n.includes(w.toLowerCase())));
}

export function measureDoc(doc: Document): DocMeasure {
  const r = doc.getRoot();
  let triangles = 0, vertices = 0;
  const morphs: Record<string, string[]> = {};
  for (const m of r.listMeshes()) {
    for (const p of m.listPrimitives()) {
      const i = p.getIndices(); const pos = p.getAttribute('POSITION');
      if (!pos) continue;
      triangles += (i ? i.getCount() : pos.getCount()) / 3; vertices += pos.getCount();
    }
    // glTF keeps the names in mesh.extras.targetNames; glTF Transform moves them onto the targets when it reads a file
    const first = m.listPrimitives().find((p) => p.listTargets().length > 0);
    if (first) morphs[m.getName()] = first.listTargets().map((t, k) => t.getName() || `#${k}`);
  }
  const textures = r.listTextures().map((t) => {
    const [w, h] = sizeOf(t); const img = t.getImage();
    let colorModel: number | null = null;
    if (img && t.getMimeType() === 'image/ktx2') { try { colorModel = readKtx(img).dataFormatDescriptor[0]?.colorModel ?? null; } catch { colorModel = -1; } }
    return { name: t.getName(), mime: t.getMimeType(), w, h, bytes: img ? img.byteLength : 0, colorModel };
  });
  const mb = (bpp: (t: (typeof textures)[number]) => number) => +(textures.reduce((a, t) => a + (t.w * t.h * bpp(t) * 1.33) / 1048576, 0)).toFixed(2);
  return {
    triangles: Math.round(triangles), vertices,
    skins: r.listSkins().map((s) => s.listJoints().map((j) => j.getName())),
    morphs, materials: r.listMaterials().map((m) => m.getName()), textures,
    textureMbRaw: mb(() => 4), textureMbGpu: mb((t) => (t.mime === 'image/ktx2' ? 1 : 4)),
    extensionsRequired: r.listExtensionsRequired().map((e) => e.extensionName),
  };
}

/** Problems with `lod` as level `spec` of `src` (empty = it holds the contract). `dropped` is what the source loses at this level:
 *  the material and mesh names of its dropped parts (from `droppedNames`). */
export function checkLod(src: DocMeasure, lod: DocMeasure, spec: LodSpec, dropped: { materials: string[]; meshes: string[] }): string[] {
  const out: string[] = [];
  const L = `lod${spec.level}`;
  // skins: the first skin of the source (every kit-body skin is a copy of one 22-bone rig) by name and order, and no skin new
  const ref = src.skins[0] ?? [];
  if (lod.skins.length === 0 && ref.length) out.push(`${L}: no skin left`);
  for (const [k, s] of lod.skins.entries()) if (s.join(',') !== ref.join(',')) out.push(`${L}: skin ${k} joints differ from the source's (${s.length} vs ${ref.length})`);
  // morphs: every source morph name, on every mesh that is not dropped
  for (const [mesh, names] of Object.entries(src.morphs)) {
    if (dropped.meshes.includes(mesh)) continue;
    const got = lod.morphs[mesh];
    if (!got) { out.push(`${L}: mesh ${mesh} lost its ${names.length} morph targets`); continue; }
    for (const n of names) if (!got.includes(n)) out.push(`${L}: mesh ${mesh} lost morph "${n}"`);
  }
  // materials: every source material name that is not dropped
  const keep = new Set(src.materials.filter((m) => !dropped.materials.includes(m)));
  for (const m of keep) if (!lod.materials.includes(m)) out.push(`${L}: material "${m}" missing`);
  // triangles
  const share = src.triangles ? lod.triangles / src.triangles : 0;
  if (share > spec.maxShare) out.push(`${L}: ${lod.triangles} triangles is ${(share * 100).toFixed(1)} % of the source's ${src.triangles} (ceiling ${(spec.maxShare * 100).toFixed(0)} %)`);
  // maps
  for (const t of lod.textures) {
    if (t.mime !== 'image/ktx2') out.push(`${L}: map "${t.name}" is ${t.mime}, not KTX2`);
    if (t.colorModel === -1) out.push(`${L}: map "${t.name}" is not a readable KTX2 file`);
    if (Math.max(t.w, t.h) > Math.max(spec.skinCap, spec.otherCap)) out.push(`${L}: map "${t.name}" is ${t.w}×${t.h}, over the level's ${Math.max(spec.skinCap, spec.otherCap)} cap`);
  }
  if (lod.textures.length && !lod.extensionsRequired.includes('KHR_texture_basisu')) out.push(`${L}: KTX2 maps but KHR_texture_basisu is not required`);
  return out;
}

/** The material and mesh names `doc` loses at `spec`'s level (its dropped parts' own; a material another kept part uses stays). */
export function droppedNames(doc: Document, spec: LodSpec): { materials: string[]; meshes: string[] } {
  const keptMats = new Set<string>(), dropMats = new Set<string>(), meshes = new Set<string>();
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m) continue;
    const gone = dropsPart([n.getName(), m.getName()], spec.drop);
    for (const p of m.listPrimitives()) { const mat = p.getMaterial()?.getName(); if (mat != null) (gone ? dropMats : keptMats).add(mat); }
    if (gone) meshes.add(m.getName());
  }
  return { materials: [...dropMats].filter((m) => !keptMats.has(m)), meshes: [...meshes] };
}
