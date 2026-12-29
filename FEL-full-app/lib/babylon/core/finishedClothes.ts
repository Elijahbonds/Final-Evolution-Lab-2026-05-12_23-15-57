// THE CLOSET'S CLOTHES, TAILORED FOR THE FINISHED BODIES (lane/closet-clothes, 2026-12-29; `art.closetClothes`, 0 = as before).
//
// Owner, 2026-12-28: "The clothes still look not up to par, let's fix that issue or find a solution." What the Closet and the outfits build in code is the skin
// itself pushed out a centimetre or two: no seam, no edge, no fold that means anything, and a hood that is a ring. A garment with a file here was cut flat,
// sewn and draped by cloth simulation on this very body (scripts/avatar/tailor/hoodie.py), so it has a rib, a pocket, cords, a lined hood that lies down, and
// folds that follow the arms. The first is the hoodie; it is the pattern for the others.
//
// WHO WEARS IT. A piece of the player's own look (creator doc, or an outfit's) whose cut the file has: a long sleeve, a hip hem, the hood down. Any other cut,
// a second top, paint on the clothes or a sculpted build stays code-built, as before: nothing a player chose is changed under them, only how it is made.
// HOW. The code-built piece is still made, and still hides the skin and the layers under it; its own triangles are not drawn, and the tailored garment hangs in
// their place on the same bones: one mesh, one material, as many draws as before. Until the file is there the code-built one shows.
import { Color3, Mesh, PBRMaterial, SceneLoader, VertexBuffer, type AbstractMesh, type AssetContainer, type Scene, type Skeleton, type TransformNode } from '@babylonjs/core';
import { resolveCloth, type ResolvedCloth } from '../../creator/look/clothes';
import type { CreatorDoc } from '../../creator/look/doc';
import { feel } from '../../feel-panel/feel';
import { urlLook } from '../scene/QualityTier';   // ?art.closetClothes=1 for one load
import { clothPartsOf } from '../creator/clothes/renderClothes';
import { foldsOn } from './clothFolds';
import { letOut } from './finishedPack';
import { finishHeroOne } from './heroOne';
import { clothAlbedo, linearOf } from './heroOnePaint';
import { remapJoints } from './kit';
import { ownMaterials } from './mirrorLook';

export const CLOSET_CLOTHES = 0;
export const closetClothesOn = (): boolean => (urlLook('art.closetClothes') ?? feel('art.closetClothes', CLOSET_CLOTHES)) >= 0.5;

export type Build = 'him' | 'her';
/** Closet style → its file for a build, on a computer and on a phone. */
export const MADE_CLOTHES: Readonly<Record<string, Readonly<Record<Build, { url: string; phone: string }>>>> = {
  hoodie: { him: { url: '/models/players/clothes/hoodie.him.glb', phone: '/models/players/clothes/hoodie.him.mobile.glb' }, her: { url: '/models/players/clothes/hoodie.her.glb', phone: '/models/players/clothes/hoodie.her.mobile.glb' } },
};
/** The colour zones of a file, in its own order (scripts/avatar/tailor/hoodie_net.py): how many points of each stand in `extras.felCloth.zones`. */
export const ZONES = ['body', 'sleeves', 'rib', 'lining', 'cord', 'metal'] as const;
export interface MadePiece { style: string; at: number; piece: ResolvedCloth }

/** Pure: the piece of this look a file can stand for, or null. */
export function madeOf(doc: Pick<CreatorDoc, 'clothes' | 'paint' | 'shape' | 'flags'> | null | undefined, on = closetClothesOn()): MadePiece | null {
  if (!on || !doc?.clothes?.length || doc.flags.suit) return null;
  const tops = doc.clothes.map((c, at) => ({ c, at })).filter((x) => x.c.kind === 'top'); if (tops.length !== 1) return null;
  const { c, at } = tops[0]; if (!Object.prototype.hasOwnProperty.call(MADE_CLOTHES, c.style)) return null;
  const p = resolveCloth(c), plain = !p.colour2 || p.tone === 'trim' || p.tone === 'sleeves';
  if (p.sleeve !== 'long' || p.hem !== 'hip' || p.neck !== 'crew' || p.hood !== 'down' || p.open > 0 || !plain) return null;
  if (doc.paint.some((l) => l.surface !== 'skin' && l.type !== 'tattoo' && !l.hidden) || [doc.shape.body, doc.shape.girth ?? {}].some((s) => Object.values(s).some((v) => !!v))) return null;
  return { style: c.style, at, piece: p };
}
type RGB = [number, number, number];
const dim = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
/** Pure: each zone's colour, linear. The second colour goes where the player put it: on the ribs, the lining and the cords ('trim'), or on the sleeves. */
export function zoneColours(p: Pick<ResolvedCloth, 'colour' | 'colour2' | 'tone'>): RGB[] {
  // assumption, by eye: a dark grey or slate is lifted too, the greyer the more (black is left black, wine and navy have clothAlbedo's own lift): heavy cloth in shade showed it as black
  const of = (hex: string): RGB => { const q = clothAlbedo(linearOf(hex)) as RGB, l = q[0] * 0.21 + q[1] * 0.72 + q[2] * 0.07, hi = Math.max(...q), grey = hi > 0 ? Math.min(...q) / hi : 1, t = Math.min(1, Math.max(0, (l - 0.01) / 0.02)) * Math.min(1, grey * 1.4); return dim(q, l < 0.2 && l > 0 ? 1 + (Math.sqrt(0.2 / l) - 1) * t : 1); }, main = of(p.colour), two = p.colour2 ? of(p.colour2) : null, trim = two && p.tone === 'trim' ? two : null;
  // assumption: with one colour the ribs and the lining are a shade of it, and the cords are light on a dark hoodie and dark on a light one
  const light = main[0] * 0.21 + main[1] * 0.72 + main[2] * 0.07 > 0.35;
  return [main, two && p.tone === 'sleeves' ? two : main, trim ?? dim(main, 0.80), trim ? dim(trim, 0.85) : dim(main, 0.62), trim ?? (light ? dim(main, 0.35) : [0.62, 0.61, 0.58]), [0.34, 0.34, 0.35]];
}
/** Pure: the colour of every point, from how many points each zone has. */
export function colourPoints(zones: readonly number[], colours: readonly RGB[]): Float32Array {
  const out = new Float32Array(zones.reduce((a, b) => a + b, 0) * 4); let v = 0;
  zones.forEach((n, z) => { const c = colours[z] ?? colours[0]; for (let i = 0; i < n; i++, v++) { out[v * 4] = c[0]; out[v * 4 + 1] = c[1]; out[v * 4 + 2] = c[2]; out[v * 4 + 3] = 1; } }); return out;
}
/** Pure: the built clothes' triangles without piece `at` (its points are coloured `at * 2` and `at * 2 + 1`, build.ts ClothGeo). */
export function withoutPiece(ind: ArrayLike<number>, colour: ArrayLike<number>, at: number): number[] {
  const out: number[] = []; for (let t = 0; t + 2 < ind.length; t += 3) if (colour[ind[t]] >> 1 !== at || colour[ind[t + 1]] >> 1 !== at || colour[ind[t + 2]] >> 1 !== at) out.push(ind[t], ind[t + 1], ind[t + 2]); return out;
}

/** Pure: which points of a body at rest (metres, arms out) lie well inside the hoodie, 1 = never seen: from a hand's breadth inside the cuffs to above the hem,
 *  but for the throat in its neck opening, and nothing of the head. The code-built piece's own mask keeps skin beside every seam; under this one an elbow or a shoulder blade came through. */
export function insideHoodie(P: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(P.length / 3);
  for (let v = 0; v < out.length; v++) { const x = Math.abs(P[v * 3]), y = P[v * 3 + 1], z = P[v * 3 + 2]; out[v] = Number(x < 0.625 && y > (x > 0.25 ? 1.2 : 1.0) && y < (x > 0.12 ? 1.52 : 1.43) && !(y > 1.36 && Math.hypot(x, z + 0.02) < 0.135)); }
  return out;
}
const covers = new WeakMap<Mesh, Uint8Array>();
/** The skin a body's tailored garment covers for certain, or null when it wears none. `skin`: the body as one skin (finishedRef). */
export function underMade(root: TransformNode, skin: Mesh): Uint8Array | null { if (!madeOn(root)) return null; let c = covers.get(skin); if (!c) { c = insideHoodie(skin.getVerticesData(VertexBuffer.PositionKind) ?? []); covers.set(skin, c); } return c; }

interface Pack { done: Promise<void>; boxed: AssetContainer | null; ready: boolean }
const packs = new WeakMap<Scene, Map<string, Pack>>();
function pack(scene: Scene, style: string, build: Build, phone: boolean): Pack {
  let map = packs.get(scene);
  if (!map) { const m = new Map<string, Pack>(); map = m; packs.set(scene, m); scene.onDisposeObservable.addOnce(() => { for (const p of m.values()) void p.done.then(() => { try { p.boxed?.dispose(); } catch { /* lost context */ } }); m.clear(); }); }
  const url = MADE_CLOTHES[style][build][phone ? 'phone' : 'url']; let p = map.get(url);
  if (!p) {
    const made: Pack = { done: Promise.resolve(), boxed: null, ready: false }; map.set(url, made); p = made;
    made.done = SceneLoader.LoadAssetContainerAsync('', url, scene).then((b) => { made.boxed = b; }, (e: unknown) => { console.warn(`[FEL-CLOTHES] ${style} did not load, the code-built one stands in: ${String((e as Error)?.message ?? e).slice(0, 120)}`); }).then(() => { made.ready = true; });
  }
  return p;
}
/** The two bodies the files are draped on. Anyone else (the owner's scan) keeps the code-built clothes, which are cut from whoever wears them. */
export const buildOf = (body: string | null | undefined): Build | null => (body === 'kit-female' ? 'her' : body === 'kit-male' || !body ? 'him' : null);
/** Fetch what this look needs, so the body is dressed in one go (a spawn waits for it; without it the clothes would change under a player). */
export async function bringClothes(scene: Scene, doc: CreatorDoc | null | undefined, sex: string | null | undefined, tier: string): Promise<void> { const m = madeOf(doc), b = buildOf(sex); if (m && b) await pack(scene, m.style, b, tier === 'mobile').done; }

interface Body { root: TransformNode; meshes: readonly AbstractMesh[]; skeleton: Skeleton }
interface Hung { style: string; mesh: Mesh; mat: PBRMaterial; zones: number[]; rest: Float32Array; fit: string; colours: string }
interface State { hung: Hung | null; asked: string; cut: Mesh | null; cutKey: string }
const states = new WeakMap<TransformNode, State>();
/** The tailored garment on this body now, if there is one. */
export const madeOn = (root: TransformNode): Mesh | null => { const h = states.get(root)?.hung; return h && !h.mesh.isDisposed() && h.mesh.isEnabled(false) ? h.mesh : null; };

/** Put the garment on in place of its code-built piece, or take it off (null). Called on every dressing, after the code-built clothes (creatorLook): the same look
 *  changes nothing. A file still on its way calls `then` when it is there. */
export function wearMade(body: Body, asked: MadePiece | null, sex: string | null | undefined, scene: Scene, tier: string, then: () => void): Mesh | null {
  const { root } = body, build = buildOf(sex), want = build ? asked : null; let st = states.get(root); if (!want && !st) return null;
  if (!st) { st = { hung: null, asked: '', cut: null, cutKey: '' }; states.set(root, st); root.onDisposeObservable.addOnce(() => states.delete(root)); }
  st.asked = want?.style ?? ''; const me = st;
  if (!want || !build) { st.hung?.mesh.setEnabled(false); st.cut = null; st.cutKey = ''; return null; }   // (the built mesh is a new one without the piece, or gone)
  const p = pack(scene, want.style, build, tier === 'mobile'), style = want.style;
  if (!p.ready) { void p.done.then(() => { if (p.boxed && me.asked === style && !root.isDisposed()) then(); }); return null; }
  if (!p.boxed) return null;
  if (st.hung?.style !== want.style || st.hung.mesh.isDisposed()) { st.hung?.mesh.dispose(false, false); st.hung = hang(body, want.style, p.boxed, scene, tier); }
  const h = st.hung; if (!h) return null;
  h.mesh.setEnabled(true); h.mesh.isVisible = true;
  const key = JSON.stringify([want.piece.colour, want.piece.colour2, want.piece.tone]);
  if (key !== h.colours) { const c = zoneColours(want.piece); h.mesh.setVerticesData(VertexBuffer.ColorKind, colourPoints(h.zones, c), true, 4); h.mesh.useVertexColors = true; h.mesh.hasVertexAlpha = false; h.mat.emissiveColor = new Color3(c[0][0] * 0.06, c[0][1] * 0.06, c[0][2] * 0.06); h.colours = key; }
  // the piece it stands for is made and hides what is under it, and is not drawn; trousers that stand out further than its hem push the hem out
  const built = clothPartsOf(root); if (!built) return h.mesh;
  const cutKey = `${built.key}|${want.at}`;
  if (st.cut !== built.mesh || st.cutKey !== cutKey) {
    const keep = withoutPiece(built.geo.ind, built.geo.colour, want.at); built.mesh.setIndices(keep, null, true); built.mesh.isVisible = keep.length > 0; st.cut = built.mesh; st.cutKey = cutKey;
    const under = [...new Set(keep.filter((v) => built.geo.colour[v] >> 1 < want.at))]; const fit = under.length ? cutKey : '';
    if (fit !== h.fit) {
      let pos = h.rest;
      if (under.length) { const at = built.mesh.getVerticesData(VertexBuffer.PositionKind)!, P = new Float32Array(under.length * 3), N = new Float32Array(under.length * 3); under.forEach((v, i) => { for (let k = 0; k < 3; k++) { P[i * 3 + k] = at[v * 3 + k]; N[i * 3 + k] = built.geo.N[v * 3 + k]; } }); pos = letOut(h.rest, h.mesh.getIndices()!, P, N, 0.004); }
      h.mesh.setVerticesData(VertexBuffer.PositionKind, pos, false); h.fit = fit;
    }
  }
  return h.mesh;
}
function hang(body: Body, style: string, boxed: AssetContainer, scene: Scene, tier: string): Hung | null {
  // the game names a spawned body's parts with its own number (`Body_c12`), and on a computer the face is a part before it
  const like = body.meshes.find((m): m is Mesh => m instanceof Mesh && /^(Clone of )?Body(_c\d+)?$/.test(m.name) && m.skeleton === body.skeleton) ?? body.meshes.find((m): m is Mesh => m instanceof Mesh && m.skeleton === body.skeleton && /^skin(?!\.face)/i.test(m.material?.name ?? '')); if (!like) return null;
  const inst = boxed.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), mesh = inst.rootNodes.flatMap((r) => r.getChildMeshes()).find((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0), own = inst.skeletons[0] ?? mesh?.skeleton;
  const clear = (): void => { for (const r of inst.rootNodes) r.dispose(); for (const s of inst.skeletons) s.dispose(); for (const g of inst.animationGroups) g.dispose(); };
  const names = new Set(body.skeleton.bones.map((b) => b.name)), note = ((mesh?.material?.metadata as { gltf?: { extras?: { felCloth?: { zones: number[]; side: number } } } } | null)?.gltf?.extras?.felCloth) ?? null;
  if (!mesh || !own || !note || !(mesh.material instanceof PBRMaterial) || own.bones.some((b) => !names.has(b.name))) { clear(); console.warn(`[FEL-CLOTHES] ${style} does not fit this body's joints`); return null; }
  mesh.makeGeometryUnique(); if (!own.bones.every((b, i) => body.skeleton.bones[i].name === b.name)) remapJoints(mesh, own, body.skeleton);
  mesh.skeleton = body.skeleton; mesh.parent = like.parent; mesh.position.copyFrom(like.position); mesh.rotationQuaternion = like.rotationQuaternion?.clone() ?? null; mesh.rotation.copyFrom(like.rotation); mesh.scaling.copyFrom(like.scaling);
  mesh.isPickable = false; mesh.checkCollisions = false; mesh.receiveShadows = like.receiveShadows; mesh.layerMask = like.layerMask; mesh.renderingGroupId = like.renderingGroupId; mesh.name = `Cloth_${style}_${body.root.name}`; mesh.metadata = { ...(mesh.metadata ?? {}), felCloth: true, felMadeCloth: style };
  clear(); ownMaterials(body.root, [mesh]); const mat = mesh.material as PBRMaterial, folds = mat.ambientTexture;
  mat.ambientTexture = null; mat.metadata = { ...(mat.metadata ?? {}), felCreatorCloth: true }; mat.backFaceCulling = false; mat.twoSidedLighting = true; mat.emissiveTexture = mat.albedoTexture;   // (the clothes' own 6 %, as the kit has)
  finishHeroOne([mesh], scene, tier);
  // the folds that come with raised arms and with a crouch, and the knit close up: computers only (clothFolds.ts); the file carries them where a shade would be
  if (tier !== 'mobile' && folds) { folds.gammaSpace = false; foldsOn(mat, 'tee', note.side, folds); }
  for (const l of scene.lights) { const list = l.getShadowGenerator?.()?.getShadowMap()?.renderList; if (list?.includes(like) && !list.includes(mesh)) list.push(mesh); }
  return { style, mesh, mat, zones: note.zones, rest: Float32Array.from(mesh.getVerticesData(VertexBuffer.PositionKind)!), fit: '', colours: '' };
}
