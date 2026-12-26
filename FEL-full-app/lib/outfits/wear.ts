// WEARING AN OUTFIT: the pure swap. A whole set goes on, the whole of the last one comes off (owner 2026-12-26: "whole outfits …
// not freely mixed pieces"). It writes only fields a character slot already has (types.ts says why), so nothing saved changes shape.
//
// THE IDS ARE THE RECORD. Every piece an outfit puts on is named `zo<code><trim><n>`: `zo` is reserved (the editor's own pieces are
// `c1`, `c2`, …; a part's `p…`), `<code>` the outfit's two characters, `<trim>` the index of the chosen trim, `<n>` the piece. So the
// outfit a character wears, its trim and its colours are read back from the look itself (wornOutfit), also after a share code or
// on another device, with no extra field to keep in step.
import { FREE_ITEMS } from '../closet/ownership';
import type { CreatorCloth, CreatorPart } from '../creator/look/doc';
import { outfitByCode } from './registry';
import { OUTFIT_CHANNELS, type OutfitBodyKind, type OutfitChannel, type OutfitColours, type OutfitDef, type OutfitFit, type OutfitPick } from './types';

const HEX6 = /^#[0-9a-fA-F]{6}$/;
export const OUTFIT_ID_PREFIX = 'zo';
const ID_RE = /^zo([a-z0-9]{2})([0-9a-z])([0-9a-z]{1,3})$/;
export const isOutfitPieceId = (id: string): boolean => ID_RE.test(id);

type Equipped = Partial<Record<'headwear' | 'tops' | 'shorts' | 'shoes' | 'accessory', string | null>>;
/** The part of a character slot an outfit reads and writes. */
export interface OutfitLook {
  equipped: Equipped;
  clothes: readonly CreatorCloth[];
  parts: readonly CreatorPart[];
  /** the kit colours on the Creator doc (jersey / shorts / shoes / accent) */
  colours: Partial<Record<string, string>>;
}

/** The fit for a body: its own, else the male one (the scanned body and a set with no female fit yet). */
export function fitFor(o: OutfitDef, body: OutfitBodyKind | 'scan'): OutfitFit { return (body === 'female' ? o.fits.female : null) ?? o.fits.male; }
/** True when the outfit has a fit made for this body (false: it falls back to the male one, or cannot be worn at all). */
export function fitsBody(o: OutfitDef, body: OutfitBodyKind | 'scan'): boolean {
  const f = fitFor(o, body);
  if (f.kind === 'finished') return body === 'male';   // a whole character: it replaces a body, it does not dress another
  return body !== 'female' || o.fits.female !== null;
}

/** The colours worn: the player's valid picks over the outfit's own. */
export function outfitColours(o: OutfitDef, pick?: OutfitPick | null): OutfitColours {
  const out = { ...o.colours };
  for (const c of OUTFIT_CHANNELS) { const v = pick?.colours?.[c]; if (typeof v === 'string' && HEX6.test(v)) out[c] = v.toUpperCase(); else out[c] = out[c].toUpperCase(); }
  return out;
}
/**
 * TRUE COLOUR. The identity pipe hands a hex straight to a PBR material as a LINEAR colour (renderClothes.clothPalette, tintSlot), so
 * what is drawn is lighter and greyer than the swatch: navy #16233F came out pale blue and a deep red came out pink on the outfit
 * sheet (2026-12-26, scratch run s1). The whole game has been seen that way, so the pipe is left alone; an OUTFIT's channel colour
 * is instead written to its pieces already converted (sRGB → linear, per channel), so the set is drawn in the colour its card
 * shows. `fromPipe` is the inverse, for reading a worn set's colours back. NEW 2026-12-26, unseen by the owner.
 */
export const OUTFIT_TRUE_COLOUR = true;
const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const srgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const mapHex = (hex: string, f: (c: number) => number): string =>
  `#${[1, 3, 5].map((i) => Math.round(Math.min(1, Math.max(0, f(parseInt(hex.slice(i, i + 2), 16) / 255))) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
export const toPipe = (hex: string): string => (OUTFIT_TRUE_COLOUR ? mapHex(hex, lin) : hex.toUpperCase());
export const fromPipe = (hex: string): string => (OUTFIT_TRUE_COLOUR ? mapHex(hex, srgb) : hex.toUpperCase());
const pipeColours = (c: OutfitColours): OutfitColours => ({ primary: toPipe(c.primary), secondary: toPipe(c.secondary), trim: toPipe(c.trim), metal: toPipe(c.metal) });

const trimIndex = (o: OutfitDef, id: string | undefined): number => Math.max(0, o.trims.findIndex((t) => t.id === id));
const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';

/** May this account wear it? Free starters count as owned (lib/closet/ownership.ts); a code-built set needs nothing. */
export function canWearOutfit(o: OutfitDef, owned: ReadonlySet<string>): boolean {
  return o.requires.every((id) => owned.has(id) || FREE_ITEMS.has(id));
}

/** The code-built pieces and parts an outfit puts on a body, coloured and trimmed. `swing` adds its swinging pieces. */
export function outfitPieces(o: OutfitDef, body: OutfitBodyKind | 'scan', pick?: OutfitPick | null, swing = false): { clothes: CreatorCloth[]; parts: CreatorPart[] } {
  const fit = fitFor(o, body);
  if (fit.kind !== 'built') return { clothes: [], parts: [] };
  const col = pipeColours(outfitColours(o, pick));
  const ti = trimIndex(o, pick?.trim);
  const trim = o.trims[ti];
  const id = (n: number): string => `${OUTFIT_ID_PREFIX}${o.code}${B36[ti]}${B36[n]}`;
  const clothes = fit.pieces.map((p, i): CreatorCloth => {
    const { colour, colour2, tone, ...rest } = p;
    const want = trim?.tone[p.kind];
    const c: CreatorCloth = { ...rest, id: id(i), colour: col[colour] };
    if (colour2 && want !== 'none') { c.colour2 = col[colour2]; const t = want ?? tone; if (t) c.tone = t; }
    return c;
  });
  const hung = [...(fit.parts ?? []), ...(swing ? fit.swing ?? [] : [])];
  const parts = hung.map((p, i): CreatorPart => {
    const { colour, colour2, ...rest } = p;
    const part: CreatorPart = { ...rest, id: id(fit.pieces.length + i), pos: [...p.pos], rot: [...p.rot], scale: [...p.scale], colour: col[colour] };
    if (colour2) part.colour2 = col[colour2];
    return part;
  });
  return { clothes, parts };
}

/**
 * Put an outfit on a look. Every code-built piece comes off first (a whole set replaces a whole set); the player's own PARTS stay,
 * only the last outfit's parts go. A worn store item is set only when the account may wear it (`owned`), so an outfit never
 * dresses anyone in something they do not have. Pure; the input is not changed.
 */
export function wearOutfit(look: OutfitLook, o: OutfitDef, body: OutfitBodyKind | 'scan', owned: ReadonlySet<string>, pick?: OutfitPick | null, swing = false): OutfitLook {
  const fit = fitFor(o, body);
  const col = pipeColours(outfitColours(o, pick));
  const parts = look.parts.filter((p) => !isOutfitPieceId(p.id));
  const equipped: Equipped = { ...look.equipped };
  const colours = { ...look.colours };
  for (const k of ['jersey', 'shorts', 'shoes'] as const) delete colours[k];
  if (fit.kind === 'finished') return { equipped, clothes: [], parts, colours };   // the body itself is the outfit (heroOne.ts)
  for (const [slot, itemId] of Object.entries(fit.equipped ?? {}) as [keyof Equipped, string | null][]) {
    if (itemId === null || owned.has(itemId) || FREE_ITEMS.has(itemId)) equipped[slot] = itemId;
  }
  if (fit.kind === 'kit') {
    // the channels are the kit's own colours: main on the jersey, second on the shorts, trim on the shoes
    colours.jersey = col.primary; colours.shorts = col.secondary; colours.shoes = col.trim;
    return { equipped, clothes: [], parts, colours };
  }
  const made = outfitPieces(o, body, pick, swing);
  return { equipped, clothes: made.clothes, parts: [...parts, ...made.parts], colours };
}

/** Take the worn outfit off: its pieces and parts go, the worn items and the player's own parts stay. */
export function removeOutfit(look: OutfitLook): OutfitLook {
  return { ...look, clothes: look.clothes.filter((c) => !isOutfitPieceId(c.id)), parts: look.parts.filter((p) => !isOutfitPieceId(p.id)) };
}

export interface WornOutfit { outfit: OutfitDef; trim: string; colours: Partial<OutfitColours>; swing: boolean }
/**
 * The outfit a look wears, read from its pieces, or null. A code-built set is worn while every one of its pieces for this body is
 * there under the outfit's ids (the player may have recoloured them: the colours are read back by channel); a kit set while its
 * items are the worn ones and no code-built piece covers them.
 */
export function wornOutfit(look: OutfitLook, outfits: readonly OutfitDef[], body: OutfitBodyKind | 'scan'): WornOutfit | null {
  const first = look.clothes.find((c) => isOutfitPieceId(c.id));
  if (first) {
    const m = ID_RE.exec(first.id)!;
    const o = outfitByCode(m[1]);
    const fit = o ? fitFor(o, body) : null;
    if (!o || !fit || fit.kind !== 'built') return null;
    const worn = look.clothes.filter((c) => c.id.startsWith(`${OUTFIT_ID_PREFIX}${o.code}`));
    if (worn.length !== fit.pieces.length || worn.length !== look.clothes.length) return null;   // a piece was taken off or added: no longer the set
    const colours: Partial<OutfitColours> = {};
    // a channel still in the outfit's own colour is not a pick (and so is not nudged by the 8-bit conversion there and back)
    const read = (ch: OutfitChannel, pipeHex: string): void => { if (colours[ch] === undefined && pipeHex.toUpperCase() !== toPipe(o.colours[ch])) colours[ch] = fromPipe(pipeHex); };
    fit.pieces.forEach((p, i) => { const c = worn.find((w) => w.id.endsWith(B36[i]) && w.kind === p.kind); if (!c) return; read(p.colour, c.colour); if (p.colour2 && c.colour2) read(p.colour2, c.colour2); });
    const hung = look.parts.filter((p) => p.id.startsWith(`${OUTFIT_ID_PREFIX}${o.code}`));
    for (const p of hung) { const n = B36.indexOf(p.id.slice(-1)) - fit.pieces.length; const def = [...(fit.parts ?? []), ...(fit.swing ?? [])][n]; if (def) read(def.colour, p.colour); }
    return { outfit: o, trim: o.trims[B36.indexOf(m[2])]?.id ?? o.trims[0].id, colours, swing: hung.length > (fit.parts?.length ?? 0) };
  }
  if (look.clothes.length) return null;
  for (const o of outfits) {
    const fit = fitFor(o, body);
    if (fit.kind !== 'kit') continue;
    if ((Object.entries(fit.equipped) as [keyof Equipped, string | null][]).every(([slot, id]) => (look.equipped[slot] ?? null) === id)) {
      const colours: Partial<OutfitColours> = {};
      const ch: [string, OutfitChannel][] = [['jersey', 'primary'], ['shorts', 'secondary'], ['shoes', 'trim']];
      for (const [k, c] of ch) if (look.colours[k]) colours[c] = fromPipe(look.colours[k]!);
      return { outfit: o, trim: o.trims[0].id, colours, swing: false };
    }
  }
  return null;
}
