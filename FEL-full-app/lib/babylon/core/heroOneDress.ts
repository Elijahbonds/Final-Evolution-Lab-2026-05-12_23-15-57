// HERO-CLOSET (lane/hero-closet, 2026-12-24) — puts a player's look on the finished body (who wears it: heroOneWho.ts). Everything is found
// by part and material NAME, and what a file knows about its own maps can ride in the file (`felDress`), so a better body drops in as a file.
//   skin / skin.*          the player's skin tone
//   eyes                   their eye colour
//   Hair_<cut> / hair.<x>  the body's own cut, in their hair colour; another style is code-built on this head and the own cut goes
//   jersey.* shorts.* shoes.*   their colours, number and name
// Called once at the spawn, before the first frame. Calling it again with another look is safe (the probe does).

import { Color3, Mesh, PBRMaterial, VertexBuffer, VertexData } from '@babylonjs/core';
import type { AbstractMesh, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { hiddenParts } from '../../creator/look/doc';
import { hairCover, resolveHair } from '../../creator/look/hair';
import { effectivePalette } from '../../creator/look/palette';
import { defaultFace } from '../../closet/wearable-catalog';
import { clearHair, syncHair } from '../creator/hair/renderHair';
import { accentChosen, canFor, colourChosen, ownsCut, type HeroCan } from './heroOneWho';
import { clothAlbedo, linearOf, MAX_ZONES, NAME_WIDE, numberRect, paintOf, panelOn, printTexture, skinAlbedo, skinContrast, trimOn, trimOnDyed, widen, type HeroSheet, type HeroZone, type Rect, type RGB } from './heroOnePaint';
import { applyFaceMorphs, resolveFaceWeightMap } from './faceMorphs';
import { UNDER_BODY } from './castOne';
import { wearPlayerAccessories } from './playerAccessories';
import type { PlayerIdentity } from './playerIdentity';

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
const sheetOf = (mat: PBRMaterial, phone: boolean): HeroSheet | null => {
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

/** The phone's one worn mesh without its hair, or whole again. The mesh takes its own index list first, never the file's shared one. */
const wholeIdx = new WeakMap<AbstractMesh, ArrayLike<number>>();
function showOwnCut(meshes: readonly AbstractMesh[], phone: boolean, on: boolean): void {
  for (const m of meshes) {
    if (isOwnCut(m)) { m.isVisible = on; continue; }
    const mat = m.material; if (!(mat instanceof PBRMaterial) || !isWorn(m) || !(m instanceof Mesh)) continue;
    const zone = sheetOf(mat, phone)?.zones?.find((z) => z.part === 'hair')?.rect; if (!zone) continue;
    const all = wholeIdx.get(m) ?? m.getIndices(), uv = m.getVerticesData(VertexBuffer.UVKind); if (!all || !uv) continue;
    if (on && !wholeIdx.has(m)) continue;
    if (!wholeIdx.has(m)) { wholeIdx.set(m, Array.from(all)); m.makeGeometryUnique(); }
    const hair = (v: number): boolean => uv[v * 2] >= zone[0] && uv[v * 2] <= zone[2] && uv[v * 2 + 1] >= zone[1] && uv[v * 2 + 1] <= zone[3];
    const keep: number[] = []; for (let t = 0; t + 2 < all.length; t += 3) if (on || !hair(all[t])) keep.push(all[t], all[t + 1], all[t + 2]);
    m.setIndices(keep, m.getTotalVertices());
  }
}

/**
 * The body as ONE rest mesh for the hair to be fitted to: a finished body's skin comes in parts (the face its own) and stops where the clothes
 * cover it, while the fit reads a head, a neck and shoulders off one. Data only: never drawn, gone once the hair is built.
 */
export function fitMesh(body: Body, scene: Scene): Mesh | null {
  const parts = body.meshes.filter((m): m is Mesh => m instanceof Mesh && !m.isDisposed() && !!m.skeleton && m.getTotalVertices() > 0 && !isOwnCut(m) && !m.name.startsWith(UNDER_BODY) && (isSkin(m) || isWorn(m)));
  const first = parts.find(isSkin); if (!first) return null;
  const P: number[] = [], N: number[] = [], U: number[] = [], J: number[] = [], W: number[] = [], I: number[] = [];
  for (const m of parts) {
    const p = m.getPositionData(false, true), n = m.getVerticesData('normal'), u = m.getVerticesData('uv'), j = m.getVerticesData('matricesIndices'), w = m.getVerticesData('matricesWeights'), i = m.getIndices();
    if (!p || !j || !w || !i) continue;
    const off = P.length / 3, c = p.length / 3, own = m.material instanceof PBRMaterial && isWorn(m) ? sheetOf(m.material, true)?.zones?.find((z) => z.part === 'hair')?.rect : null;
    for (const v of p) P.push(v); for (let k = 0; k < c * 3; k++) N.push(n?.[k] ?? 0); for (let k = 0; k < c * 2; k++) U.push(u?.[k] ?? 0); for (const v of j) J.push(v); for (const v of w) W.push(v);
    // (the phone's own cut is in its worn mesh: the head must be measured bare)
    for (let t = 0; t + 2 < i.length; t += 3) { const a = i[t]; if (own && u && u[a * 2] >= own[0] && u[a * 2 + 1] >= own[1] && u[a * 2 + 1] <= own[3]) continue; I.push(off + a, off + i[t + 1], off + i[t + 2]); }
  }
  // vertices no triangle uses (the cut left out above) would still count as scalp: they go
  const map = new Int32Array(P.length / 3).fill(-1); let n = 0; for (const v of I) if (map[v] < 0) map[v] = n++;
  const take = (src: number[], s: number): number[] => { const o = new Array<number>(n * s); for (let v = 0; v < map.length; v++) if (map[v] >= 0) for (let k = 0; k < s; k++) o[map[v] * s + k] = src[v * s + k]; return o; };
  const mesh = new Mesh('Body', scene), vd = new VertexData();
  vd.positions = take(P, 3); vd.normals = take(N, 3); vd.uvs = take(U, 2); vd.matricesIndices = take(J, 4); vd.matricesWeights = take(W, 4); vd.indices = I.map((v) => map[v]); vd.applyToMesh(mesh, false);
  mesh.skeleton = first.skeleton; mesh.parent = first.parent; mesh.sideOrientation = first.sideOrientation; mesh.receiveShadows = first.receiveShadows;
  mesh.position.copyFrom(first.position); mesh.rotationQuaternion = first.rotationQuaternion?.clone() ?? null; mesh.rotation.copyFrom(first.rotation); mesh.scaling.copyFrom(first.scaling);
  mesh.isVisible = false; mesh.isPickable = false; mesh.setEnabled(false);
  return mesh;
}

const HEX = (v: string | undefined, d: string): string => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
/** What a dressed body wears that is dear to make again: a preview dresses it on every edit, and only what changed is rebuilt. */
interface Worn { printKey: string; print: ReturnType<typeof printTexture>; hairKey: string; hair: string }
const worn = new WeakMap<TransformNode, Worn>();
/** Does this body stand in a player's look (as opposed to as made)? */
export const isDressed = (root: TransformNode): boolean => worn.has(root);

/** Dress it. The materials must be this body's own copies (mirrorLook.ownMaterials) and the finishing pass already run. */
export function dressHeroOne(body: Body, id: PlayerIdentity, scene: Scene, tier: string, can: HeroCan = canFor(id.body)): DressedHero {
  const phone = tier === 'mobile', out: DressedHero = { hair: 'own', skin: 0, cloth: 0 }, f = id.face;
  const tone = linearOf(HEX(f.skinTone, defaultFace().skinTone)), colours = effectivePalette(id.palette, id.creator?.colours);
  const cloth = (hex: string): [number, number, number] => clothAlbedo(linearOf(hex)), part = { tops: cloth(colours.jersey), shorts: cloth(colours.shorts), shoes: cloth(colours.shoes), hair: linearOf(HEX(f.hairColor, defaultFace().hairColor)) };
  let w = worn.get(body.root); if (!w) { w = { printKey: '', print: null, hairKey: '', hair: 'own' }; worn.set(body.root, w); body.root.onDisposeObservable.addOnce(() => { worn.get(body.root)?.print?.dispose(); worn.delete(body.root); }); }
  // a colour nobody picked stays as the kit was made: whoever only changed his skin or his hair keeps the clothes he had
  const pick = { tops: colourChosen(id, 'tops', colours), shorts: colourChosen(id, 'shorts', colours), shoes: colourChosen(id, 'shoes', colours) }, accent = accentChosen(id, colours), numbered = !!id.jersey;   // an account's number is 0 until it picks one, and its Closet says so
  // the hair every account starts with is the made one: its own black stays, not a flatter copy
  const madeHair = HEX(f.hairColor, defaultFace().hairColor).toUpperCase() === defaultFace().hairColor, seen = new Set<PBRMaterial>();
  let madeShirt: RGB | null = null;   // the shirt's own colour, where the kit is dyed (`sat`)
  for (const m of body.meshes) { const s = m.material instanceof PBRMaterial ? sheetOf(m.material, phone) : null; if (s?.keys && s.zones?.some((z) => z.part === 'tops' && z.sat === 'main')) madeShirt = s.keys.main; }
  for (const m of body.meshes) {
    const mat = m.material; if (!(mat instanceof PBRMaterial) || seen.has(mat)) continue; seen.add(mat);
    const sheet = sheetOf(mat, phone), name = mat.name.toLowerCase(); if (!sheet) continue;
    if (sheet.skin && name.startsWith('skin')) {
      const p = paintOf(mat); if (!p) continue; p.mean = sheet.skin; p.tone = skinAlbedo(tone); p.contrast = skinContrast(tone); p.kind = 'skin'; out.skin++;
    } else if (sheet.iris && name.startsWith('eyes')) {
      const p = paintOf(mat); if (!p || f.eyeColor.toUpperCase() === defaultFace().eyeColor) { if (p) p.kind = 'off'; continue; }
      p.keyTrim = sheet.iris; p.trim = linearOf(f.eyeColor); p.kind = 'eyes';
    } else if (sheet.keys || sheet.hair) {
      const p = paintOf(mat); if (!p) continue;
      const zones: readonly HeroZone[] = sheet.zones ?? [{ part: 'hair', rect: null }];
      // the painter reads a saturated colour and a near white one off the cloth: which is the garment's own differs from file to file (HeroZone.sat)
      const dyed = zones.some((z) => z.sat === 'main'), pale = (dyed ? sheet.keys?.trim : sheet.keys?.main) ?? KEYS.main;
      if (sheet.keys) { p.keyMain = pale; p.keyPanel = sheet.keys.panel; p.keyTrim = dyed ? sheet.keys.main : sheet.keys.trim; }
      if (sheet.hair) p.mean = sheet.hair;
      const any = pick.tops || pick.shorts || pick.shoes, top = sheet.keys?.main ?? KEYS.main;
      const line = any || accent ? trimOn(cloth(colours.accent), panelOn(pick.tops ? part.tops : top), pick.tops ? part.tops : top) : sheet.keys?.trim ?? KEYS.trim;
      // a dyed kit's side panels stay its own near black under any colour; its trim is the accent once one is picked, else the white it was made with,
      // and the shoes carry the shirt's colour, as they were made to
      const inked = sheet.keys?.panel ?? KEYS.panel, shirt = pick.tops ? part.tops : madeShirt ?? top, bright = accent ? cloth(colours.accent) : pale;
      const trimFor = (z: HeroZone, c: RGB): RGB => (madeShirt && (z.part === 'shoes' || z.part === 'soles') ? trimOnDyed(accent ? cloth(colours.accent) : shirt, z.part === 'soles' ? pale : c, pale, inked) : dyed ? trimOnDyed(bright, c, pale, inked) : line);
      for (let i = 0; i < MAX_ZONES; i++) {
        const z = zones[i]; if (!z) { p.rects[i].set(2, 2, 2, 2); continue; }
        const r = z.rect ?? FULL, made = z.sat === 'main' ? top : pale, own = z.part === 'hair' ? false : !pick[z.part === 'soles' ? 'shoes' : z.part];
        const c = z.part === 'soles' || own ? made : part[z.part], b = own ? (sheet.keys?.panel ?? KEYS.panel) : panelOn(z.part === 'soles' ? part.shoes : c);
        // the sole and the sock keep their white; what is painted dark on them takes the shoe's own colour, so the pair is one shoe
        const pn = z.part === 'soles' && !own ? part.shoes : dyed && z.sat === 'main' ? inked : b, asMade = own && !any && !accent && !(z.part === 'tops' && numbered);
        p.rects[i].set(r[0], r[1], r[2], r[3]); p.mains[i].set(c[0], c[1], c[2], z.part === 'hair' ? (madeHair ? 2 : 1) : asMade ? 2 : 0); p.panels[i].set(pn[0], pn[1], pn[2], z.sat === 'main' ? 1 : 0); const tr = trimFor(z, c); p.trims[i].set(tr[0], tr[1], tr[2], z.sat === 'main' ? 1 : 0);
      }
      if (sheet.print) {
        const j = id.jersey ?? { number: 0, name: '' }, key = `${j.number}|${j.name}`;
        if (key !== w.printKey) { w.print?.dispose(); w.print = printTexture(scene, j); w.printKey = key; }
        const t = w.print; p.print = t;
        const rs = t ? [numberRect(sheet.print.front), numberRect(sheet.print.back), j.name ? widen(sheet.print.name, NAME_WIDE) : null] : [];
        p.printRects.forEach((q, i) => { const r = rs[i]; if (r) q.set(r[0], r[1], r[2], r[3]); else q.set(0, 0, 0, 0); });
      }
      // the clothes' own 6 % floor: in the player's colours from the shader now, not the file's (heroOne.ts HERO_ONE_OWN)
      if (mat.emissiveTexture) { mat.emissiveTexture = null; mat.emissiveColor = new Color3(0.06, 0.06, 0.06); }
      p.kind = 'cloth'; out.cloth++;
    }
  }
  // the face's shape, before the hair is fitted to it
  const shape = resolveFaceWeightMap({ faceShape: f.faceShape, brows: f.brows, eyeShape: f.eyeShape, mouth: f.mouth, nose: f.nose, sliders: { ...(f.sliders ?? {}), ...(id.creator?.shape.face ?? {}) } as never });
  applyFaceMorphs(body.meshes as AbstractMesh[], shape);
  const hairKey = JSON.stringify([shape, f.hairStyle, f.hairColor, id.creator?.hair ?? null, id.creator?.flags.hide ?? null, id.accessories ?? [], (id.wornParts ?? []).length]);
  if (hairKey !== w.hairKey) { w.hairKey = ''; dressHair(body, id, scene, phone, can, out); w.hairKey = hairKey; w.hair = out.hair; } else out.hair = w.hair;
  wearPlayerAccessories(body, id.accessories ?? [], colours.accent);
  return out;
}

function dressHair(body: Body, id: PlayerIdentity, scene: Scene, phone: boolean, can: HeroCan, out: DressedHero): void {
  const doc = id.creator ?? null, x = doc?.hair;
  if (ownsCut(can, id.face.hairStyle) && !x?.colour2 && !x?.acc?.length && !x?.beard) { clearHair(body.root); showOwnCut(body.meshes, phone, true); return; }
  const fit = fitMesh(body, scene);
  try {
    const got = fit ? syncHair({ root: body.root, skeleton: body.skeleton, meshes: [fit] }, resolveHair(id.face, doc, hiddenParts(doc)), { cover: hairCover(doc, { accessories: id.accessories, wornParts: id.wornParts }), fit }) : null;
    if (!got) throw new Error(`the hair ${id.face.hairStyle} does not fit this head`);
    showOwnCut(body.meshes, phone, false); out.hair = got.style;
  } finally { fit?.dispose(); }
}
