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
import { defaultFace, getWearable, HAIR_STYLES, type FaceConfig } from '../../closet/wearable-catalog';
import { BEARD_STYLES } from '../../creator/look/doc';
import { hasSkinMarks } from '../../creator/look/skin';
import { ACCESSORY_IDS, type AccessoryId } from './accessoryIds';
import type { HeroBodyKind } from './heroBody';
import type { PlayerIdentity } from './playerIdentity';

/** What one finished body can show. A better body changes this record, not the rule. */
export interface HeroCan {
  /** false: its file is not in the game yet */
  ready?: boolean;
  /** the kit body it stands in for */
  sex: HeroBodyKind;
  /** the catalogue's hair style its own modelled hair stands for */
  ownHair: string;
  /** the style every account starts on (the catalogue's default) shows as its own cut too: see CAST_ONE_CAN */
  startsOwn?: boolean;
  /** the file's own hair is worn on a phone too. Without it a phone wears the library's cut of that name (his phone file's fade is a block with a hard edge) */
  ownHairOnPhone?: boolean;
  /** the file's own hair is worn in dark colours only: its sides are painted black on the skin, and under a fair or bright top they stayed so. In those the library's cut of that name is worn */
  ownHairDark?: boolean;
  /** the styles the code-built hair fits on its head (looked at one by one in 1v1; docs/HERO-CLOSET.md) */
  builtHair: ReadonlySet<string>;
  /** garments with a cut of their own that nothing on this body stands for yet: whoever wears one keeps today's body */
  missing: ReadonlySet<string>;
  /** lane/builder-bar: a height and build of their own (the root's scale, as on today's body) */
  frame?: boolean;
  /** its file carries the 26 face shapes (docs/CAST-ONE.md 7), so a shape, a menu option or a slider shows */
  faces?: boolean;
  /** Creator work: paint, tattoos, skin marks, parts, clothes, a sculpted body, a suit, hidden parts, beads and cuffs in the hair (finishedRef.ts) */
  layers?: boolean;
  /** special eyes: another white, pupil, size or glow */
  eyes?: boolean;
  /** the beards that fit its jaw */
  beards?: ReadonlySet<string>;
  /** worn accessories that sit right on it */
  accessories: ReadonlySet<AccessoryId>;
}

/** hero-one, the 1v1 man. */
export const HERO_ONE_CAN: HeroCan = {
  sex: 'kit-male',
  ownHair: 'Fade', ownHairDark: true,
  // lane/builder-bar, 2026-12-25: every style. The painted stubble comes off with the made cut where the file brings a face without it (`clean`)
  builtHair: new Set(HAIR_STYLES),
  frame: true, faces: true, layers: true, eyes: true, beards: new Set(BEARD_STYLES),
  // Everything a player can own is, on today's body too, a colour and a cut every body has: the
  // Bonds jersey is the kit body's tank, the Glitch Shorts are the Court Shorts' own mesh, an earned item is the body's garment in its colour. The modelled
  // kit wears those colours. assumption: the two store shoes share the modelled shoe, told apart by colour alone.
  missing: new Set(),   // the two jerseys with a cut of their own are let out to this body (finishedPack.ts)
  // cut from this body's own skin (finishedAcc.ts), so they fit it and bend with it
  accessories: new Set(ACCESSORY_IDS),
};

/** Her file's own hair, by name: cornrows drawn back to a tail of braids. It is what a new woman starts with, free, and one tap to go back to; it is in no store list (coordinator, 2026-12-26). A
 *  picked 'Box Braids' is the library's loose braids, as on him, and 'Braided Ponytail' stays the one long braid it was sold as. */
export const OWN_BRAIDS = 'Cornrow Ponytail';
/** cast-one, the finished woman (docs/CAST-ONE.md): her file and her looks are asked for as his are. `startsOwn` (lane/swap-in), assumption: every account
 *  is born with the hair style 'Fade' saved on it, so on a woman's account 'Fade' nearly always means nobody picked a hair style, and she keeps the
 *  braids she was made with. A woman who wants the cut has 'Taper', 'Drop Fade' and 'High-Top Fade'. */
export const CAST_ONE_CAN: HeroCan = { ...HERO_ONE_CAN, sex: 'kit-female', ownHair: OWN_BRAIDS, startsOwn: true, ownHairOnPhone: true, ownHairDark: false };
/** The finished body that stands in for this one, or none. */
export function canFor(kind: HeroBodyKind | null | undefined): HeroCan { return kind === 'kit-female' && CAST_ONE_CAN.ready !== false ? CAST_ONE_CAN : HERO_ONE_CAN; }
/** Does this style show as the hair the body was made with? `picked`: the player picked it (doc.hair.picked), so the style accounts are born with is the
 *  cut it names, and no longer her own hair. */
export function ownsCut(can: HeroCan, style: string, picked = false): boolean { return same(style, can.ownHair) || (!!can.startsOwn && !picked && same(style, defaultFace().hairStyle)); }
/** A dark hair colour: black to mid brown (#6B4423 is; a dyed red, a blue, a blond, a grey are not). assumption: the line, by eye. */
export function darkHair(hex: string | undefined): boolean { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? ''); return !m || Math.max(...m.slice(1).map((x) => parseInt(x, 16))) < 125; }
/** The style a body shows for a saved one: what the Closet names and marks as worn. */
export function styleWorn(can: HeroCan, style: string, picked = false): string { return ownsCut(can, style, picked) ? can.ownHair : style; }

export interface HeroVerdict { wear: 'own' | 'dress' | null; why: string[] }

const SLOTS = ['tops', 'shorts', 'shoes'] as const;
const COLOUR_OF = { tops: 'jersey', shorts: 'shorts', shoes: 'shoes' } as const;
/** The colours a slot wears when nobody picked one: its garment's own, or a guest's (playerIdentity FALLBACK_PALETTE). */
const GUEST = { jersey: '#00E5FF', shorts: '#0B1220', shoes: '#A855F7', accent: '#FFD700' } as const;
const same = (a: unknown, b: unknown): boolean => String(a ?? '').toUpperCase() === String(b ?? '').toUpperCase();
const HEX = /^#[0-9A-F]{6}$/i;

/** A person's skin colour, as opposed to a blue, a green or a white one: red leads, blue trails. */
export function isSkinHue(hex: string): boolean { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r > g * 1.02 && g > b * 1.02; }

/** The face's options that are shapes, not colours: the kit body's morph presets and sliders. */
const FACE_SHAPED = ['faceShape', 'eyeShape', 'brows', 'mouth', 'nose'] as const;
/** What a face option does on today's body: a shape is lost if this body lacks it; the rest has no shape there either (faceMorphs.featureHonesty), so nothing is lost. */
const shapedToday = (k: (typeof FACE_SHAPED)[number], v: string): boolean => k === 'faceShape' || (k === 'brows' && v === 'Arched');
const slid = (f: FaceConfig): string[] => Object.entries(f.sliders ?? {}).filter(([, v]) => Number(v) > 0.001).map(([k]) => k);
const framed = (id: PlayerIdentity): boolean => [id.proportions?.heightScale, id.proportions?.buildScale].some((v) => v != null && Math.abs(v - 1) > 1e-3);
/** What the Creator doc puts on a body, beyond colours and hair (both shown). */
function docExtras(id: PlayerIdentity, can?: HeroCan): string[] {
  const d = id.creator; if (!d) return [];
  const out: string[] = [];
  if (Object.keys(d.eyes ?? {}).length && !can?.eyes) out.push('special eyes');
  if (Object.keys(d.shape.face).length && !can?.faces) out.push('a sculpted face');
  if (can?.layers) return out;
  if (d.parts.length) out.push('Creator parts');
  if (d.paint.some((l) => !l.hidden)) out.push('body paint');
  if (hasSkinMarks(d.skin)) out.push('skin marks');
  if (d.clothes?.length) out.push('Creator clothes');
  if (Object.keys(d.shape.body).length || Object.keys(d.shape.girth ?? {}).length) out.push('a sculpted body');
  if (d.flags.suit) out.push('a full suit');
  if (Object.values(d.flags.hide ?? {}).some(Boolean)) out.push('hidden body parts');
  return out;
}

/** True when this look is what an account is born with: nobody chose anything in it. The equipped card's own accent is not a choice of
 *  look (it colours the player ring); it is left out. */
export function neverChanged(id: PlayerIdentity): boolean {
  const f = id.face, d = defaultFace();
  if ((Object.keys(d) as (keyof FaceConfig)[]).some((k) => k !== 'sliders' && !same(f[k], d[k])) || slid(f).length) return false;
  if (id.body === 'scan' || framed(id) || id.accessories?.length || id.wornParts?.length || docExtras(id).length) return false;
  if (id.creator && (Object.keys(id.creator.colours).length || Object.keys(id.creator.hair ?? {}).length)) return false;
  if (id.jersey && (id.jersey.number > 0 || id.jersey.name)) return false;
  for (const s of SLOTS) { const item = id.wardrobe[s]; if ((item && !FREE_ITEMS.has(item)) || colourChosen(id, s)) return false; }
  return !accentChosen(id);
}
/** Did the player pick this garment's colour? One nobody picked stays as the kit was made (heroOneDress), so changing the skin or the hair never
 *  changes the clothes. `palette`: the colours in force, when a draft lays its own over the saved ones. */
export function colourChosen(id: PlayerIdentity, slot: (typeof SLOTS)[number], palette: PlayerIdentity['palette'] = id.palette): boolean {
  const item = id.wardrobe[slot], c = COLOUR_OF[slot];
  if (item && !FREE_ITEMS.has(item)) return true;   // bought or earned: it shows in its own colour, as on today's body, never as the kit every account is born in
  return !same(palette[c], (item && getWearable(item)?.accent) || GUEST[c]);
}
export function accentChosen(id: PlayerIdentity, palette: PlayerIdentity['palette'] = id.palette): boolean { return !same(palette.accent, id.card?.accent ?? GUEST.accent); }

/**
 * Does this player wear the finished body, and how? `paint` false: this device cannot recolour it (heroOnePaint.ts), so only a look
 * nobody chose may.
 */
export function heroOneFor(id: PlayerIdentity | null, can: HeroCan = canFor(id?.body), opts: { paint?: boolean } = {}): HeroVerdict {
  if (!id || id.unread) return { wear: null, why: ['the saved look could not be read'] };
  if (id.body !== can.sex) return { wear: null, why: [id.body === 'scan' ? 'the owner’s scan body' : 'a body no finished one stands for yet'] };
  if (!id.custom && neverChanged(id)) return { wear: 'own', why: [] };
  const why: string[] = [], f = id.face, d = defaultFace();
  if (opts.paint === false) why.push('this device cannot recolour the finished body');
  if (framed(id) && !can.frame) why.push('their own height or build');
  for (const k of FACE_SHAPED) if (!same(f[k], d[k]) && !can.faces && shapedToday(k, f[k])) why.push(`${k}: ${f[k]}`);
  if (slid(f).length && !can.faces) why.push('face sliders');
  if (!HEX.test(f.skinTone) || !HEX.test(f.hairColor) || !HEX.test(f.eyeColor)) why.push('a colour that is not a hex');
  why.push(...docExtras(id, can));
  const x = id.creator?.hair, built = !ownsCut(can, f.hairStyle, x?.picked) || !!(x?.colour2 || x?.acc?.length || x?.beard);
  if (built && !can.builtHair.has(f.hairStyle)) why.push(`hair: ${f.hairStyle}`);
  if (x?.acc?.length && !can.layers) why.push('hair accessories');
  if (x?.beard && !can.beards?.has(x.beard)) why.push(`beard: ${x.beard}`);
  for (const s of SLOTS) { const item = id.wardrobe[s]; if (item && can.missing.has(item)) why.push(`${s}: ${item}`); }
  for (const a of id.accessories ?? []) if (!can.accessories.has(a)) why.push(`accessory: ${a}`);
  if (id.wornParts?.length && !can.layers) why.push('a worn part (the Lab Visor)');
  return why.length ? { wear: null, why } : { wear: 'dress', why: [] };
}
