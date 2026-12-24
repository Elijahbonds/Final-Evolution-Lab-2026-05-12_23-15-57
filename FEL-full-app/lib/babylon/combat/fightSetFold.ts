// lane/fight-b (perf.fightPhoneFold, phone only): the venue's structures drawn by surface, not by colour. venueStructureBuild merges its
// structures into one static mesh per palette colour (`vs_stone`, `vs_wood`, `vs_plank` ...), each with its own material whose recipe differs
// from its neighbour's only in the albedo. This joins those whose recipe is the SAME (class, metal, roughness, glow, detail map and its
// levels) into one mesh with the colour in the vertices and one white material (albedo x vertex colour = the piece's own albedo).
// The venue's flat-coloured scenery (VenueProps: a thin-instanced master per part, the pines, trees and rocks) joins the same way, in a second
// pass, each copy at its own place. A colour whose recipe no other shares is left alone. One thing is not exact: the light rig's ambient floor (6% of a material's colour, its
// glow) cannot be per vertex, so a join glows with its pieces' mean: at most 6% of the difference between two colours of one surface.
//
// The pieces stay enabled and in the shadow map (a static caster that vanishes re-bakes every other, ShadowCache): only the camera stops
// drawing them (layerMask 0, bodyMerge's way), and the join never casts.
import { Color3, Matrix, Mesh, PBRMaterial, StandardMaterial, VertexBuffer, VertexData, type AbstractMesh, type Scene } from '@babylonjs/core';
import { uncastShadow } from './combatFx';

/** LightRig's ambient floor. */
const FLOOR = 0.06;
/** A flat material's own colour: what the vertices carry in a join. */
const colourOf = (t: PBRMaterial | StandardMaterial): Color3 => (t instanceof PBRMaterial ? t.albedoColor : t.diffuseColor);
/** The plain StandardMaterial's recipe (the battle royale island): lit, matt, no texture. Null: not one this can join. */
function plainRecipe(m: AbstractMesh, t: StandardMaterial): string | null {
  if (t.diffuseTexture || t.bumpTexture || t.emissiveTexture || t.specularTexture || t.ambientTexture || t.opacityTexture || t.alpha < 1 || t.disableLighting) return null;
  const e = t.emissiveColor, a = t.diffuseColor, floor = e.r + e.g + e.b > 0;
  if (floor && [e.r - a.r * FLOOR, e.g - a.g * FLOOR, e.b - a.b * FLOOR].some((d) => Math.abs(d) > 1e-3)) return null;
  return ['plain', floor, t.specularColor.toHexString(), t.specularPower, t.ambientColor.toHexString(), t.backFaceCulling, t.twoSidedLighting, m.receiveShadows, (m as Mesh).sideOrientation, m.renderOutline ? `${m.outlineWidth}:${m.outlineColor.toHexString()}` : 0].join('|');
}
/** Pure: what makes two pieces draw the same but for their colour. Null: not a piece this can join. */
export function recipeOf(m: AbstractMesh): string | null {
  const t = m.material; if (t instanceof StandardMaterial) return plainRecipe(m, t);
  if (!(t instanceof PBRMaterial) || t.albedoTexture || t.bumpTexture || t.emissiveTexture || t.metallicTexture || t.ambientTexture || t.alpha < 1 || t.needAlphaBlending() || t.needAlphaTesting()) return null;
  // the light rig lifts every material by a floor of its own colour (LightRig.liftBlackMaterials: emissive = FLOOR x albedo); a lamp glows past it
  const e = t.emissiveColor, a = t.albedoColor, floor = e.r + e.g + e.b > 0;
  // a lamp joins only its twins (the same glow, the same colour)
  const lamp = floor && [e.r - a.r * FLOOR, e.g - a.g * FLOOR, e.b - a.b * FLOOR].some((d) => Math.abs(d) > 1e-3);
  const d = t.detailMap;
  return [lamp ? `${e.toHexString()}:${a.toHexString()}` : floor, t.metallic, t.roughness, t.environmentIntensity, t.directIntensity, t.specularIntensity, t.backFaceCulling, t.twoSidedLighting, t.disableLighting, m.receiveShadows, (m as Mesh).sideOrientation,
    m.renderOutline ? `${m.outlineWidth}:${m.outlineColor.toHexString()}` : 0,
    d.isEnabled && d.texture ? `${d.texture.uniqueId}:${d.diffuseBlendLevel}:${d.bumpLevel}:${d.roughnessBlendLevel}` : 0].join('|');
}

interface Thin { _thinInstanceDataStorage?: { matrixData?: Float32Array | null }; _userThinInstanceBuffersStorage?: { data?: Record<string, Float32Array | undefined> } }
/** A piece's copies: where each stands and its light (VenueProps.lightCopies). Null: not to be read, so it draws itself. */
function copiesOf(m: Mesh): { at: Matrix; light: number }[] | null {
  const W = m.computeWorldMatrix(true);
  if (!m.hasThinInstances) return [{ at: W, light: 1 }];
  const t = m as unknown as Thin, buf = t._thinInstanceDataStorage?.matrixData, d = t._userThinInstanceBuffersStorage?.data, c = d?.color ?? d?.instanceColor;
  if (!buf || buf.length < m.thinInstanceCount * 16) return null;
  return Array.from({ length: m.thinInstanceCount }, (_, i) => ({ at: Matrix.FromArray(buf, i * 16).multiply(W), light: c ? c[i * 4] : 1 }));
}
/** The flat scenery standing now: thin-instanced, drawn, not one of the app's own batches (`__`). */
export const flatScenery = (scene: Scene): Mesh[] => scene.meshes.filter((m): m is Mesh => m instanceof Mesh && m.hasThinInstances && m.thinInstanceCount > 0 && !m.name.startsWith('__') && m.layerMask !== 0
  && m.isEnabled() && m.isVisible && !m.skeleton && !m.isVerticesDataPresent(VertexBuffer.ColorKind) && recipeOf(m) !== null);

/** The light rig puts a new mesh into the shadow map a task after it is made, behind uncastShadow's own look: once there it settles, and the
 *  settling re-bakes every still caster (50 draws in one frame of the horde). Taken out again on each of the next frames, before it settles. */
function keepOut(scene: Scene, one: Mesh): void {
  let left = 12;
  const obs = scene.onBeforeRenderObservable.add(() => {
    if (one.isDisposed() || --left < 0) { scene.onBeforeRenderObservable.remove(obs); return; }
    for (const l of scene.lights) { const g = l.getShadowGenerator() as { removeShadowCaster?(m: Mesh, all?: boolean): void } | null; g?.removeShadowCaster?.(one, false); }
  });
}

/** Join the scene's `vs_*` pieces (or `from`: flatScenery) by recipe. Returns the joins (empty when nothing pairs); `drop` gives the pieces back. */
export function foldVenueSet(scene: Scene, from?: readonly Mesh[]): { joins: Mesh[]; hidden: number; show(on: boolean): void; drop(): void } {
  const by = new Map<string, Mesh[]>();
  if (from) for (const m of from) { const k = recipeOf(m); if (k) by.set(k, [...(by.get(k) ?? []), m]); }
  else for (const m of scene.meshes) {
    if (!(m instanceof Mesh) || !m.name.startsWith('vs_') || m.name.startsWith('vs_board') || m.layerMask === 0 || !m.isEnabled() || m.hasThinInstances) continue;
    const k = recipeOf(m); if (k) by.set(k, [...(by.get(k) ?? []), m]);
  }
  const joins: Mesh[] = [], masks: [Mesh, number][] = [];
  for (const all of by.values()) {
    const ms = all.filter((m) => copiesOf(m) !== null); if (ms.length < 2) continue;
    const uv2 = ms.every((m) => m.isVerticesDataPresent(VertexBuffer.UV2Kind));
    const P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], I: number[] = [];
    for (const m of ms) {
      const at0 = copiesOf(m), p = m.getVerticesData(VertexBuffer.PositionKind)!, n = m.getVerticesData(VertexBuffer.NormalKind)!, u = uv2 ? m.getVerticesData(VertexBuffer.UV2Kind)! : null;
      const a = colourOf(m.material as PBRMaterial);
      for (const { at: W, light } of at0 ?? []) {
        const vd = new VertexData(); vd.positions = Array.from(p); vd.normals = Array.from(n); vd.indices = Array.from(m.getIndices()!); vd.transform(W);
        const at = P.length / 3;
        for (const x of vd.positions) P.push(x); for (const x of vd.normals) N.push(x); if (u) for (const x of u) U.push(x);
        for (let v = 0; v < p.length / 3; v++) C.push(a.r * light, a.g * light, a.b * light, 1);
        for (const i of vd.indices) I.push(at + i);
      }
    }
    const src = ms[0], one = new Mesh(`${from ? 'propjoin' : 'vsjoin'}_${joins.length}`, scene), data = new VertexData();
    data.positions = P; data.normals = N; data.colors = C; data.indices = I; if (uv2) data.uvs2 = U; data.applyToMesh(one);
    const lamps = /^#/.test(recipeOf(src) ?? '');   // twins of one lamp: its own material, so a light that dims takes the join with it
    const mat = lamps ? src.material as PBRMaterial : (src.material as PBRMaterial).clone(`vsjoin_${joins.length}_m`); if (!lamps) { if (mat instanceof PBRMaterial) mat.albedoColor = Color3.White(); else (mat as StandardMaterial).diffuseColor = Color3.White(); }
    // the floor cannot be per vertex: the join glows with its pieces' mean one
    if (!lamps && mat.emissiveColor.r + mat.emissiveColor.g + mat.emissiveColor.b > 0) { let r = 0, g = 0, b = 0; for (let i = 0; i < C.length; i += 4) { r += C[i]; g += C[i + 1]; b += C[i + 2]; } const k = FLOOR / (C.length / 4); mat.emissiveColor = new Color3(r * k, g * k, b * k); }
    one.material = mat; one.useVertexColors = !lamps; one.hasVertexAlpha = false; one.sideOrientation = src.sideOrientation;
    one.isPickable = false; one.renderOutline = src.renderOutline; one.outlineWidth = src.outlineWidth; one.outlineColor = src.outlineColor.clone();
    uncastShadow(scene, one); keepOut(scene, one); one.receiveShadows = src.receiveShadows; one.freezeWorldMatrix();
    for (const m of ms) { masks.push([m, m.layerMask]); m.layerMask = 0; }
    joins.push(one);
  }
  return { joins, hidden: masks.length, show(on) { for (const j of joins) j.layerMask = on ? 0x0FFFFFFF : 0; for (const [m, k] of masks) if (!m.isDisposed()) m.layerMask = on ? 0 : k; }, drop() { for (const [m, k] of masks) if (!m.isDisposed()) m.layerMask = k; for (const j of joins) { const m = j.material; j.dispose(false, false); if (m && /^(vs|prop)join_/.test(m.name)) m.dispose(false, false); } } };
}

/** The still pieces named `pick`, joined once two looks in a row (60 frames apart) find the same ones; given up after ~40 s. It goes with the scene. */
export function mountStillFold(scene: Scene, pick: RegExp): { done(): number } {
  let frame = 0, seen = 0, joins = 0;
  const obs = scene.onBeforeRenderObservable.add(() => {
    if (++frame % 60 !== 0) return;
    const ms = scene.meshes.filter((m): m is Mesh => m instanceof Mesh && pick.test(m.name) && m.isEnabled() && m.layerMask !== 0 && !m.hasThinInstances && recipeOf(m) !== null);
    if (ms.length > 1 && ms.length === seen) joins = foldVenueSet(scene, ms).joins.length;
    seen = ms.length;
    if (joins || frame > 2400) scene.onBeforeRenderObservable.remove(obs);
  });
  return { done: () => joins };
}
