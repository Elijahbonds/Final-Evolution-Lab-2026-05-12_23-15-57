// A TAILORED OUTFIT ON A LOOK: the pure half. A built fit may name a tailored file (types.ts `art`); this reads, from the Creator
// doc alone, whether the body wears such an outfit, which file, and in which colours, and hands back the doc WITHOUT the outfit's
// code-built pieces and hung parts (the file has its own belt and buckles). Nothing saved changes: the worn pieces stay the record
// (wear.ts), so a share code, another device and closet.tailored = 0 all still show the stand-in.
import type { CreatorDoc } from '../creator/look/doc';
import { OUTFITS } from './registry';
import { fitFor, isOutfitPieceId, outfitColours, toPipe, wornOutfit } from './wear';
import type { OutfitBodyKind, OutfitDef } from './types';

export type RGB3 = [number, number, number];
/** The colour classes a tailored file's vertices carry, in file order (scripts/avatar/outfits/build.py CHAN). `fixed` keeps the
 *  colour painted in the base map (leather); `yoke` is the main colour unless the trim option puts the trim on the shoulders. */
export const TAILORED_CHANNELS = ['primary', 'secondary', 'trim', 'metal', 'fixed', 'yoke'] as const;
export type TailoredChannel = typeof TAILORED_CHANNELS[number];

export interface TailoredLook {
  outfit: OutfitDef;
  url: string; mobileUrl: string;
  /** per TAILORED_CHANNELS, as the identity pipe hands a colour to a material (wear.ts TRUE COLOUR) */
  colours: Record<TailoredChannel, RGB3>;
  /** the doc with the outfit's built pieces and hung (not swinging) parts taken out */
  rest: CreatorDoc;
  /** `rest` without the stand-in's swinging pieces as well: what is drawn under a tailored file that swings ITSELF (never both) */
  restNoSwing: CreatorDoc;
}
const rgb = (hex: string): RGB3 => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB3;
/** A plain trim keeps the edge readable without a second colour: the main colour, a little deeper. */
export const PLAIN_TRIM_SHADE = 0.72;

export function tailoredLook(doc: CreatorDoc | null | undefined, body: OutfitBodyKind, outfits: readonly OutfitDef[] = OUTFITS): TailoredLook | null {
  if (!doc?.clothes?.length) return null;
  const worn = wornOutfit({ equipped: {}, clothes: doc.clothes, parts: doc.parts ?? [], colours: {} }, outfits, body);
  if (!worn) return null;
  const fit = fitFor(worn.outfit, body);
  if (fit.kind !== 'built' || !fit.art || (body === 'female' && !worn.outfit.fits.female)) return null;
  const c = outfitColours(worn.outfit, { colours: worn.colours });
  const p = rgb(toPipe(c.primary)), t = worn.trim === 'plain' ? (p.map((v) => v * PLAIN_TRIM_SHADE) as RGB3) : rgb(toPipe(c.trim));
  const colours: Record<TailoredChannel, RGB3> = { primary: p, secondary: rgb(toPipe(c.secondary)), trim: t, metal: rgb(toPipe(c.metal)), fixed: [1, 1, 1], yoke: worn.trim === 'yoke' ? t : p };
  // the hung parts are numbered after the pieces: the first `parts.length` of them are fixed (a belt, a buckle), the rest swing
  const B36 = '0123456789abcdefghijklmnopqrstuvwxyz', nFixed = fit.parts?.length ?? 0;
  const keepPart = (id: string): boolean => !isOutfitPieceId(id) || B36.indexOf(id.slice(-1)) - fit.pieces.length >= nFixed;
  const rest: CreatorDoc = { ...doc, clothes: doc.clothes.filter((x) => !isOutfitPieceId(x.id)), parts: (doc.parts ?? []).filter((x) => keepPart(x.id)) };
  const restNoSwing: CreatorDoc = { ...rest, parts: rest.parts.filter((x) => !isOutfitPieceId(x.id)) };
  return { outfit: worn.outfit, url: fit.art.url, mobileUrl: fit.art.mobileUrl, colours, rest, restNoSwing };
}
