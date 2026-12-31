// clothTailored — the tailor's garments on the kit bodies (lane/cloth-bar, 2026-12-28; `art.clothTailored`, 0 = today's clothes).
//
// Owner, 2026-12-28: "The clothes still look not up to par, let's fix that issue or find a solution." The garments of a set made by
// scripts/avatar/tailor (cut flat, sewn, draped by cloth simulation, posed) come with real thickness, their own maps and their own
// distance off the skin. So nothing the game does at load to rescue the old ones may touch them: no lift, no edge flare, no waistband
// fit, no inseam shade, no made-up weave, no depth offset. This file says which set a body takes, which mesh wears one, and puts its
// pictures on. One set per body for computers, a lighter one (fewer triangles, half-size pictures) for phones and far copies.
import { Color3, PBRMaterial, Texture } from '@babylonjs/core';
import type { AbstractMesh, AssetContainer, BaseTexture, IndicesArray, Mesh, Scene } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { urlLook } from '../scene/QualityTier';   // ?art.clothTailored=1 for one load
import type { SetGarment } from './kitGarmentSet';
import { foldsOn } from './clothFolds';
import { insideOn } from './clothInside';

/** art.clothTailored: 1 = jersey, T-shirts and court shorts from the tailor on the two kit bodies and the rivals (shipped; the owner's yes of 2026-12-29, docs/OWNER-DECISIONS.md); 0 = as before. */
export const CLOTH_TAILORED = 1;
export const clothTailoredOn = (): boolean => (urlLook('art.clothTailored') ?? feel('art.clothTailored', CLOTH_TAILORED)) >= 0.5;

/** art.clothKnit: 1 = computers draw the weave at its true size and the folds that answer the arms and the hips (clothFolds.ts); 0 = the standing folds alone, which is what has been on the screen: the numbers of
 *  that shader never reached it until 2026-12-29 (shipped: off until the owner has seen it). */
export const CLOTH_KNIT = 0;
export const clothKnitOn = (): boolean => (urlLook('art.clothKnit') ?? feel('art.clothKnit', CLOTH_KNIT)) >= 0.5;
/** Pure: the tailored set a kit body file takes: the phone's for a phone file and for the first far copy (the farther ones keep what they have: a few hundred triangles). Quality-phase copies of a body (another
 *  silhouette, another fabric) keep the clothes made for them: null. */
export function tailoredSetUrl(url: string, body: 'male' | 'female' | null): string | null {
  if (!body || /\.lod[23]\b/.test(url) || /\.(silhouette|fabric|sculpt)\b/.test(url)) return null;
  return `/models/kits/sets/fel-kit-${body}.tailored${/\.(mobile|lod\d)\b|\.mobile-ktx2/.test(url) ? '.mobile' : ''}.glb`;
}
/** Baseball and the derby keep the clothes they had, everybody in them (coordinator, 2026-12-29): the sewn T-shirt and the sewn baseball shirt open at the back shoulder in the batting
 *  stance (scripts/probes/clothes-check: 2.7 % of his skin beside the cloth and up to 14 % of hers came through, 0 to 0.1 % with the old clothes). Emptied when the drape holds there. */
export const UNSEWN_MODES: ReadonlySet<string> = new Set(['baseball', 'derby']);
/** The sewn baseball shirt, in the build and OFF (2026-12-29): in the derby's batting stance it tears open at the back shoulder, on him and on her (scripts/probes/clothes-check).
 *  true again = the shirt is fetched in baseball and the derby and is their default (sportKitDefaults.ts), once that check shows it whole in the stance. */
export const SEWN_BASEBALL: boolean = false;
/** The modes whose own shirt the tailor made (uniforms.py): only they fetch it. */
export const UNIFORM_MODES: ReadonlySet<string> = new Set(['football', ...(SEWN_BASEBALL ? ['baseball', 'derby'] : [])]);
/** Pure: the shirts of football and baseball for a kit body, beside its tailored set and in their modes only. */
export function uniformSetUrl(url: string, body: 'male' | 'female' | null, modeId: string | null | undefined): string | null {
  const own = modeId && UNIFORM_MODES.has(modeId) ? tailoredSetUrl(url, body) : null;
  return own ? own.replace('.tailored', '.uniforms.tailored') : null;
}
/** art.clothGi: 1 = both fighters of the karate match wear a gi from the tailor (gi.py); 0 = a T-shirt and court shorts, as before (on since 2026-12-29: the owner, "Yes to the picks"). */
export const CLOTH_GI = 1;
/** The one mode that fetches and wears it. Karate Endless (mode id `karate`) is not in here and stays as it is. */
export const GI_MODES: ReadonlySet<string> = new Set(['karate-vs']);
export const clothGiOn = (modeId: string | null | undefined): boolean => !!modeId && GI_MODES.has(modeId) && clothTailoredOn() && (urlLook('art.clothGi') ?? feel('art.clothGi', CLOTH_GI)) >= 0.5;
/** Pure: the gi for a kit body, beside its tailored set. */
export function giSetUrl(url: string, body: 'male' | 'female' | null): string | null { return tailoredSetUrl(url, body)?.replace('.tailored', '.gi.tailored') ?? null; }
/** Pure: the carried set of a rival (scripts/avatar/tailor/carry.py): the light one on phones and for its first far copy; the farther copies keep
 *  their own few triangles. Null for any other file. */
export function rivalSetUrl(url: string, phone: boolean): string | null {
  const m = /^\/models\/rivals\/([a-z]+)(\.lod1)?\.glb$/.exec(url);
  return m ? `/models/kits/sets/rivals/${m[1]}.tailored${phone || m[2] ? '.mobile' : ''}.glb` : null;
}
/** art.clothFar: 1 = the Coast's townsfolk, met face to face, wear the tailor's shirt on the light bodies a phone gives them (scripts/avatar/tailor/far.py); 0 = as before. 1 since 2026-12-30 (the owner's "Switch on what's built", as the coordinator passed it on). */
export const CLOTH_FAR = 1;
/** Who they are, and the one place: far bodies elsewhere are seen from afar, and stay as they are. */
export const FAR_FOLK: ReadonlySet<string> = new Set(['quill', 'tusk', 'yara', 'lux']);
export const FAR_MODES: ReadonlySet<string> = new Set(['coast_zone']);
/** Pure apart from the switch: the shirt for one of their light bodies, or null. It is no heavier than the one in the body file. */
export function farSetUrl(url: string, modeId: string | null | undefined): string | null {
  const who = /^\/models\/rivals\/([a-z]+)\.lod2\.glb$/.exec(url)?.[1];
  return who && FAR_FOLK.has(who) && !!modeId && FAR_MODES.has(modeId) && clothTailoredOn() && (urlLook('art.clothFar') ?? feel('art.clothFar', CLOTH_FAR)) >= 0.5 ? `/models/kits/sets/far/${who}.far.glb` : null;
}
/** Pure: is this set file a gi's? */
export const isGiSet = (setUrl: string): boolean => setUrl.includes('.gi.');
/** Pure: a rival's gi: the six of the karate cast have one (gi.py --rivals); a body without a set keeps its clothes. */
export const rivalGiUrl = (url: string, phone: boolean): string | null => { const u = rivalSetUrl(url, phone); return u && GI_CAST.has(/rivals\/([a-z]+)/.exec(url)![1]) ? u.replace('.tailored', '.gi.tailored') : null; };
export const GI_CAST: ReadonlySet<string> = new Set(['grit', 'blaze', 'rook', 'nyx', 'zeal', 'orbit']);
/** Does this mesh wear a garment of the tailor's? */
export const isTailored = (m: { metadata?: unknown } | null | undefined): boolean => !!(m?.metadata as { felTailored?: unknown } | null | undefined)?.felTailored;

type Worn = { name: string; isVisible: boolean; material: unknown; metadata?: unknown };
/** Cloth dyed in the piece (a rival's red gi) keeps its colour: a rival's own team colours, painted over it, made one brown, one navy and one near black. After fits.wearFit. */
export function keepDye(meshes: readonly Worn[]): number {
  let n = 0;
  for (const m of meshes) if ((m.metadata as { felTailored?: { dyed?: boolean } } | null | undefined)?.felTailored?.dyed && m.material instanceof PBRMaterial) { m.material.albedoColor = Color3.White(); n++; }
  return n;
}
/** A gi is worn barefoot: is one of these visible tops a gi? */
export const wearsGi = (meshes: readonly Worn[]): boolean => meshes.some((m) => m.isVisible && !!(m.metadata as { felTailored?: { gi?: boolean } } | null | undefined)?.felTailored?.gi);
/** What of a body touches the floor, for groundSnap: a barefoot one's unworn shoes do not hold it up. */
export const standsOn = <T extends Worn>(meshes: T[]): T[] => (wearsGi(meshes) && !meshes.some((m) => m.isVisible && /^Kit_shoes_/.test(m.name)) ? meshes.filter((m) => !/^(Kit_shoes_|KitSole_)/.test(m.name)) : meshes);

const pictures = new WeakMap<Scene, Map<string, Texture>>();
function picture(scene: Scene, bytes: Uint8Array, mime: string, key: string, colour: boolean): Texture {
  let all = pictures.get(scene);
  if (!all) { all = new Map(); pictures.set(scene, all); scene.onDisposeObservable.addOnce(() => pictures.delete(scene)); }
  const had = all.get(key);
  if (had?.getInternalTexture()) return had;
  const src = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));   // kept while the scene lives: a lost context loads it again
  scene.onDisposeObservable.addOnce(() => { try { URL.revokeObjectURL(src); } catch { /* gone */ } });
  const t = new Texture(src, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = key; t.gammaSpace = colour; t.anisotropicFilteringLevel = 4;
  t.metadata = { felShareOnClone: true };   // playerIdentity.cloneForTint: every tint of a jersey shows the same picture
  all.set(key, t);
  return t;
}

/** The body file's own pictures of the clothes that were just replaced are given back (a phone held a rival's old set, 1.7 MB each, for the whole match). Only a picture this container
 *  owns, and only once none of its materials draws it. */
export function letGo(container: AssetContainer, old: readonly BaseTexture[]): void {
  const worn = new Set([...container.materials, ...container.meshes.map((m) => m.material)].flatMap((q) => q?.getActiveTextures() ?? []));
  for (const t of old) { const i = container.textures.indexOf(t); if (i < 0 || worn.has(t)) continue; container.textures.splice(i, 1); t.dispose(); }
}
/** Put a set garment's own pictures on the materials of the meshes that took it, and mark them. */
export function dressTailored(container: AssetContainer, g: SetGarment, names: readonly string[], setUrl: string): void {
  if (!g.tailored) return;
  const scene = container.scene as Scene;
  for (const name of names) {
    const m = container.meshes.find((x) => x.name === name) as Mesh | undefined;
    if (!m) continue;
    m.metadata = { ...(m.metadata ?? {}), felTailored: g.tailored };
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || !g.fabric) continue;
    const before = mat.getActiveTextures();
    const key = `${setUrl.split('/').pop()}|${g.name}`, folds = g.tailored.share?.join('|') ?? key;
    if (g.fabric.color) { mat.albedoTexture = picture(scene, g.fabric.color.bytes, g.fabric.color.mime, `${key}|c`, true); mat.useAlphaFromAlbedoTexture = false; }
    if (g.fabric.normal) {
      mat.bumpTexture = picture(scene, g.fabric.normal.bytes, g.fabric.normal.mime, `${folds}|n`, false);
      // the file's normals are glTF's (green up): the loader's own rule for the scene's handedness
      mat.invertNormalMapX = !scene.useRightHandedSystem; mat.invertNormalMapY = scene.useRightHandedSystem;
    }
    // computers: the weave at its true size and folds that answer the arms and the hips (the phone's set has no fold picture)
    if (g.fabric.folds) foldsOn(mat, g.tailored.cloth, g.tailored.side, picture(scene, g.fabric.folds.bytes, g.fabric.folds.mime, `${folds}|f`, false)).isEnabled = clothKnitOn();
    else if (!g.fabric.normal) mat.bumpTexture = null;
    if (g.tailored.dyed) mat.albedoColor = Color3.White();   // the cloth has its own colour, trousers too (a rival's shorts are tinted dark)
    if (isGiSet(setUrl)) insideOn(mat);   // the inside of a sleeve in the cloth's own colour (clothInside.ts)
    mat.lightmapTexture = null; mat.backFaceCulling = false; mat.zOffset = 0;
    letGo(container, before);
  }
}
/** How many indices of this mesh are its outside (a tailored garment's turned-in edges come last; any other mesh: all). */
export function outsideIndices(m: { metadata?: unknown }, count: number): number { const t = (m.metadata as { felTailored?: { inner?: number } } | null | undefined)?.felTailored; return t?.inner ? Math.max(0, count - t.inner * 3) : count; }
/** All of a garment's triangles, also while some are not drawn (tuckShorts). */
export const wholeIndices = (m: AbstractMesh): IndicesArray | null => (m.metadata as { felTuck0?: IndicesArray } | null | undefined)?.felTuck0 ?? m.getIndices();
/** The part of the tailor's shorts that lies well under his shirts (the file says which triangles: `tuck`, first and count) is not drawn while one is worn, and is again under any
 *  other top. A belly that folds forward goes past the waistband, which showed as slits in the shirt. Returns whether it is left out now. */
export function tuckShorts(shorts: Mesh, underTailoredTop: boolean): boolean {
  const meta = shorts.metadata as { felTailored?: SetGarment['tailored']; felTuck0?: IndicesArray } | null, t = meta?.felTailored?.tuck; if (!meta || !t || !t[1]) return false;
  if (underTailoredTop === !!meta.felTuck0) return underTailoredTop;
  if (!underTailoredTop) { shorts.setIndices(meta.felTuck0!, null, false); shorts.metadata = { ...meta, felTuck0: undefined }; return false; }
  const all = Array.from(shorts.getIndices() ?? []); shorts.makeGeometryUnique(); shorts.metadata = { ...meta, felTuck0: all };
  shorts.setIndices([...all.slice(0, t[0] * 3), ...all.slice((t[0] + t[1]) * 3)], null, false); return true;
}
/** Real cloth stands further off a leg or an arm than the old, body-shaped garments did: skin this far under a tailored garment is still under it (bodyMask.MASK_REACH is 4.5 cm). */
export const TAILORED_REACH = 0.08;
/** And it rides with the skin at its edges, so a narrower band of skin has to stay drawn beside a hem, a cuff or an arm hole (bodyMask.TOP_EDGE_MARGIN is 5 cm). */
export const TAILORED_EDGE = 0.025;
/** Do all these meshes wear the tailor's cloth (so their shared material keeps its own normal map)? */
export const allTailored = (meshes: readonly AbstractMesh[]): boolean => meshes.length > 0 && meshes.every(isTailored);
