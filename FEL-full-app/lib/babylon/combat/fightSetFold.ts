// lane/fight-b (perf.fightPhoneFold, phone only): the venue's structures drawn by surface, not by colour. venueStructureBuild merges its
// structures into one static mesh per palette colour (`vs_stone`, `vs_wood`, `vs_plank` ...), each with its own material whose recipe differs
// from its neighbour's only in the albedo. This joins those whose recipe is the SAME (class, metal, roughness, glow, detail map and its
// levels) into one mesh with the colour in the vertices and one white material (albedo x vertex colour = the piece's own albedo).
// A colour whose recipe no other shares is left alone. One thing is not exact: the light rig's ambient floor (6% of a material's colour, its
// glow) cannot be per vertex, so a join glows with its pieces' mean: at most 6% of the difference between two colours of one surface.
//
// The pieces stay enabled and in the shadow map (a static caster that vanishes re-bakes every other, ShadowCache): only the camera stops
// drawing them (layerMask 0, bodyMerge's way), and the join never casts.
import { Color3, Mesh, PBRMaterial, VertexBuffer, VertexData, type AbstractMesh, type Scene } from '@babylonjs/core';
import { uncastShadow } from './combatFx';

/** LightRig's ambient floor. */
const FLOOR = 0.06;
/** Pure: what makes two pieces draw the same but for their colour. Null: not a piece this can join. */
export function recipeOf(m: AbstractMesh): string | null {
  const t = m.material; if (!(t instanceof PBRMaterial) || t.albedoTexture || t.bumpTexture || t.emissiveTexture || t.alpha < 1) return null;
  // the light rig lifts every material by a floor of its own colour (LightRig.liftBlackMaterials: emissive = FLOOR x albedo); a lamp glows past it
  const e = t.emissiveColor, a = t.albedoColor, floor = e.r + e.g + e.b > 0;
  if (floor && [e.r - a.r * FLOOR, e.g - a.g * FLOOR, e.b - a.b * FLOOR].some((d) => Math.abs(d) > 1e-3)) return null;
  const d = t.detailMap;
  return [floor, t.metallic, t.roughness, t.environmentIntensity, t.directIntensity, t.specularIntensity, t.backFaceCulling, t.twoSidedLighting, m.receiveShadows, m.renderOutline,
    d.isEnabled && d.texture ? `${d.texture.uniqueId}:${d.diffuseBlendLevel}:${d.bumpLevel}:${d.roughnessBlendLevel}` : 0].join('|');
}

/** Join the scene's `vs_*` pieces by recipe. Returns the joins (empty when nothing pairs); `drop` gives the pieces back. */
export function foldVenueSet(scene: Scene): { joins: Mesh[]; hidden: number; drop(): void } {
  const by = new Map<string, Mesh[]>();
  for (const m of scene.meshes) {
    if (!(m instanceof Mesh) || !m.name.startsWith('vs_') || m.name.startsWith('vs_board') || m.layerMask === 0 || !m.isEnabled() || m.hasThinInstances) continue;
    const k = recipeOf(m); if (k) by.set(k, [...(by.get(k) ?? []), m]);
  }
  const joins: Mesh[] = [], masks: [Mesh, number][] = [];
  for (const ms of by.values()) {
    if (ms.length < 2) continue;
    const uv2 = ms.every((m) => m.isVerticesDataPresent(VertexBuffer.UV2Kind));
    const P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], I: number[] = [];
    for (const m of ms) {
      const W = m.computeWorldMatrix(true), p = m.getVerticesData(VertexBuffer.PositionKind)!, n = m.getVerticesData(VertexBuffer.NormalKind)!, u = uv2 ? m.getVerticesData(VertexBuffer.UV2Kind)! : null;
      const vd = new VertexData(); vd.positions = Array.from(p); vd.normals = Array.from(n); vd.indices = Array.from(m.getIndices()!); vd.transform(W);
      const at = P.length / 3, a = (m.material as PBRMaterial).albedoColor;
      for (const x of vd.positions) P.push(x); for (const x of vd.normals) N.push(x); if (u) for (const x of u) U.push(x);
      for (let v = 0; v < p.length / 3; v++) C.push(a.r, a.g, a.b, 1);
      for (const i of vd.indices) I.push(at + i);
    }
    const src = ms[0], one = new Mesh(`vsjoin_${joins.length}`, scene), data = new VertexData();
    data.positions = P; data.normals = N; data.colors = C; data.indices = I; if (uv2) data.uvs2 = U; data.applyToMesh(one);
    const mat = (src.material as PBRMaterial).clone(`vsjoin_${joins.length}_m`); mat.albedoColor = Color3.White();
    // the floor cannot be per vertex: the join glows with its pieces' mean one
    if (mat.emissiveColor.r + mat.emissiveColor.g + mat.emissiveColor.b > 0) { let r = 0, g = 0, b = 0; for (let i = 0; i < C.length; i += 4) { r += C[i]; g += C[i + 1]; b += C[i + 2]; } const k = FLOOR / (C.length / 4); mat.emissiveColor = new Color3(r * k, g * k, b * k); }
    one.material = mat; one.useVertexColors = true; one.hasVertexAlpha = false; one.sideOrientation = src.sideOrientation;
    uncastShadow(scene, one); one.receiveShadows = src.receiveShadows; one.freezeWorldMatrix();
    for (const m of ms) { masks.push([m, m.layerMask]); m.layerMask = 0; }
    joins.push(one);
  }
  return { joins, hidden: masks.length, drop() { for (const [m, k] of masks) if (!m.isDisposed()) m.layerMask = k; for (const j of joins) { const m = j.material; j.dispose(false, false); m?.dispose(false, false); } } };
}
