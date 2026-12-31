// HERO-CLOSET (lane/hero-closet, 2026-12-24) — puts a player's look on the finished body (who wears it: heroOneWho.ts). Everything is found
// by part and material NAME, and what a file knows about its own maps can ride in the file (`felDress`), so a better body drops in as a file.
//   skin / skin.*          the player's skin tone
//   eyes                   their eye colour
//   Hair_<cut> / hair.<x>  the body's own cut, in their hair colour; another style is code-built on this head and the own cut goes
//   jersey.* shorts.* shoes.*   their colours, number and name
// Called once at the spawn, before the first frame. Calling it again with another look is safe (the probe does).

import { Color3, DynamicTexture, Mesh, PBRMaterial, RawTexture, Texture } from '@babylonjs/core';
import type { AbstractMesh, BaseTexture, Scene, Skeleton, TransformNode, Vector3 } from '@babylonjs/core';
import { madeKey, madeOf, underMade, wearMade, withoutTheirs } from './finishedClothes';   // lane/closet-clothes
import { clothKitSlots } from '../../creator/look/clothes';
import { hiddenParts } from '../../creator/look/doc';
import { hairCover, resolveHair } from '../../creator/look/hair';
import { effectivePalette } from '../../creator/look/palette';
import { defaultFace } from '../../closet/wearable-catalog';
import { eyeParams } from '../creator/eyes/eyeTexture';
import { applyEyes, ownEyes } from '../creator/eyes/renderEyes';
import { clearHair, hairMeshesOf, scalpGrain, scalpInk, beardInk, syncHair, type HairSummary } from '../creator/hair/renderHair';
import { headFieldOf } from '../creator/hair/headField';
import { SCALP_PX, scalpPicture } from '../creator/hair/scalpPaint';
import { BROW_PLACE, BROW_STYLES, PHONE_FACE } from './finishedBrows';
import { accentChosen, canFor, colourChosen, ownsCut, type HeroCan } from './heroOneWho';
import { keepsTodaysSkin, skinOwnFinished, skinTrueOn } from './skinTrue';   // lane/skin-true (ui.skinTrue)
import { applySkinForm } from './skinForm';   // lane/skin-true (ui.skinForm)
import { clothAlbedo, linearOf, MAX_ZONES, NAME_WIDE, numberRect, paintOf, PANEL_SHADE, panelOn, printTexture, SCALP_SHADE, skinAlbedo, skinContrast, eyeWhite, trimOn, trimOnDyed, widen, type HeroPaintPlugin, type HeroSheet, type HeroZone, type Rect, type RGB } from './heroOnePaint';
import { underHijab, wearOnSkin } from './finishedAcc';
import { applyProportions, dressPackTop, type PlayerIdentity } from './playerIdentity';
import { applyCreatorLayers } from './creatorLook';
import { applyFaceMorphs, resolveFaceWeightMap } from './faceMorphs';
import { shapeAmounts } from '../../creator/look/faces';
import { KIT_PACKS } from './kit';
import { packOn, wearPack } from './finishedPack';
import { asOver, finishedRef, type FinishedRef, hideOn, paintPages, shapedRef, wholeIndices, type KitPart } from './finishedRef';
import { playContextOf, playScales } from './playFrame';
import { finishedPaintOf, type PaintOver } from '../creator/paint/renderPaint';
import { ATOMS, type Atom } from '../creator/paint/bodyChart';

/** hero-one's own sheets (scripts/avatar/hero-one/build.py: WHITE, INK, TEAL; the places measured off its two files, 2026-12-24). A file that
 *  carries `extras.felDress` on a material says its own. */
const KEYS = { main: [0.76, 0.77, 0.78], panel: [0.030, 0.036, 0.050], trim: [0.010, 0.40, 0.46] } as const;
const SKIN_MEAN = [0.26, 0.120, 0.079] as const, HAIR_MEAN = [0.0122, 0.0089, 0.0073] as const, IRIS = [0.085, 0.031, 0.011] as const;
export const HERO_ONE_SHEETS: Readonly<Record<string, HeroSheet>> = {
  skin: { skin: SKIN_MEAN }, 'skin.face': { skin: SKIN_MEAN }, eyes: { iris: IRIS }, 'hair.twists': { hair: HAIR_MEAN },
  'jersey.hero_one': { keys: KEYS, zones: [{ part: 'tops', rect: null }], print: { front: [0.1772, 0.2290, 0.2368, 0.3242], back: [0.1709, 0.6816, 0.2622, 0.8281], name: [0.1802, 0.6084, 0.2529, 0.6475] } },
  'shorts.hero_one': { keys: KEYS, zones: [{ part: 'shorts', rect: null }] },
  // the sock, the midsole and the tongue under .335 stay white: the player's colour is the shoe's upper
  'shoes.hero_one': { keys: KEYS, zones: [{ part: 'shoes', rect: [0, 0, 1, 0.335] }, { part: 'soles', rect: null }] },
};
/** The phone wears one mesh on one sheet: the cloth at its left, the shoes and the hair down its right side. */
export const HERO_ONE_PHONE_SHEET: HeroSheet = {
  keys: KEYS, hair: HAIR_MEAN,
  zones: [{ part: 'hair', rect: [0.71875, 0.2829, 1, 0.6] }, { part: 'shoes', rect: [0.71875, 0, 1, 0.0953] }, { part: 'soles', rect: [0.71875, 0.0953, 1, 0.2829] }, { part: 'tops', rect: [0, 0, 0.305, 0.72] }, { part: 'shorts', rect: null }],
  print: { front: [0.1274, 0.1646, 0.1704, 0.2329], back: [0.1230, 0.4897, 0.1885, 0.5952], name: [0.1294, 0.4375, 0.1816, 0.4653] },
};
export const sheetOf = (mat: PBRMaterial, phone: boolean): HeroSheet | null => {
  const own = (mat.metadata as { gltf?: { extras?: { felDress?: HeroSheet } } } | null)?.gltf?.extras?.felDress; if (own) return own;
  return phone && mat.name === 'jersey.hero_one' ? HERO_ONE_PHONE_SHEET : HERO_ONE_SHEETS[mat.name] ?? null;
};

export interface DressedHero { hair: string; skin: number; cloth: number }
interface Body { root: TransformNode; skeleton: Skeleton; meshes: AbstractMesh[] }

const FULL: Rect = [0, 0, 1, 1];
const isSkin = (m: AbstractMesh): boolean => (m.material?.name ?? '').toLowerCase().startsWith('skin');
const isWorn = (m: AbstractMesh): boolean => /^(jersey|shorts|shoes)/.test((m.material?.name ?? '').toLowerCase());
/** The file's own cut: a part of its own, or (hero-one's first phone file) a place on the one worn sheet. */
const isOwnCut = (m: AbstractMesh): boolean => /^hair\.(?!brows)/.test((m.material?.name ?? '').toLowerCase()) || (/^(Clone of )?Hair_(?!lashes)/.test(m.name) && !/^hair\.brows/.test((m.material?.name ?? '').toLowerCase()));
/** What goes with a hidden head: the eyes, the lashes and the inside of the mouth. */
const HEAD_PARTS = /^(Clone of )?(eyes|mouth|Hair_lashes)/;

const HEX = (v: string | undefined, d: string): string => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
/** What a dressed body wears that is dear to make again: a preview dresses it on every edit, and only what changed is rebuilt. */
interface Worn { printKey: string; print: ReturnType<typeof printTexture>; hairKey: string; hair: string; size: Vector3; again: () => void; top: AbstractMesh[]; /** the hair painted on the scalp */ line?: RawTexture | null }
const worn = new WeakMap<TransformNode, Worn>();
/** Does this body stand in a player's look (as opposed to as made)? */
export const isDressed = (root: TransformNode): boolean => worn.has(root);

/** The hair painted on the scalp under the cut: in the modelled hair's own colour, thinning at the nape. */
function scalpOn(p: HeroPaintPlugin, sheet: HeroSheet, meshes: readonly AbstractMesh[], phone: boolean): void {
  let hair: RGB = HAIR_MEAN; for (const m of meshes) { const s = m.material instanceof PBRMaterial ? sheetOf(m.material, phone) : null; if (s?.hair) hair = s.hair; }
  if (sheet.clean?.rect) p.cleanRect.set(...sheet.clean.rect);
  p.scalp.set(hair[0] * SCALP_SHADE, hair[1] * SCALP_SHADE, hair[2] * SCALP_SHADE, !sheet.clean ? 0 : meshes.some((m) => /coils/.test(`${m.name} ${m.material?.name}`)) ? 2 : 1);   // (2: the cut hangs over it with a hem)
}
/** A finished body worn as it was made (a guest): nothing on it changes but that painted hair, which the light rig's glow turned into a pale slab. */
export function scalpAsMade(meshes: readonly AbstractMesh[], tier: string): number {
  let n = 0; const seen = new Set<PBRMaterial>();
  for (const m of meshes) {
    const mat = m.material; if (!(mat instanceof PBRMaterial) || seen.has(mat) || !mat.name.toLowerCase().startsWith('skin')) continue; seen.add(mat);
    const sheet = sheetOf(mat, tier === 'mobile'), p = sheet?.skin ? paintOf(mat) : null; if (!p || !sheet?.skin) continue;
    p.mean = sheet.skin; p.contrast = 0; scalpOn(p, sheet, meshes, tier === 'mobile'); p.kind = 'skin'; n++;
  }
  return n;
}

/** A white sock, in linear light. */
const SOCK: RGB = [0.82, 0.82, 0.8];
/** Dress it. The materials must be this body's own copies (mirrorLook.ownMaterials) and the finishing pass already run. */
export function dressHeroOne(body: Body, id: PlayerIdentity, scene: Scene, tier: string, can: HeroCan = canFor(id.body as never)): DressedHero {
  const phone = tier === 'mobile', out: DressedHero = { hair: 'own', skin: 0, cloth: 0 }, f = id.face;
  const tone = linearOf(HEX(f.skinTone, defaultFace().skinTone)), colours = effectivePalette(id.palette, id.creator?.colours);
  const cloth = (hex: string): [number, number, number] => clothAlbedo(linearOf(hex)), part = { tops: cloth(colours.jersey), shorts: cloth(colours.shorts), shoes: cloth(colours.shoes), hair: linearOf(HEX(f.hairColor, defaultFace().hairColor)) };
  let w = worn.get(body.root); if (!w) { w = { printKey: '', print: null, hairKey: '', hair: 'own', size: body.root.scaling.clone(), again: () => undefined, top: [] }; worn.set(body.root, w); body.root.onDisposeObservable.addOnce(() => { worn.get(body.root)?.print?.dispose(); worn.get(body.root)?.line?.dispose(); worn.delete(body.root); }); }
  // special eyes are drawn (creator/eyes: these files' eyeballs are laid out as the kit's are); without any, the eyes it came with take the colour
  const special = Object.keys(id.creator?.eyes ?? {}).length > 0; if (!special) ownEyes(body);
  // a colour nobody picked stays as the kit was made: whoever only changed his skin or his hair keeps the clothes he had
  const pick = { tops: colourChosen(id, 'tops', colours), shorts: colourChosen(id, 'shorts', colours), shoes: colourChosen(id, 'shoes', colours) }, accent = accentChosen(id, colours), numbered = !!id.jersey, plain = (id as { plain?: true }).plain === true;   // an account's number is 0 until it picks one, and its Closet says so
  // the hair every account starts with is the made one: its own black stays, not a flatter copy
  const madeHair = HEX(f.hairColor, defaultFace().hairColor).toUpperCase() === defaultFace().hairColor, seen = new Set<PBRMaterial>();
  let madeShirt: RGB | null = null;   // the shirt's own colour, where the kit is dyed (`sat`)
  for (const m of body.meshes) { const s = m.material instanceof PBRMaterial ? sheetOf(m.material, phone) : null; if (s?.keys && s.zones?.some((z) => z.part === 'tops' && z.sat === 'main')) madeShirt = s.keys.main; }
  for (const m of body.meshes) {
    const mat = m.material; if (!(mat instanceof PBRMaterial) || seen.has(mat)) continue; seen.add(mat);
    const sheet = sheetOf(mat, phone), name = mat.name.toLowerCase(); if (!sheet) continue;
    if (sheet.skin && name.startsWith('skin')) {
      const p = paintOf(mat); if (!p) continue; p.mean = sheet.skin; p.tone = 'signature' in id ? tone : skinTrueOn(scene) && !keepsTodaysSkin(body.root) ? skinOwnFinished(tone) : skinAlbedo(tone); if (!keepsTodaysSkin(body.root)) applySkinForm(mat, Color3.FromHexString(HEX(f.skinTone, defaultFace().skinTone)), scene); p.contrast = skinContrast(tone); scalpOn(p, sheet, body.meshes, phone); p.kind = 'skin'; out.skin++;   // (an opponent wears the skin the roster names, as it is: rivalsOne.ts)
      const b = BROW_STYLES[f.brows]; p.brow = b && (phone || name.startsWith('skin.face')) ? { place: BROW_PLACE[can.sex === 'kit-female' ? 'kit-female' : 'kit-male'], style: b, size: phone ? PHONE_FACE : [1, 1] } : null;
    } else if (sheet.iris && name.startsWith('eyes')) {
      const p = paintOf(mat), white = eyeWhite(tone), own = f.eyeColor.toUpperCase() === defaultFace().eyeColor; if (!p) continue;
      p.keyTrim = sheet.iris; p.trim = linearOf(f.eyeColor); p.tone = own ? [0, 0, 0] : [1, 1, 1]; p.contrast = white; p.kind = 'eyes';
    } else if (sheet.keys || sheet.hair) {
      const p = paintOf(mat); if (!p) continue;
      const zones: readonly HeroZone[] = sheet.zones ?? [{ part: 'hair', rect: null }];
      // the painter reads a saturated colour and a near white one off the cloth: which is the garment's own differs from file to file (HeroZone.sat)
      const dyed = zones.some((z) => z.sat === 'main'), pale = (dyed ? sheet.keys?.trim : sheet.keys?.main) ?? KEYS.main;
      if (sheet.keys) { p.keyMain = pale; p.keyPanel = sheet.keys.panel; p.keyTrim = dyed ? sheet.keys.main : sheet.keys.trim; }
      if (sheet.hair) p.mean = sheet.hair;
      const any = pick.tops || pick.shorts || (pick.shoes && !('signature' in id)), top = sheet.keys?.main ?? KEYS.main;
      const line = any || accent ? trimOn(cloth(colours.accent), panelOn(pick.tops ? part.tops : top), pick.tops ? part.tops : top) : sheet.keys?.trim ?? KEYS.trim;
      // a dyed kit's side panels stay its own near black under any colour; its trim is the accent once one is picked, else the white it was made with,
      // and the shoes carry the shirt's colour, as they were made to
      const inked = sheet.keys?.panel ?? KEYS.panel, shirt = pick.tops ? part.tops : madeShirt ?? top, bright = accent ? cloth(colours.accent) : pale;
      // (where only near black reads on the cloth, the panels and the letters' edge are a shade of the cloth: black in black closed the letters up)
      const dark = (z: HeroZone, c: RGB): boolean => dyed && z.sat === 'main' && trimFor(z, c) === inked;
      const trimFor = (z: HeroZone, c: RGB): RGB => (madeShirt && (z.part === 'shoes' || z.part === 'soles') ? trimOnDyed(accent ? cloth(colours.accent) : shirt, z.part === 'soles' ? pale : c, pale, inked) : dyed ? trimOnDyed(bright, c, pale, inked) : line);
      p.parts = zones.map((z) => z.part);
      for (let i = 0; i < MAX_ZONES; i++) {
        const z = zones[i]; if (!z) { p.rects[i].set(2, 2, 2, 2); continue; }
        // (an opponent in dark shoes: his kit's pale colour is his letters' yellow, and socks and laces are white)
        const own_ = 'signature' in id && pick.shoes && (z.part === 'soles' || z.part === 'shoes'), r = z.rect ?? FULL, made = own_ ? SOCK : z.sat === 'main' ? top : pale, own = z.part === 'hair' ? false : !pick[z.part === 'soles' ? 'shoes' : z.part];
        const c = z.part === 'soles' || own ? made : part[z.part], b = own ? (sheet.keys?.panel ?? KEYS.panel) : panelOn(z.part === 'soles' ? part.shoes : c);
        // the sole and the sock keep their white; what is painted dark on them takes the shoe's own colour, so the pair is one shoe
        const pn = z.part === 'soles' && !own ? part.shoes : dark(z, c) ? ([c[0] * PANEL_SHADE, c[1] * PANEL_SHADE, c[2] * PANEL_SHADE] as RGB) : dyed && z.sat === 'main' ? inked : b, asMade = own && !any && !accent && !(z.part === 'tops' && numbered);
        p.rects[i].set(r[0], r[1], r[2], r[3]); p.mains[i].set(c[0], c[1], c[2], z.part === 'hair' ? (madeHair ? 2 : 1) : asMade ? 2 : 0); p.panels[i].set(pn[0], pn[1], pn[2], z.sat !== 'main' ? 0 : 'signature' in id && z.part === 'tops' ? 2 : 1);   // (2: an opponent's shirt, plain on its inside)
        // an opponent's shirt in the courts' colour (rivalsOne.ts `court`): the file's own cloth, folds and letters, with only the cloth's hue moved
        const court = (id as { shirt?: string }).shirt; if (court && asMade && z.part === 'tops' && z.sat === 'main') { const to = linearOf(court); p.mains[i].set(to[0] / Math.max(top[0], 1e-3), to[1] / Math.max(top[1], 1e-3), to[2] / Math.max(top[2], 1e-3), 3); }
        if (plain && z.sat === 'main') p.panels[i].set(c[0], c[1], c[2], p.panels[i].w);   // (the shadow rival's: one colour all over, so its letters are not seen)
        const tr = plain && z.sat === 'main' ? c : own_ ? (z.part === 'soles' ? part.shoes : SOCK) : trimFor(z, c); p.trims[i].set(tr[0], tr[1], tr[2], z.sat === 'main' ? 1 : 0);
      }
      if (sheet.print) {
        const j = id.jersey ?? { number: 0, name: '' }, key = `${j.number}|${j.name}`;
        if (key !== w.printKey) { w.print?.dispose(); w.print = printTexture(scene, j); w.printKey = key; }
        const t = w.print; p.print = t;
        const rs = t && !plain ? [numberRect(sheet.print.front), numberRect(sheet.print.back), j.name ? widen(sheet.print.name, NAME_WIDE) : null] : [];
        p.printRects.forEach((q, i) => { const r = rs[i]; if (r) q.set(r[0], r[1], r[2], r[3]); else q.set(0, 0, 0, 0); });
      }
      // the clothes' own 6 % floor: in the player's colours from the shader now, not the file's (heroOne.ts HERO_ONE_OWN)
      if (mat.emissiveTexture) { mat.emissiveTexture = null; mat.emissiveColor = new Color3(0.06, 0.06, 0.06); }
      p.kind = 'cloth'; out.cloth++;
    }
  }
  if (special) { applyEyes(body, eyeParams(f.eyeColor, id.creator!.eyes), false); for (const m of body.meshes) if (/eyes/i.test(m.name) && m.material) { const p = paintOf(m.material); if (p) p.kind = 'off'; } }
  w.again = () => { dressHeroOne(body, id, scene, tier, can); };
  wearLook(body, id, scene, phone, can, w, out, colours);
  return out;
}

/** lane/builder-bar: everything else a player can set, on this body as it is on today's (playerIdentity.applyIdentity, in the same order): the size, the face,
 *  the hair and beard, the Creator's layers, what is worn. Nothing here is asked for a look that has none of it. */
function wearLook(body: Body, id: PlayerIdentity, scene: Scene, phone: boolean, can: HeroCan, w: Worn, out: DressedHero, colours: { jersey: string; accent: string }): void {
  const { root } = body, doc = id.creator ?? null, hidden = hiddenParts(doc), f = id.face, suit = !!doc?.flags.suit;
  if (id.proportions) applyProportions(body as never, playScales(id.proportions, playContextOf(scene.metadata)), w.size);   // (a preview that sizes the body itself asks with none, from `bareScale`)
  const weights = shapeAmounts(finishedFace(id)); wearShapes(body.meshes, weights);
  const own_ = hairCover(doc, { accessories: id.accessories, wornParts: id.wornParts }), cover = own_ === 'none' && id.accessories?.includes('wideband') ? 'compress' : own_, x = doc?.hair;   // (hair lies flat under either band)
  // this file's own cut stays for the style it stands for, bare or under a band; anything that covers or changes the hair takes it off
  const own = ownsCut(can, f.hairStyle, x?.picked) && !x?.colour2 && !x?.acc?.length && !hidden.hair && cover !== 'hide', shape = Object.entries(weights).filter(([, v]) => v);
  const hairKey = JSON.stringify([f.hairStyle, f.hairColor, x ?? null, hidden, cover, shape]);
  if (hairKey !== w.hairKey) { w.hairKey = ''; dressHair(body, id, scene, own, cover, weights, out); w.hairKey = hairKey; w.hair = out.hair; } else out.hair = w.hair;
  shave(body.meshes, phone, !own && !hidden.head, scene);
  const R = skinOf(body, scene), layered = !!doc || !!id.wornParts?.length || !!root.metadata?.felLayered;
  const kit = new Set<KitPart>(suit ? ['tops', 'shorts', 'shoes'] : (clothKitSlots(doc?.clothes) as ReadonlySet<KitPart>));
  // a jersey with a cut of its own, let out to this body (finishedPack.ts): the modelled one stands until it is there
  const asked = id.wardrobe.tops, item = asked && KIT_PACKS[asked] && !kit.has('tops') ? asked : null; if (R) wearPack(root, R, 'tops', item, () => { if (!root.isDisposed()) w.again(); });
  const pack = packOn(root, item);
  if (!pack || w.top[0] !== pack.mesh) { for (const m of w.top.slice(1)) m.dispose(false, true); w.top = pack ? [pack.mesh] : []; }   // [the jersey, its number plate]
  if (pack) { kit.add('tops'); dressPackTop({ ...body, id: root.name, meshes: w.top } as never, id, colours.jersey, colours.accent); }
  if (R && layered) {
    if (!finishedPaintOf(R.body)) paintPages(R, overOf, (m) => isWorn(m) && !isOwnCut(m));
    applyCreatorLayers({ root, skeleton: body.skeleton, meshes: [R.body, ...body.meshes, ...(pack ? [pack.mesh] : [])] }, withoutTheirs(scene, doc, id.body, phone ? 'mobile' : 'desktop'), id.wornParts ?? []); root.metadata = { ...(root.metadata ?? {}), felLayered: true };
  }
  // lane/closet-clothes (art.closetClothes): a piece with a tailored file hangs in the code-built one's place, once that is made
  wearMade(body, R && layered ? madeOf(doc, id.body) : [], id.body, scene, phone ? 'mobile' : 'desktop', () => { if (!root.isDisposed()) w.again(); });
  const worn = body.meshes.filter((m): m is Mesh => m instanceof Mesh && isWorn(m) && !isOwnCut(m) && m.material instanceof PBRMaterial).map((mesh) => ({ mesh, zones: wornZones(mesh, phone) }));
  for (const m of body.meshes) { if (isOwnCut(m)) m.isVisible = own; else if (HEAD_PARTS.test(m.name)) m.isVisible = !(hidden.head || (hidden.eyes && /eyes/.test(m.name))); }
  const built = (R?.body.metadata as { felClothHide?: Uint8Array } | null)?.felClothHide ?? null, tailored = R ? underMade(root, R.body) : null;
  const covers = [built, pack?.hide, tailored].filter((c): c is Uint8Array => !!c), cloth = covers.length > 1 ? covers[0].map((v, i) => v | (covers[1][i] ?? 0) | (covers[2]?.[i] ?? 0)) : covers[0] ?? null;
  const hijab = f.hairStyle === 'Hijab' && !hidden.hair && !hidden.head && cover !== 'hide';   // (fitted: the ears are flat under it, not two bumps in it)
  if (R) hideOn(R, worn, { kit, cloth, gone: new Set<Atom>(hidden.head ? ['face', 'scalp', 'ears'] : hidden.ears || hijab ? ['ears'] : []), bare: suit }, own, `${item && pack ? item : ''}${madeKey(root)}${JSON.stringify(doc?.clothes ?? null)}`);
  const pieces = (id as { signature?: { accent: string; side: 'Left' | 'Right'; sleeve?: string } }).signature;   // (an opponent's own pieces: rivalsOne.ts)
  if (R) wearOnSkin(root, R.body, id.accessories ?? [], pieces?.accent ?? colours.accent, phone, scene, pieces?.side ?? 'Right', shape.length ? { key: JSON.stringify(shape), make: () => shapedRef(R, weights, scene) } : undefined, hijab ? { hex: HEX6.test(f.hairColor) ? f.hairColor : '#1C1614', under: underOf(R, kit.has('tops'), cloth), ear: Uint8Array.from(R.atom, (a) => Number(ATOMS[a] === 'ears')), key: `${item && pack ? item : ''}${JSON.stringify(doc?.clothes ?? null)}` } : null, pieces ? { over: worn.filter((q) => q.zones.some((z) => z.part === 'tops')).map((q) => q.mesh), bare: skinShown(R), sleeve: pieces.sleeve, hair: hairMeshesOf(root) } : null);
}
/** 1 = skin that shows: not under the clothes, and not the cloth that stands in for it. */
function skinShown(R: FinishedRef): Uint8Array { const out = new Uint8Array(R.atom.length); for (const p of R.parts) if (!p.under) out.fill(1, p.start, p.start + p.count); return out; }
const HEX6 = /^#[0-9a-f]{6}$/i;
/** Which of the one skin's vertices a top covers: the file's own jersey (its `Body_under`), or the garment worn in its place. */
function underOf(R: FinishedRef, other: boolean, cloth: Uint8Array | null): Uint8Array {
  const out = cloth ? Uint8Array.from(cloth) : new Uint8Array(R.atom.length); if (!other) for (const p of R.parts) if (p.under) out.fill(1, p.start, p.start + p.count); return out;
}
/** The scale a body arrived with, before a player's own height and build: what a preview measures them from. */
export function bareScale(root: TransformNode): Vector3 { return (worn.get(root)?.size ?? root.scaling).clone(); }
/** A finished body's skin as the Studio's tools want it: the one skin first (its chart, its paint pages), then the parts. Null: not one, or it cannot be made. */
export function studioMeshes(body: Body, scene: Scene): AbstractMesh[] | null {
  if (!worn.has(body.root)) return null; const R = skinOf(body, scene); if (!R) return null;
  if (!finishedPaintOf(R.body)) paintPages(R, overOf, (m) => isWorn(m) && !isOwnCut(m));
  return [R.body, ...body.meshes];
}
/** The body as one skin. A file without skin under its clothes lends the clothes for it, less the hair a phone's worn mesh holds. */
export function skinOf(body: Body, scene: Scene): FinishedRef | null {
  return finishedRef(body.root, body.meshes, scene, (m) => {
    if (!isWorn(m) || isOwnCut(m) || !(m.material instanceof PBRMaterial)) return null;
    const I = m.getIndices(), u = m.getVerticesData('uv'), hair = sheetOf(m.material, true)?.zones?.find((z) => z.part === 'hair')?.rect, out: number[] = []; if (!I) return null;
    for (let t = 0; t + 2 < I.length; t += 3) { const a = I[t]; if (hair && u && u[a * 2] >= hair[0] && u[a * 2 + 1] >= hair[1] && u[a * 2 + 1] <= hair[3]) continue; out.push(I[t], I[t + 1], I[t + 2]); }
    return out;
  });
}
/** Where each garment is on a worn mesh. Named parts (Kit_tops_…) are one garment each, however the sheet they share is cut up. */
function wornZones(m: Mesh, phone: boolean): readonly HeroZone[] {
  const k = /Kit_(tops|shorts|shoes)_/.exec(m.name)?.[1] as KitPart | undefined; if (k) return [{ part: k, rect: null }];
  return sheetOf(m.material as PBRMaterial, phone)?.zones ?? [];
}

/** The menus' options as the finished bodies' face shapes (docs/CAST-ONE.md 7). A slider of the same name wins. assumption: the amounts, by eye.
 *  Brows: `browRaise` arches them; thick, thin, straight and bold have no shape on today's body either. */
export const FINISHED_FEATURES: Readonly<Record<'eyeShape' | 'mouth' | 'nose', Readonly<Record<string, Readonly<Record<string, number>>>>>> = {
  eyeShape: { Round: { eyesRound: 0.8 }, Wide: { eyesRound: 0.5, eyesUpturned: 0.2 }, Monolid: { eyesMonolid: 0.9 }, Hooded: { eyesHooded: 0.85 }, Upturned: { eyesUpturned: 0.85 }, Downturned: { eyesDownturned: 0.85 } },
  mouth: { Full: { lipsFull: 0.85 }, Wide: { mouthWide: 0.8 }, Soft: { lipsFull: 0.35 }, Defined: { lipsDefined: 0.85 } },
  nose: { Rounded: { noseRounded: 0.8 }, Wide: { noseWide: 0.8 }, Narrow: { noseNarrow: 0.8 }, Button: { noseButton: 0.8 }, Aquiline: { noseAquiline: 0.8 } },
};
/** The face, on every part that has it: each shape to the end it has on a finished head (faces.ts), which may be past the file's own step or the other way. */
function wearShapes(meshes: readonly AbstractMesh[], amounts: Readonly<Record<string, number>>): void {
  applyFaceMorphs(meshes as AbstractMesh[], amounts);
  for (const m of meshes) { const M = (m as Mesh).morphTargetManager; for (let t = 0; M && t < M.numTargets; t++) { const T = M.getTarget(t), v = amounts[T.name]; if (v !== undefined && (v < 0 || v > 1)) T.influence = v; } }
}
/** Pure: every face shape this look puts on a finished body. */
export function finishedFace(id: Pick<PlayerIdentity, 'face' | 'creator'>): Record<string, number> {
  const f = id.face, menu = { ...FINISHED_FEATURES.eyeShape[f.eyeShape], ...FINISHED_FEATURES.mouth[f.mouth], ...FINISHED_FEATURES.nose[f.nose] };
  return resolveFaceWeightMap({ faceShape: f.faceShape, brows: f.brows, sliders: { ...menu, ...(f.sliders ?? {}), ...(id.creator?.shape.face ?? {}) } as never });
}

/** The shaved face (docs/CAST-ONE.md 7.6): his stubble and hairline are painted into the skin for the cut he came with, so anyone cut another way wears the pictures
 *  without them. Fetched once, only when asked for. Their relief and gloss come along where the face has a sheet of its own (on a phone's one sheet: the colour). */
interface Shave { base: Texture; own?: { bump: BaseTexture | null; orm: BaseTexture | null }; bump?: Texture; orm?: Texture }
const shaved = new WeakMap<PBRMaterial, Shave>();
function shave(meshes: readonly AbstractMesh[], phone: boolean, on: boolean, scene: Scene): void {
  const seen = new Set<PBRMaterial>();
  for (const m of meshes) {
    const mat = m.material; if (!(mat instanceof PBRMaterial) || seen.has(mat)) continue; seen.add(mat);
    const c = sheetOf(mat, phone)?.clean, p = c ? paintOf(mat) : null; if (!c || !p) continue;
    let s = shaved.get(mat); if (!s && !on) continue;
    if (!s) {
      const dir = `/models/players/${c.base.split('.')[0].replace(/_/g, '-')}/`, load = (f: string, then: () => void): Texture => { const t = new Texture(dir + f, scene, { noMipmap: false, invertY: false, onLoad: then }); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = 4; return t; };
      const q: Shave = s = { base: phone ? half(dir + c.base, scene, () => show()) : load(c.base, () => show()) }; shaved.set(mat, s); if (c.rect) p.cleanRect.set(...c.rect);
      if (!c.rect) { q.own = { bump: mat.bumpTexture, orm: mat.metallicTexture }; q.bump = load(c.normal, () => show()); q.orm = load(c.orm, () => show()); }
      const show = (): void => { if (wantShaved.get(mat)) wear(mat, p, q, true); };
      mat.onDisposeObservable.addOnce(() => { q.base.dispose(); q.bump?.dispose(); q.orm?.dispose(); });
    }
    wantShaved.set(mat, on); wear(mat, p, s, on);
  }
}
/** The same picture at 1024: the face has half of a phone's 2048 sheet, and the full one would take 22 MB there. */
function half(url: string, scene: Scene, then: () => void): Texture {
  if (typeof Image === 'undefined') return new Texture(url, scene, false, false);   // (no page to draw on)
  const t = new DynamicTexture('hero_clean_1k', 1024, scene, true); let gone = false; t.onDisposeObservable.addOnce(() => { gone = true; }); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.isReady = () => loaded.has(t);
  const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { if (gone) return; (t.getContext() as CanvasRenderingContext2D).drawImage(im, 0, 0, 1024, 1024); t.update(false); loaded.add(t); then(); }; im.src = url;
  return t;
}
const loaded = new WeakSet<Texture>();
const wantShaved = new WeakMap<PBRMaterial, boolean>();
function wear(mat: PBRMaterial, p: HeroPaintPlugin, s: Shave, on: boolean): void {
  const all = s.base.isReady() && (!s.bump || s.bump.isReady()) && (!s.orm || s.orm.isReady()); if (on && !all) return;
  p.clean = on ? s.base : null; if (s.own) { mat.bumpTexture = on ? s.bump! : s.own.bump; mat.metallicTexture = on ? s.orm! : s.own.orm; }
}

/** The scalp pictures made lately: the same cut on the same head is one picture. */
const scalps = new Map<string, Uint8Array>(), SCALPS_MAX = 8;
/** Paint a library cut's hairline, fade and partings into the skin under it (creator/hair/scalpPaint.ts), or take them off. */
function paintScalp(body: Body, scene: Scene, R: FinishedRef | null, fit: Mesh | null, on: { got: { key: string; skin: HairSummary['skin']; beard: HairSummary['beardSkin'] } | { key: string; hood: true }; ink: readonly [number, number, number]; grain?: number; inkB?: readonly [number, number, number] } | null): void {
  const w = worn.get(body.root), phone = (scene.metadata as { felTier?: string } | undefined)?.felTier === 'mobile', faces = body.meshes.flatMap((m) => { const mat = m.material, s = mat instanceof PBRMaterial ? sheetOf(mat, phone) : null, c = s?.clean ?? s?.face ?? null, p = c ? paintOf(mat as PBRMaterial) : null; return c && p ? [{ m, c, p }] : []; });
  const H = on && fit ? headFieldOf(fit) : null; let t: RawTexture | null = null;
  if (on && fit && R && H && faces.length) {
    const size = SCALP_PX[phone ? 'mobile' : 'desktop'], key = `${on.got.key}|${size}`; let px = scalps.get(key);
    if (!px) {
      const V = fit.getVerticesData('position')!, U = fit.getVerticesData('uv')!, n = V.length / 3, P = new Float32Array(n * 3), UV = new Float32Array(n * 2), I: number[] = [], s = H.local.scale, o = H.local.offset, r = faces[0].c.rect ?? FULL, its = new Set(faces.map((f) => f.m));
      for (let v = 0; v < n; v++) { const q = [0, 1, 2].map((k) => V[v * 3 + k] * s + o[k] - H.c[k]); [H.X, H.Y, H.Z].forEach((A, k) => { P[v * 3 + k] = q[0] * A[0] + q[1] * A[1] + q[2] * A[2]; }); UV[v * 2] = (U[v * 2] - r[0]) / (r[2] - r[0]); UV[v * 2 + 1] = (U[v * 2 + 1] - r[1]) / (r[3] - r[1]); }
      const inside = (v: number): boolean => UV[v * 2] >= -0.001 && UV[v * 2] <= 1.001 && UV[v * 2 + 1] >= -0.001 && UV[v * 2 + 1] <= 1.001;
      for (const p of R.parts) if (its.has(p.mesh)) { const all = wholeIndices(p.mesh); for (let i = 0; i + 2 < all.length; i += 3) { const a = p.start + all[i], b = p.start + all[i + 1], c = p.start + all[i + 2]; if (inside(a) && inside(b) && inside(c)) I.push(a, b, c); } }
      px = 'hood' in on.got ? scalpPicture((_a, _b, p) => (underHijab(H.L, p) ? 1 : 0), { P, UV, I }, size, -0.3) : scalpPicture(on.got.skin ?? (() => 0), { P, UV, I }, size);
      // (a beard is the same picture's second colour)
      if ('beard' in on.got && on.got.beard) { const f = on.got.beard, b = scalpPicture((_a, _b, p) => f(p), { P, UV, I }, size, -0.21), two = new Uint8Array(size * size * 4); for (let i = 0; i < b.length; i++) { two[i * 4] = px[i]; two[i * 4 + 1] = b[i]; two[i * 4 + 3] = 255; } px = two; }
      scalps.set(key, px); if (scalps.size > SCALPS_MAX) scalps.delete(scalps.keys().next().value!);
    }
    t = (px.length > size * size ? RawTexture.CreateRGBATexture : RawTexture.CreateLuminanceTexture)(px, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.name = 'hero_scalp';
  }
  for (const { c, p } of faces) { if (c.rect) p.cleanRect.set(...c.rect); if (on) { p.ink = on.ink; p.inkGrain = on.grain ?? 0; const b = on.inkB; p.beardInk.set(b?.[0] ?? 0, b?.[1] ?? 0, b?.[2] ?? 0, b ? 1 : 0); } p.line = t; }
  if (w) { w.line?.dispose(); w.line = t; }
}

const overs = new WeakMap<PBRMaterial, PaintOver>();
/** The painter's way onto this body's own materials: over their maps, in the shader (heroOnePaint.ts). */
function overOf(m: AbstractMesh): PaintOver | null {
  const mat = m.material; if (!(mat instanceof PBRMaterial)) return null; const p = paintOf(mat); if (!p || p.kind === 'off') return null;
  let o = overs.get(mat); if (o) return o;
  const g = (v: number): number => Math.min(1, Math.max(0, v)) ** (1 / 2.2);
  o = { flat: () => (p.kind === 'skin' ? p.tone : p.mains.find((z) => z.w === 0) ? (({ x, y, z }) => [x, y, z] as const)(p.mains.find((q) => q.w === 0)!) : p.keyMain).map(g) as [number, number, number], show: (t) => { p.over = asOver(t); } };
  overs.set(mat, o); return o;
}

function dressHair(body: Body, id: PlayerIdentity, scene: Scene, own: boolean, cover: 'none' | 'compress' | 'hide', weights: Record<string, number>, out: DressedHero): void {
  const doc = id.creator ?? null, hidden = hiddenParts(doc), asked = resolveHair(id.face, doc, hidden), cut = (id as { cut?: string }).cut, want = cut && asked.style !== 'Bald' ? { ...asked, style: cut as typeof asked.style } : asked, hijab = want.style === 'Hijab', hair = own || hijab ? { ...want, style: 'Bald', acc: [], ...(hijab && !doc?.hair?.beardColour ? { beardColour: '#1C1614' } : {}) } : want;   // (a hijab here is cloth cut to this head: finishedAcc.hoodOf)
  if (own && !doc?.hair?.beard) { clearHair(body.root); paintScalp(body, scene, null, null, null); return; }
  const R = skinOf(body, scene), fit = R ? shapedRef(R, weights, scene) : null;
  try {
    const got = fit ? syncHair({ root: body.root, skeleton: body.skeleton, meshes: [fit] }, hair, { cover, fit, from: R!.body }) : null;
    if (!got && hair.style !== 'Bald') throw new Error(`the hair ${id.face.hairStyle} does not fit this head`);
    if (!own) out.hair = hijab && cover !== 'hide' ? 'Hijab' : got?.style ?? 'Bald';
    const cloth = !own && hijab && cover !== 'hide' ? Color3.FromHexString(HEX6.test(id.face.hairColor) ? id.face.hairColor : '#1C1614').toLinearSpace() : null;
    paintScalp(body, scene, R, fit, cloth ? { got: { key: `hijab|${R?.body.name}|${JSON.stringify(weights)}`, hood: true }, ink: [cloth.r, cloth.g, cloth.b] } : got?.skin || got?.beardSkin ? { got: { key: got.key, skin: got.skin, beard: got.beardSkin }, ink: scalpInk(hair), grain: scalpGrain(hair), inkB: got.beardSkin ? beardInk(hair) : undefined } : null);
  } finally { fit?.dispose(); }
}
