// THE OUTFIT INTAKE CHECK (docs/OUTFITS.md §5): what a tailored outfit file must be before it is finished here. One file per outfit
// and body: `<outfitId>-<male|female>.glb`, uncompressed, as the art brief hands things over (docs/ART-BRIEF-CONSOLE-GRADE.md).
// Pure over a glTF-Transform document, so scripts/outfit-validate.ts (the command) and scripts/outfit-tests.ts (its control) share it.
import type { Document } from '@gltf-transform/core';
import { PART_BONES } from '../../lib/creator/look/doc';

/** A garment's slot, its LOD0 triangle ceiling (the brief's §1.5 table; a coat, gloves and a layer are this pass's additions) and
 *  the material-name prefix the game's colours land on. */
export const OUTFIT_GARMENTS: Record<string, { tris: number; material: string }> = {
  tops: { tris: 8000, material: 'jersey' }, shorts: { tris: 6000, material: 'shorts' }, shoes: { tris: 8000, material: 'shoes' }, socks: { tris: 1000, material: 'sock' },
  coat: { tris: 10000, material: 'jersey' }, layer: { tris: 4000, material: 'jersey' }, gloves: { tris: 2000, material: 'gloves' },
};
/** The whole outfit's LOD0 ceiling, and its map sizes. */
export const OUTFIT_FILE_TRIS = 26000;
export const OUTFIT_MAP_MAX = 2048;
/** Swinging pieces ride their own chains in the game; a file must not bring bones for them. */
const MESH_RE = /^Kit_(tops|shorts|shoes|socks|coat|layer|gloves)_([a-z][a-z0-9_]{2,31})$/;

export interface OutfitFileReport { errors: string[]; warnings: string[]; garments: Record<string, number>; tris: number; maps: string[] }
export function checkOutfitFile(doc: Document, outfitId: string): OutfitFileReport {
  const root = doc.getRoot();
  const r: OutfitFileReport = { errors: [], warnings: [], garments: {}, tris: 0, maps: [] };
  const skins = root.listSkins();
  if (skins.length !== 1) r.errors.push(`${skins.length} skins: one skin on the 22 bones is needed`);
  const joints = skins[0]?.listJoints().map((j) => j.getName()) ?? [];
  const extra = joints.filter((j) => !(PART_BONES as readonly string[]).includes(j));
  const missing = PART_BONES.filter((b) => !joints.includes(b));
  if (extra.length) r.errors.push(`bones that are not on the 22-bone body: ${extra.slice(0, 6).join(', ')} (no cloth bones: the game sways and swings cloth itself)`);
  if (missing.length) r.errors.push(`missing bones: ${missing.join(', ')}`);
  if (root.listAnimations().length) r.errors.push('the file carries animations: hand over the T-pose only');
  const used = new Set(doc.getRoot().listExtensionsUsed().map((e) => e.extensionName));
  for (const e of ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu']) if (used.has(e)) r.errors.push(`${e}: hand over uncompressed (we compress and build the phone files)`);
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = MESH_RE.exec(node.getName());
    if (!m) { r.errors.push(`mesh node "${node.getName()}" is not named Kit_<tops|shorts|shoes|socks|coat|layer|gloves>_${outfitId}`); continue; }
    if (m[2] !== outfitId) r.errors.push(`${node.getName()}: the id is not ${outfitId}`);
    if (!node.getSkin()) r.errors.push(`${node.getName()} is not skinned`);
    const spec = OUTFIT_GARMENTS[m[1]];
    let tris = 0;
    for (const p of mesh.listPrimitives()) {
      tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION')!.getCount()) / 3;
      for (const sem of ['NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']) if (!p.getAttribute(sem)) r.errors.push(`${node.getName()}: no ${sem}`);
      const mat = p.getMaterial();
      const name = mat?.getName() ?? '';
      if (!name.startsWith(`${spec.material}.`)) r.errors.push(`${node.getName()}: material "${name}" must be named ${spec.material}.${outfitId} (the Closet's colour does not land on any other name)`);
      if (mat && !mat.getBaseColorTexture()) r.errors.push(`${node.getName()}: no base colour map`);
      if (mat && !mat.getNormalTexture()) r.errors.push(`${node.getName()}: no normal map (the folds and the weave)`);
      if (mat && !mat.getMetallicRoughnessTexture()) r.errors.push(`${node.getName()}: no ORM map`);
      if (mat && !mat.getEmissiveTexture() && !/mask/i.test(mat.getExtras()?.felMask as string ?? '')) r.warnings.push(`${node.getName()}: no colour mask named in the material's extras.felMask (R main, G second, B trim, A metal); beside the file as <outfitId>-<body>.mask.png is accepted`);
    }
    r.garments[node.getName()] = tris; r.tris += tris;
    if (tris > spec.tris) r.errors.push(`${node.getName()}: ${tris} triangles > ${spec.tris}`);
  }
  if (!Object.keys(r.garments).length) r.errors.push('no Kit_<slot>_<id> garment in the file');
  if (r.tris > OUTFIT_FILE_TRIS) r.errors.push(`${r.tris} triangles in all > ${OUTFIT_FILE_TRIS}`);
  for (const t of root.listTextures()) {
    const size = t.getSize();
    r.maps.push(`${t.getName() || t.getURI() || 'map'} ${size ? size.join('x') : '?'} ${t.getMimeType()}`);
    if (size && Math.max(...size) > OUTFIT_MAP_MAX) r.errors.push(`map ${t.getName()}: ${size.join('x')} is over ${OUTFIT_MAP_MAX}`);
    if (size && (size[0] & (size[0] - 1) || size[1] & (size[1] - 1))) r.errors.push(`map ${t.getName()}: ${size.join('x')} is not a power of two`);
  }
  return r;
}
