// THE CLOSET'S CLOTHES, TAILORED FOR THE FINISHED BODIES (lane/closet-clothes, 2026-12-29; `art.closetClothes`, 0 = as before).
//
// Owner, 2026-12-28: "The clothes still look not up to par, let's fix that issue or find a solution." What the Closet and the outfits build in code is the skin
// itself pushed out a centimetre or two: no seam, no edge, no fold that means anything, and a hood that is a ring. A garment with a file here was cut flat,
// sewn and draped by cloth simulation on this very body (scripts/avatar/tailor/hoodie.py), so it has a rib, a pocket, cords, a lined hood that lies down, and
// folds that follow the arms. The hoodie was the first (long, and to the waist for her); then the trousers, which hang on the shoe, and a low court shoe (court_shoe.py), which After Hours wears,
// and a track jacket worn open (jacket.py).
//
// WHO WEARS IT. A piece of the player's own look (creator doc, or an outfit's) whose cut the file has: a long sleeve, a hip hem, the hood down; full-length
// trousers at the usual rise, worn over a shoe and not in a boot. Any other cut, a second top, paint on the clothes or a sculpted build stays code-built, as before: nothing a player chose is changed under them, only how it is made.
// HOW. The code-built piece is still made, and still hides the skin and the layers under it; its own triangles are not drawn, and the tailored garment hangs in
// their place on the same bones: one mesh, one material, as many draws as before. Until the file is there the code-built one shows.
import { Color3, Mesh, PBRMaterial, SceneLoader, VertexBuffer, type AbstractMesh, type AssetContainer, type Scene, type Skeleton, type TransformNode } from '@babylonjs/core';
import { resolveCloth, type ResolvedCloth } from '../../creator/look/clothes';
import type { CreatorDoc, CreatorPart } from '../../creator/look/doc';
import { fromPipe, isOutfitPieceId } from '../../outfits/wear';
import { feel } from '../../feel-panel/feel';
import { isLockedMode, sceneModeId } from '../scene/lookPolicy';
import { urlLook } from '../scene/QualityTier';   // ?art.closetClothes=1 for one load
import { clothPartsOf } from '../creator/clothes/renderClothes';
import { foldsOn } from './clothFolds';
import { letOut } from './finishedPack';
import { finishHeroOne } from './heroOne';
import { linearOf } from './heroOnePaint';
import { remapJoints } from './kit';
import { ownMaterials } from './mirrorLook';

export const CLOSET_CLOTHES = 0;
export const closetClothesOn = (): boolean => (urlLook('art.closetClothes') ?? feel('art.closetClothes', CLOSET_CLOTHES)) >= 0.5;

/** The owner's locked places play and look as they did, whatever this switch says: the two dunk contests, Karate Endless, the Physics Arena. (No finished body stands there either,
 *  playerBody.ts; this holds even if one did.) */
export const clothesHere = (scene: { metadata?: unknown }): boolean => { const m = sceneModeId(scene); return m !== 'dunk' && m !== 'dunkduel' && !isLockedMode(m); };

export type Build = 'him' | 'her';
type File = { url: string; phone: string };
const file = (name: string): File => ({ url: `/models/players/clothes/${name}.glb`, phone: `/models/players/clothes/${name}.mobile.glb` });
/** Each cut's file for a build, on a computer and on a phone. */
export const MADE_CLOTHES: Readonly<Record<string, Readonly<Partial<Record<Build, File>>>>> = {
  hoodie: { him: file('hoodie.him'), her: file('hoodie.her') }, hoodie_waist: { her: file('hoodie_waist.her') }, trousers: { him: file('trousers.him'), her: file('trousers.her') },
  jacket: { him: file('jacket.him'), her: file('jacket.her') },
  shoes_court: { him: file('shoes_court'), her: file('shoes_court') },   // (below the knee the two bodies are one leg)
};
/** The colour zones of a file, in its own order (hoodie_net.py; trousers_net.py keeps the same places: the leg, its side tape, the waistband, the inside, the
 *  thigh pockets, the metal; court_shoe.py: the upper, the sole and the heel's crescent, the collar's lining, the outsole, laces and sock; jacket_net.py: the hoodie's places, with the collar, the zip's tape and the pockets among the ribs and the crescent on the chest for the cords): how many points of each stand in `extras.felCloth.zones`. */
export const ZONES = ['body', 'sleeves', 'rib', 'lining', 'cord', 'metal'] as const;
/** `style`: the cut's file; `tape`, `cargo`: what only some looks have on the trousers; `feet`: the look's own code-built shoes, which a hem always falls over; `under`: the tops worn under a jacket; `short`: long trousers are worn over the sock, of which only the part at the hem is drawn. */
export interface MadePiece { kind: 'top' | 'bottom' | 'feet'; style: string; at: number; piece: ResolvedCloth; tape: boolean; cargo: boolean; feet: number[]; under?: number[]; short?: boolean }
type Look = Pick<CreatorDoc, 'clothes' | 'paint' | 'shape' | 'flags' | 'parts'>;

/** An outfit's thigh pockets, hung as boxes: the tailored trousers have their own (trousers_net.py `cargo`). */
const isThighBox = (p: CreatorPart): boolean => p.shape === 'box' && /UpLeg$/.test(p.bone) && isOutfitPieceId(p.id);
/** Pure: the pieces of this look that a file can stand for. */
export function madeOf(doc: Look | null | undefined, sex: string | null | undefined, on = closetClothesOn()): MadePiece[] {
  const build = buildOf(sex); if (!on || !build || !doc?.clothes?.length || doc.flags.suit) return [];
  if (doc.paint.some((l) => l.surface !== 'skin' && l.type !== 'tattoo' && !l.hidden) || [doc.shape.body, doc.shape.girth ?? {}].some((s) => Object.values(s).some((v) => !!v))) return [];
  const all = doc.clothes.map((c, at) => ({ p: resolveCloth(c), at })), only = (kind: string) => { const q = all.filter((x) => x.p.kind === kind); return q.length === 1 ? q[0] : null; }, out: MadePiece[] = [];
  const add = (kind: MadePiece['kind'], style: string, q: { p: ResolvedCloth; at: number }, more: Pick<MadePiece, 'tape' | 'cargo' | 'feet' | 'under' | 'short'>): void => { if (MADE_CLOTHES[style]?.[build]) out.push({ kind, style, at: q.at, piece: trueColours(q.p), ...more }); };
  const top = only('top'), legs = only('bottom');
  if (top?.p.style === 'hoodie') { const p = top.p; if (p.sleeve === 'long' && (p.hem === 'hip' || p.hem === 'waist') && p.neck === 'crew' && p.hood === 'down' && p.open === 0 && (!p.colour2 || p.tone === 'trim' || p.tone === 'sleeves')) add('top', p.hem === 'waist' ? 'hoodie_waist' : 'hoodie', top, { tape: false, cargo: false, feet: [] }); }
  // the jacket goes over what is worn under it, so it may be the last of several tops. assumption: about half open is this one; zipped up or wide open is a cut of its own
  const tops = all.filter((x) => x.p.kind === 'top'), outer = tops[tops.length - 1], inner = tops.length > 1 && tops.slice(0, -1).some((x) => x.p.style === 'jacket' || x.p.style === 'hoodie');
  if (outer?.p.style === 'jacket' && !inner) { const p = outer.p; if (p.sleeve === 'long' && p.hem === 'hip' && p.neck === 'collar' && p.hood === 'none' && p.open >= 0.3 && p.open <= 0.7 && (!p.colour2 || p.tone === 'trim' || p.tone === 'sleeves')) add('top', 'jacket', outer, { tape: false, cargo: false, feet: [], under: tops.slice(0, -1).map((x) => x.at) }); }
  // assumption: a little flare (an outfit's 0.15 to 0.3) is this straight leg; more than that is a cut of its own
  if (legs?.p.style === 'pants') { const p = legs.p, boot = all.some((x) => x.p.kind === 'feet' && (x.p.shaft === 'mid' || x.p.shaft === 'knee')); if (p.leg === 'ankle' && p.rise === 'mid' && p.flare <= 0.35 && !boot && (!p.colour2 || p.tone === 'trim' || p.tone === 'stripe')) add('bottom', 'trousers', legs, { tape: !!p.colour2 && p.tone === 'stripe', cargo: (doc.parts ?? []).some(isThighBox), feet: all.filter((x) => x.p.kind === 'feet').map((x) => x.at) }); }
  // assumption: a low and an ankle-high shoe are both this one; boots, and anything higher, are cuts of their own
  const shoe = only('feet'); if (shoe?.p.style === 'shoes' && (shoe.p.shaft === 'low' || shoe.p.shaft === 'ankle')) add('feet', 'shoes_court', shoe, { tape: false, cargo: false, feet: [], short: legs?.p.style === 'pants' && legs.p.leg === 'ankle' });
  return out;
}
/** An outfit writes its colours into its pieces already converted (lib/outfits/wear.ts OUTFIT_TRUE_COLOUR); here a colour is the swatch the player saw. */
const trueColours = (p: ResolvedCloth): ResolvedCloth => (isOutfitPieceId(p.id) ? { ...p, colour: fromPipe(p.colour), colour2: p.colour2 && fromPipe(p.colour2) } : p);
/** The look without the parts a tailored garment has itself, once its file is here: what the code-built layers are made from. */
export function withoutTheirs(scene: Scene, doc: CreatorDoc | null, sex: string | null | undefined, tier: string): CreatorDoc | null {
  const m = clothesHere(scene) ? madeOf(doc, sex).find((q) => q.cargo) : null; return doc && m && pack(scene, m.style, buildOf(sex)!, tier === 'mobile').boxed ? { ...doc, parts: doc.parts.filter((p) => !isThighBox(p)) } : doc;
}
type RGB = [number, number, number];
const dim = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
/** What the file's own picture takes off a colour, seams and folds and all (the mean of the pictures, linear): given back, so a garment is its swatch in daylight. */
const PICTURE = 0.88;
/** The courts' picture is graded with contrast: measured in the daylight of the Lot Court, a mid grey cloth kept a fifth of its colour and slate a tenth, so slate came out
 *  black. Raising each of a cloth's three colours to this power undoes it, and the deeper hue that contrast brings with it: slate comes out twice as light, a mid grey half as light again,
 *  white as it is, and black still reads black. By eye, on six hoodies and trousers beside their swatches. */
const SEEN = 0.72;
const cloth = (hex: string): RGB => linearOf(hex).map((c) => Math.min(0.92, c ** SEEN / PICTURE)) as unknown as RGB;
/** Pure: each zone's colour, linear. The second colour goes where the player put it: on the ribs, the lining and the cords ('trim'), or on the sleeves. */
export function zoneColours(p: Pick<ResolvedCloth, 'colour' | 'colour2' | 'tone'>): RGB[] {
  const main = cloth(p.colour), two = p.colour2 ? cloth(p.colour2) : null, trim = two && p.tone === 'trim' ? two : null;
  // assumption: with one colour the ribs and the lining are a shade of it, and the cords are light on a dark hoodie and dark on a light one
  const light = main[0] * 0.21 + main[1] * 0.72 + main[2] * 0.07 > 0.35;
  return [main, two && p.tone === 'sleeves' ? two : main, trim ?? dim(main, 0.80), trim ? dim(trim, 0.85) : dim(main, 0.62), trim ?? (light ? dim(main, 0.35) : [0.62, 0.61, 0.58]), [0.34, 0.34, 0.35]];
}
/** Pure: the trousers' zones: the leg, the side tape, the waistband, the inside of the hems, the thigh pockets, the metal. */
export function legColours(p: Pick<ResolvedCloth, 'colour' | 'colour2' | 'tone'>): RGB[] { const main = cloth(p.colour), two = p.colour2 ? cloth(p.colour2) : null; return [main, two ?? main, two && p.tone === 'trim' ? two : dim(main, 0.92), dim(main, 0.6), main, [0.34, 0.34, 0.35]]; }
/** Pure: the shoe's zones: the upper; the sole and the heel's crescent (a shoe's second colour is its sole); the collar's lining; the outsole; laces and sock, in the lighter
 *  of the two colours; the metal. With one colour the sole is a shade of it, as the code-built shoe's is. */
export function shoeColours(p: Pick<ResolvedCloth, 'colour' | 'colour2'>): RGB[] { const main = cloth(p.colour), two = p.colour2 ? cloth(p.colour2) : dim(main, 0.62), lum = (c: RGB): number => c[0] * 0.21 + c[1] * 0.72 + c[2] * 0.07; return [main, two, dim(two, 0.55), dim(two, 0.7), lum(main) > lum(two) ? main : two, [0.34, 0.34, 0.35]]; }
/** Pure: the colour of every point, from how many points each zone has. */
export function colourPoints(zones: readonly number[], colours: readonly RGB[]): Float32Array {
  const out = new Float32Array(zones.reduce((a, b) => a + b, 0) * 4); let v = 0;
  zones.forEach((n, z) => { const c = colours[z] ?? colours[0]; for (let i = 0; i < n; i++, v++) { out[v * 4] = c[0]; out[v * 4 + 1] = c[1]; out[v * 4 + 2] = c[2]; out[v * 4 + 3] = 1; } }); return out;
}
/** Pure: the built clothes' triangles without the pieces `at` (a piece's points are coloured `at * 2` and `at * 2 + 1`, build.ts ClothGeo). */
export function withoutPieces(ind: ArrayLike<number>, colour: ArrayLike<number>, at: readonly number[]): number[] {
  const out: number[] = []; for (let t = 0; t + 2 < ind.length; t += 3) if (!at.some((a) => colour[ind[t]] >> 1 === a && colour[ind[t + 1]] >> 1 === a && colour[ind[t + 2]] >> 1 === a)) out.push(ind[t], ind[t + 1], ind[t + 2]); return out;
}

/** Pure: which points of a body at rest (metres, arms out) lie well inside the hoodie, 1 = never seen: from a hand's breadth inside the cuffs to above the hem (`low`),
 *  but for the throat in its neck opening, and nothing of the head. The code-built piece's own mask keeps skin beside every seam; under this one an elbow or a shoulder blade came through. */
export function insideHoodie(P: ArrayLike<number>, low = 1.0): Uint8Array {
  const out = new Uint8Array(P.length / 3);
  for (let v = 0; v < out.length; v++) { const x = Math.abs(P[v * 3]), y = P[v * 3 + 1], z = P[v * 3 + 2]; out[v] = Number(x < 0.625 && y > (x > 0.25 ? 1.2 : low) && y < (x > 0.12 ? 1.52 : 1.43) && !(y > 1.36 && Math.hypot(x, z + 0.02) < 0.135)); }
  return out;
}
/** Pure: the same for the open jacket: the hoodie's, but for the strip its two fronts leave open and a hand's breadth beside it; and up to its collar, which stands closer to the neck than a hood. */
export function insideJacket(P: ArrayLike<number>): Uint8Array {
  const out = insideHoodie(P); for (let v = 0; v < out.length; v++) { const x = Math.abs(P[v * 3]), y = P[v * 3 + 1], z = P[v * 3 + 2]; if (z > 0 && x < 0.095) out[v] = 0; else if (y > 1.36 && y < 1.48 && x < 0.3 && Math.hypot(x, z + 0.02) > 0.105) out[v] = 1; } return out;
}
/** Pure: the built clothes' triangles without what a jacket covers whole of the tops `at` under it: their sleeves, back and sides, all but the strip between its fronts, the neck and
 *  the hem. A tee's shoulder is as wide as the jacket's, and came through it. Of the pieces `tucked` into tailored trousers nothing is drawn below their waist either. `P`: the built mesh at rest. */
export function withoutCovered(ind: ArrayLike<number>, colour: ArrayLike<number>, P: ArrayLike<number>, at: readonly number[], tucked: readonly number[] = []): number[] {
  const in_ = (v: number): boolean => { const x = Math.abs(P[v * 3]), y = P[v * 3 + 1], z = P[v * 3 + 2]; return (tucked.includes(colour[v] >> 1) && y < TUCK) || at.includes(colour[v] >> 1) && y > 0.975 && x < 0.64 && !(z > 0 && x < 0.062) && !(y > 1.40 && Math.hypot(x, z + 0.02) < 0.085); };
  const out: number[] = []; for (let t = 0; t + 2 < ind.length; t += 3) if (!(in_(ind[t]) && in_(ind[t + 1]) && in_(ind[t + 2]))) out.push(ind[t], ind[t + 1], ind[t + 2]); return out;
}
/** How far a top worn under a jacket is drawn in where the jacket lies over it, metres. assumption: by eye; a tee's own ease is about a centimetre. */
const SUNK = 0.009;
/** Pure: the built points at rest with the tops `at` drawn in towards the skin (along the normals `N`) everywhere but in the strip between a jacket's fronts, whose edges they came through. */
export function sunkUnder(P: ArrayLike<number>, N: ArrayLike<number>, colour: ArrayLike<number>, at: readonly number[]): Float32Array {
  const out = Float32Array.from(P); for (let v = 0; v * 3 < out.length; v++) { if (!at.includes(colour[v] >> 1)) continue; const f = P[v * 3 + 2] > 0 ? Math.min(1, Math.max(0, (Math.abs(P[v * 3]) - 0.024) / 0.016)) : 1; for (let k = 0; k < 3; k++) out[v * 3 + k] -= N[v * 3 + k] * SUNK * f; } return out;
}
/** Pure: the same for the trousers: from a hand's breadth inside the hems to inside the waistband. */
export function insideTrousers(P: ArrayLike<number>): Uint8Array { const out = new Uint8Array(P.length / 3); for (let v = 0; v < out.length; v++) out[v] = Number(Math.abs(P[v * 3]) < 0.27 && P[v * 3 + 1] > 0.16 && P[v * 3 + 1] < 1.012); return out; }
/** Pure: the same for the shoe and its sock: the foot and the ankle, to the sock's top (0.226). Lower, and the skin's long triangles under the kit's own sock stay and cut through the ankle. */
export function insideShoes(P: ArrayLike<number>): Uint8Array { const out = new Uint8Array(P.length / 3); for (let v = 0; v < out.length; v++) out[v] = Number(Math.abs(P[v * 3]) < 0.27 && P[v * 3 + 1] < 0.225); return out; }
const INSIDE: Readonly<Record<string, (P: ArrayLike<number>) => Uint8Array>> = { hoodie: insideHoodie, hoodie_waist: (P) => insideHoodie(P, 1.135), trousers: insideTrousers, jacket: insideJacket, shoes_court: insideShoes };
const covers = new WeakMap<Mesh, Map<string, Uint8Array>>();
/** The skin a body's tailored garments cover for certain, or null when it wears none. `skin`: the body as one skin (finishedRef). */
export function underMade(root: TransformNode, skin: Mesh): Uint8Array | null {
  const on = [...(states.get(root)?.hung.values() ?? [])].filter(worn).map((h) => h.style).sort(); if (!on.length) return null;
  let of = covers.get(skin); if (!of) covers.set(skin, of = new Map()); const key = on.join(); let c = of.get(key);
  if (!c) { const P = skin.getVerticesData(VertexBuffer.PositionKind) ?? [], each = on.map((k) => INSIDE[k](P)); c = each[0].map((v, i) => (each.some((e) => e[i]) ? 1 : v)); of.set(key, c); }
  return c;
}
/** Which tailored garments a body wears now (part of the key what shows is cut by). */
export const madeKey = (root: TransformNode): string => [...(states.get(root)?.hung.values() ?? [])].filter(worn).map((h) => h.style).sort().join();

interface Pack { done: Promise<void>; boxed: AssetContainer | null; ready: boolean }
const packs = new WeakMap<Scene, Map<string, Pack>>();
function pack(scene: Scene, style: string, build: Build, phone: boolean): Pack {
  let map = packs.get(scene);
  if (!map) { const m = new Map<string, Pack>(); map = m; packs.set(scene, m); scene.onDisposeObservable.addOnce(() => { for (const p of m.values()) void p.done.then(() => { try { p.boxed?.dispose(); } catch { /* lost context */ } }); m.clear(); }); }
  const url = MADE_CLOTHES[style][build]![phone ? 'phone' : 'url']; let p = map.get(url);
  if (!p) {
    const made: Pack = { done: Promise.resolve(), boxed: null, ready: false }; map.set(url, made); p = made;
    made.done = SceneLoader.LoadAssetContainerAsync('', url, scene).then((b) => { made.boxed = b; }, (e: unknown) => { console.warn(`[FEL-CLOTHES] ${style} did not load, the code-built one stands in: ${String((e as Error)?.message ?? e).slice(0, 120)}`); }).then(() => { made.ready = true; });
  }
  return p;
}
/** The two bodies the files are draped on. Anyone else (the owner's scan) keeps the code-built clothes, which are cut from whoever wears them. */
export const buildOf = (body: string | null | undefined): Build | null => (body === 'kit-female' ? 'her' : body === 'kit-male' || !body ? 'him' : null);
/** Fetch what this look needs, so the body is dressed in one go (a spawn waits for it; without it the clothes would change under a player). */
export async function bringClothes(scene: Scene, doc: CreatorDoc | null | undefined, sex: string | null | undefined, tier: string): Promise<void> { const b = clothesHere(scene) ? buildOf(sex) : null; if (b) await Promise.all(madeOf(doc, sex).map((m) => pack(scene, m.style, b, tier === 'mobile').done)); }

interface Body { root: TransformNode; meshes: readonly AbstractMesh[]; skeleton: Skeleton }
interface Hung { style: string; mesh: Mesh; mat: PBRMaterial; zones: number[]; rest: Float32Array; fit: string; colours: string; whole: Uint32Array; parts: Partial<Record<'tape' | 'cargo', [number, number]>>; drawn: string }
interface State { hung: Map<MadePiece['kind'], Hung>; asked: string; cut: Mesh | null; cutKey: string }
const states = new WeakMap<TransformNode, State>();
const worn = (h: Hung): boolean => !h.mesh.isDisposed() && h.mesh.isEnabled(false);
/** The tailored top (or bottom) on this body now, if there is one. */
export const madeOn = (root: TransformNode, kind: MadePiece['kind'] = 'top'): Mesh | null => { const h = states.get(root)?.hung.get(kind); return h && worn(h) ? h.mesh : null; };

/** Above this height (metres, at rest) the trousers lie under the long hoodie in every pose, and are not drawn: a deep bend folds the waistband past it. Under a T-shirt
 *  they are drawn whole: its hem rides up over the belly. */
const TUCK = 0.985;
/** Above this height a sock under long trousers is not drawn: its top came through the shin in a crouch. */
const SOCK = 0.155;
/** Pure: the triangles drawn: the garment, the tape and the pockets only for a look that has them, and nothing that is tucked under a top. */
export function drawnOf(whole: ArrayLike<number>, P: ArrayLike<number>, parts: Hung['parts'], want: { tape: boolean; cargo: boolean; tuck: boolean }, above = TUCK): number[] {
  const out: number[] = [], leave = (['tape', 'cargo'] as const).filter((k) => !want[k]).map((k) => parts[k]).filter((q): q is [number, number] => !!q);
  for (let t = 0; t * 3 + 2 < whole.length; t++) { if (leave.some(([a, n]) => t >= a && t < a + n)) continue; const q = [whole[t * 3], whole[t * 3 + 1], whole[t * 3 + 2]]; if (want.tuck && q.every((v) => P[v * 3 + 1] > above)) continue; out.push(...q); }
  return out;
}

/** Put the garments on in place of their code-built pieces, or take them off (none). Called on every dressing, after the code-built clothes (creatorLook): the same
 *  look changes nothing. A file still on its way calls `then` when it is there. */
export function wearMade(body: Body, asked: readonly MadePiece[], sex: string | null | undefined, scene: Scene, tier: string, then: () => void): void {
  const { root } = body, build = buildOf(sex), want = build && clothesHere(scene) ? asked : []; let st = states.get(root); if (!want.length && !st) return;
  if (!st) { st = { hung: new Map(), asked: '', cut: null, cutKey: '' }; states.set(root, st); root.onDisposeObservable.addOnce(() => states.delete(root)); }
  const me = st, sig = want.map((m) => m.style).join(); st.asked = sig; const on: MadePiece[] = [];
  for (const m of want) {
    const p = pack(scene, m.style, build!, tier === 'mobile');
    if (!p.ready) { void p.done.then(() => { if (p.boxed && me.asked === sig && !root.isDisposed()) then(); }); continue; }
    if (!p.boxed) continue;
    let h = st.hung.get(m.kind); if (h?.style !== m.style || h.mesh.isDisposed()) { h?.mesh.dispose(false, false); st.hung.delete(m.kind); const made = hang(body, m.style, p.boxed, scene, tier); if (!made) continue; st.hung.set(m.kind, h = made); }
    h.mesh.setEnabled(true); h.mesh.isVisible = true; on.push(m); colour(h, m); const tuck = m.kind === 'feet' ? !!m.short : m.kind === 'bottom' && on.some((q) => q.style === 'hoodie'), drawn = `${m.tape}|${m.cargo}|${tuck}`;
    if (h.drawn !== drawn) { h.mesh.setIndices(drawnOf(h.whole, h.rest, h.parts, { tape: m.tape, cargo: m.cargo, tuck }, m.kind === 'feet' ? SOCK : TUCK), null, true); h.drawn = drawn; }
  }
  for (const [kind, h] of st.hung) if (!on.some((m) => m.kind === kind)) h.mesh.setEnabled(false);
  // the pieces they stand for are made and hide what is under them, and are not drawn (taken off: the built mesh is a new one, or gone); a built bottom that
  // stands out further than a tailored top's hem pushes the hem out
  const built = clothPartsOf(root); if (!built) { st.cut = null; st.cutKey = ''; return; }
  const ats = on.map((m) => m.at), cutKey = `${built.key}|${ats.join()}`; if (st.cut === built.mesh ? st.cutKey === cutKey : !ats.length) return;
  const less = ats.length ? withoutPieces(built.geo.ind, built.geo.colour, ats) : Array.from(built.geo.ind), hid = on.flatMap((m) => m.under ?? []), keep = hid.length ? withoutCovered(less, built.geo.colour, built.mesh.getVerticesData(VertexBuffer.PositionKind)!, hid, hid.filter((q) => on.some((m) => m.kind === 'bottom' && m.at > q))) : less; built.mesh.setIndices(keep, null, true); let base = rests.get(built.mesh); if (hid.length || base) { if (!base) rests.set(built.mesh, base = Float32Array.from(built.mesh.getVerticesData(VertexBuffer.PositionKind)!)); built.mesh.setVerticesData(VertexBuffer.PositionKind, hid.length ? sunkUnder(base, built.geo.N, built.geo.colour, hid) : base, false); } built.mesh.isVisible = keep.length > 0; st.cut = built.mesh; st.cutKey = cutKey;
  // a later piece is worn over an earlier one, as the code-built layers are: a garment clears the built pieces under it (and trousers any shoe), and a built top
  // picked after the trousers is let out over them
  const of = (test: (at: number) => boolean): number[] => [...new Set(keep.filter((v) => test(built.geo.colour[v] >> 1)))];
  for (const m of on) {
    if (m.kind === 'feet') continue;   // (a shoe keeps its shape: what is worn over it makes room)
    const h = st.hung.get(m.kind)!, under = of((at) => at < m.at || m.feet.includes(at)), fit = under.length ? cutKey : ''; if (fit === h.fit) continue;
    h.mesh.setVerticesData(VertexBuffer.PositionKind, under.length ? letOut(h.rest, h.whole, take(built.mesh.getVerticesData(VertexBuffer.PositionKind)!, under), take(built.geo.N, under), 0.004) : h.rest, false); h.fit = fit;
  }
  const legs = on.find((m) => m.kind === 'bottom'), over = legs ? of((at) => at > legs.at && !legs.feet.includes(at)) : [], h = legs && st.hung.get('bottom'); if (!h || !over.length) return;
  const at = built.mesh.getVerticesData(VertexBuffer.PositionKind)!, back = new Map(over.map((v, i) => [v, i])), F = keep.filter((_, i) => { const t = i - (i % 3); return back.has(keep[t]) && back.has(keep[t + 1]) && back.has(keep[t + 2]); }).map((v) => back.get(v)!);
  const G = letOut(take(at, over), F, h.mesh.getVerticesData(VertexBuffer.PositionKind)!, h.mesh.getVerticesData(VertexBuffer.NormalKind)!, 0.003), P = Float32Array.from(at); over.forEach((v, i) => { for (let k = 0; k < 3; k++) P[v * 3 + k] = G[i * 3 + k]; });
  built.mesh.setVerticesData(VertexBuffer.PositionKind, P, false);
}
/** A built mesh's points as they were made, once a jacket has drawn some of them in. */
const rests = new WeakMap<Mesh, Float32Array>();
const take = (A: ArrayLike<number>, ids: readonly number[]): Float32Array => { const out = new Float32Array(ids.length * 3); ids.forEach((v, i) => { for (let k = 0; k < 3; k++) out[i * 3 + k] = A[v * 3 + k]; }); return out; };
function colour(h: Hung, m: MadePiece): void {
  const key = JSON.stringify([m.piece.colour, m.piece.colour2, m.piece.tone]); if (key === h.colours) return;
  const c = m.kind === 'top' ? zoneColours(m.piece) : m.kind === 'feet' ? shoeColours(m.piece) : legColours(m.piece); h.mesh.setVerticesData(VertexBuffer.ColorKind, colourPoints(h.zones, c), true, 4); h.mesh.useVertexColors = true; h.mesh.hasVertexAlpha = false; h.mat.emissiveColor = new Color3(c[0][0] * 0.06, c[0][1] * 0.06, c[0][2] * 0.06); h.colours = key;
}
function hang(body: Body, style: string, boxed: AssetContainer, scene: Scene, tier: string): Hung | null {
  // the game names a spawned body's parts with its own number (`Body_c12`), and on a computer the face is a part before it
  const like = body.meshes.find((m): m is Mesh => m instanceof Mesh && /^(Clone of )?Body(_c\d+)?$/.test(m.name) && m.skeleton === body.skeleton) ?? body.meshes.find((m): m is Mesh => m instanceof Mesh && m.skeleton === body.skeleton && /^skin(?!\.face)/i.test(m.material?.name ?? '')); if (!like) return null;
  const inst = boxed.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), mesh = inst.rootNodes.flatMap((r) => r.getChildMeshes()).find((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0), own = inst.skeletons[0] ?? mesh?.skeleton;
  const clear = (): void => { for (const r of inst.rootNodes) r.dispose(); for (const s of inst.skeletons) s.dispose(); for (const g of inst.animationGroups) g.dispose(); };
  const names = new Set(body.skeleton.bones.map((b) => b.name)), note = ((mesh?.material?.metadata as { gltf?: { extras?: { felCloth?: { zones: number[]; side: number; parts?: Hung['parts'] } } } } | null)?.gltf?.extras?.felCloth) ?? null;
  if (!mesh || !own || !note || !(mesh.material instanceof PBRMaterial) || own.bones.some((b) => !names.has(b.name))) { clear(); console.warn(`[FEL-CLOTHES] ${style} does not fit this body's joints`); return null; }
  mesh.makeGeometryUnique(); if (!own.bones.every((b, i) => body.skeleton.bones[i].name === b.name)) remapJoints(mesh, own, body.skeleton);
  mesh.skeleton = body.skeleton; mesh.parent = like.parent; mesh.position.copyFrom(like.position); mesh.rotationQuaternion = like.rotationQuaternion?.clone() ?? null; mesh.rotation.copyFrom(like.rotation); mesh.scaling.copyFrom(like.scaling);
  mesh.isPickable = false; mesh.checkCollisions = false; mesh.receiveShadows = like.receiveShadows; mesh.layerMask = like.layerMask; mesh.renderingGroupId = like.renderingGroupId; mesh.name = `Cloth_${style}_${body.root.name}`; mesh.metadata = { ...(mesh.metadata ?? {}), felCloth: true, felMadeCloth: style };
  clear(); ownMaterials(body.root, [mesh]); const mat = mesh.material as PBRMaterial, folds = mat.ambientTexture;
  mat.ambientTexture = null; mat.metadata = { ...(mat.metadata ?? {}), felCreatorCloth: true }; mat.backFaceCulling = false; mat.twoSidedLighting = true; mat.emissiveTexture = mat.albedoTexture;   // (the clothes' own 6 %, as the kit has)
  finishHeroOne([mesh], scene, tier);
  // the folds that come with raised arms and with a crouch, and the knit close up: computers only (clothFolds.ts); the file carries them where a shade would be
  if (tier !== 'mobile' && folds) { folds.gammaSpace = false; foldsOn(mat, style === 'trousers' ? 'joggers' : 'tee', note.side, folds); }
  for (const l of scene.lights) { const list = l.getShadowGenerator?.()?.getShadowMap()?.renderList; if (list?.includes(like) && !list.includes(mesh)) list.push(mesh); }
  return { style, mesh, mat, zones: note.zones, rest: Float32Array.from(mesh.getVerticesData(VertexBuffer.PositionKind)!), fit: '', colours: '', whole: Uint32Array.from(mesh.getIndices()!), parts: note.parts ?? {}, drawn: '' };
}
