// HERO-CLOSET (lane/hero-closet, 2026-12-24; owner: "make this work with the Closet and switch players over") — WHO gets the finished
// body. Pure: no Babylon, no fetch. docs/HERO-CLOSET.md is the table this file is.
//
// `art.heroOne` 2 asks this file at the player's spawn. The finished body is worn only when EVERY part of the player's look can be shown
// on it; anyone else keeps today's body, untouched. The answer carries its reasons, so a player left on today's body is never a mystery.
//
//   'own'    a guest: nothing is saved, so the finished body as it was made.
//            (An account always wears its own skin tone, the one its Closet shows as picked, and the clothes as made until it picks a colour.)
//   'dress'  something was chosen, and all of it shows: the body in this player's skin, eyes, hair, colours, number and name.
//   null     something would go missing, or the look could not be read: today's body.
//
// It is asked once, before the body's file is loaded, from the identity the session already holds: nothing swaps while a match runs.

import { FREE_ITEMS } from '../../closet/ownership';
import { defaultFace, getWearable, type FaceConfig } from '../../closet/wearable-catalog';
import { hasSkinMarks } from '../../creator/look/skin';
import type { AccessoryId } from './accessories';
import type { HeroBodyKind } from './heroBody';
import type { PlayerIdentity } from './playerIdentity';

/** What one finished body can show. A better body changes this record, not the rule. */
export interface HeroCan {
  /** the kit body it stands in for */
  sex: HeroBodyKind;
  /** the catalogue's hair style its own modelled hair stands for */
  ownHair: string;
  /** the styles the code-built hair fits on its head (looked at one by one in 1v1; docs/HERO-CLOSET.md) */
  builtHair: ReadonlySet<string>;
  /** garments its modelled outfit stands for, per slot; an empty slot (the sport's own kit) always does */
  outfit: Readonly<Record<'tops' | 'shorts' | 'shoes', ReadonlySet<string>>>;
  /** worn accessories that sit right on it */
  accessories: ReadonlySet<AccessoryId>;
}

/** hero-one, the 1v1 man. */
export const HERO_ONE_CAN: HeroCan = {
  sex: 'kit-male',
  ownHair: 'Fade',
  // looked at one by one on this head, front and back. Left out on purpose: 'Bald' (his shaved stubble is painted into the scalp), and the
  // long and tied styles and the wraps (assumption: they are more often a woman's look, and an account that never picked a body reads as a man)
  builtHair: new Set(['Fade', 'Afro', 'Cornrows', 'Durag', 'Buzz', 'Cropped', 'Waves', 'High-Top Fade', 'Taper', 'Drop Fade', 'Mohawk', 'Frohawk', 'Spiky', 'Swept', 'Mullet', 'Box Braids', 'Locs', 'Twists']),
  // assumption: the three free starters every account is dressed in count as "the outfit", so the modelled one may stand for them in their
  // own colours. A bought or earned garment is a thing a player owns: it keeps today's body.
  outfit: { tops: new Set(['top_lab']), shorts: new Set(['shorts_court']), shoes: new Set(['shoes_flight']) },
  // none yet: the headband stands off this brow, the sleeve cuts into this arm, the chain goes under this collar (pictures, 2026-12-24)
  accessories: new Set(),
};

export interface HeroVerdict { wear: 'own' | 'dress' | null; why: string[] }

const SLOTS = ['tops', 'shorts', 'shoes'] as const;
const COLOUR_OF = { tops: 'jersey', shorts: 'shorts', shoes: 'shoes' } as const;
/** The colours a slot wears when nobody picked one: its garment's own, or a guest's (playerIdentity FALLBACK_PALETTE). */
const GUEST = { jersey: '#00E5FF', shorts: '#0B1220', shoes: '#A855F7', accent: '#FFD700' } as const;
const same = (a: unknown, b: unknown): boolean => String(a ?? '').toUpperCase() === String(b ?? '').toUpperCase();
const HEX = /^#[0-9A-F]{6}$/i;

/** A person's skin colour, as opposed to a blue, a green or a white one: red leads, blue trails. */
export function isSkinHue(hex: string): boolean { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r > g * 1.02 && g > b * 1.02; }

/** The face's options no finished body carries a shape for: the kit body's morph presets and sliders. */
const FACE_SHAPED = ['faceShape', 'eyeShape', 'brows', 'mouth', 'nose'] as const;
const slid = (f: FaceConfig): string[] => Object.entries(f.sliders ?? {}).filter(([, v]) => Number(v) > 0.001).map(([k]) => k);
const framed = (id: PlayerIdentity): boolean => [id.proportions?.heightScale, id.proportions?.buildScale].some((v) => v != null && Math.abs(v - 1) > 1e-3);
/** What the Creator doc puts on a body, beyond colours and hair (both shown). */
function docExtras(id: PlayerIdentity): string[] {
  const d = id.creator; if (!d) return [];
  const out: string[] = [];
  if (d.parts.length) out.push('Creator parts');
  if (d.paint.some((l) => !l.hidden)) out.push('body paint');
  if (hasSkinMarks(d.skin)) out.push('skin marks');
  if (d.clothes?.length) out.push('Creator clothes');
  if (Object.keys(d.shape.face).length) out.push('a sculpted face');
  if (Object.keys(d.shape.body).length || Object.keys(d.shape.girth ?? {}).length) out.push('a sculpted body');
  if (d.flags.suit) out.push('a full suit');
  if (Object.values(d.flags.hide ?? {}).some(Boolean)) out.push('hidden body parts');
  if (Object.keys(d.eyes ?? {}).length) out.push('special eyes');
  return out;
}

/** True when this look is what an account is born with: nobody chose anything in it. The equipped card's own accent is not a choice of
 *  look (it colours the player ring); it is left out. */
export function neverChanged(id: PlayerIdentity): boolean {
  const f = id.face, d = defaultFace();
  if ((Object.keys(d) as (keyof FaceConfig)[]).some((k) => k !== 'sliders' && !same(f[k], d[k])) || slid(f).length) return false;
  if (id.body !== 'kit-male' || framed(id) || id.accessories?.length || id.wornParts?.length || docExtras(id).length) return false;
  if (id.creator && (Object.keys(id.creator.colours).length || Object.keys(id.creator.hair ?? {}).length)) return false;
  if (id.jersey && (id.jersey.number > 0 || id.jersey.name)) return false;
  for (const s of SLOTS) { const item = id.wardrobe[s]; if ((item && !FREE_ITEMS.has(item)) || colourChosen(id, s)) return false; }
  return !accentChosen(id);
}
/** Did the player pick this garment's colour? One nobody picked stays as the kit was made (heroOneDress), so changing the skin or the hair never
 *  changes the clothes. `palette`: the colours in force, when a draft lays its own over the saved ones. */
export function colourChosen(id: PlayerIdentity, slot: (typeof SLOTS)[number], palette: PlayerIdentity['palette'] = id.palette): boolean {
  const item = id.wardrobe[slot], c = COLOUR_OF[slot];
  return !same(palette[c], (item && getWearable(item)?.accent) || GUEST[c]);
}
export function accentChosen(id: PlayerIdentity, palette: PlayerIdentity['palette'] = id.palette): boolean { return !same(palette.accent, id.card?.accent ?? GUEST.accent); }

/**
 * Does this player wear the finished body, and how? `paint` false: this device cannot recolour it (heroOnePaint.ts), so only a look
 * nobody chose may.
 */
export function heroOneFor(id: PlayerIdentity | null, can: HeroCan = HERO_ONE_CAN, opts: { paint?: boolean } = {}): HeroVerdict {
  if (!id || id.unread) return { wear: null, why: ['the saved look could not be read'] };
  if (id.body !== can.sex) return { wear: null, why: [id.body === 'scan' ? 'the owner’s scan body' : 'a body no finished one stands for yet'] };
  if (!id.custom && neverChanged(id)) return { wear: 'own', why: [] };
  const why: string[] = [], f = id.face, d = defaultFace();
  if (opts.paint === false) why.push('this device cannot recolour the finished body');
  if (framed(id)) why.push('their own height or build');
  for (const k of FACE_SHAPED) if (!same(f[k], d[k])) why.push(`${k}: ${f[k]}`);
  if (slid(f).length) why.push('face sliders');
  if (!HEX.test(f.skinTone) || !HEX.test(f.hairColor) || !HEX.test(f.eyeColor)) why.push('a colour that is not a hex');
  else if (!isSkinHue(f.skinTone)) why.push('a skin colour no person has');
  why.push(...docExtras(id));
  const x = id.creator?.hair, built = !same(f.hairStyle, can.ownHair) || !!(x?.colour2 || x?.acc?.length || x?.beard);
  if (built && !can.builtHair.has(f.hairStyle)) why.push(`hair: ${f.hairStyle}`);
  if (x?.acc?.length) why.push('hair accessories');
  if (x?.beard) why.push(`beard: ${x.beard}`);
  for (const s of SLOTS) { const item = id.wardrobe[s]; if (item && !can.outfit[s].has(item)) why.push(`${s}: ${item}`); }
  for (const a of id.accessories ?? []) if (!can.accessories.has(a)) why.push(`accessory: ${a}`);
  if (id.wornParts?.length) why.push('a worn part (the Lab Visor)');
  return why.length ? { wear: null, why } : { wear: 'dress', why: [] };
}
