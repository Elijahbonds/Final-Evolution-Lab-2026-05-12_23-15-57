// STARTING FACES AND THE MIX (lane/builder-bar, 2026-12-25; owner: "make sure the builder for the features, face, skin, tattoos etc meet the bar").
// Pure data and numbers. A starting face is only values the editor already has (shape weights by name, a tone, eyes, hair, the skin's marks), so
// everything in it can be changed afterwards and it is saved, shared and undone like any other edit.
//
// SHAPES GO BY NAME (faceMorphList). Today's bodies carry the first seven names; the finished bodies carry all of these (docs/CAST-ONE.md). A body
// that lacks a shape ignores it and keeps the value, so a face made today only gains detail on the finished body.
//
// Every face is an adult. They are drawn from many ancestries and called by what the face is like, never by where it is from.

import type { FaceConfig } from '../../closet/wearable-catalog';
import type { BeardStyle, CreatorDoc, CreatorSkin } from './doc';
import { pickHair, withHairExtras } from './hair';
import { sanitizeMorphWeights } from './faceMorphList';
import { TONES, withSkin, type Undertone } from './skin';

/** The finished bodies' nineteen further shapes, with what a player reads. */
export const FINE_SHAPES = {
  noseWide: 'Nose width', noseNarrow: 'Nose slim', noseRounded: 'Nose tip round', noseButton: 'Nose turned up', noseAquiline: 'Nose bridge',
  lipsFull: 'Lips full', mouthWide: 'Mouth width', lipsDefined: 'Lip edge', eyesRound: 'Eyes round', eyesHooded: 'Eyelids heavy', eyesMonolid: 'Eyelids smooth',
  eyesUpturned: 'Eyes tilt up', eyesDownturned: 'Eyes tilt down', jawWide: 'Jaw width', chinLong: 'Chin length', chinStrong: 'Chin strength', cheekbones: 'Cheekbones high', cheeksFull: 'Cheeks full', earsLarge: 'Ears',
  noseFlat: 'Nose bridge low', lipsThin: 'Lips thin', mouthSmall: 'Mouth small', eyesSmall: 'Eyes narrow', jawNarrow: 'Jaw slim', chinShort: 'Chin short', cheeksHollow: 'Cheeks hollow', browLow: 'Brow heavy', earsSmall: 'Ears small',
} as const;
export type Shapes = Record<string, number>;

/** How far a finished head goes when a slider is at its end. The shapes in the files are small steps; these are the ends that still look like a person on both
 *  bodies (judged by eye, him and her, scripts/probes/builder-bar/hair-look.ts with PEOPLE). A shape not named goes as far as the file's own. */
export const SHAPE_ENDS: Readonly<Record<string, number>> = {
  noseWide: 1.7, noseNarrow: 1.5, noseRounded: 2.4, noseButton: 1.5, noseAquiline: 1.35, lipsFull: 1.5, mouthWide: 1.9, lipsDefined: 1.2, eyesRound: 1.5, eyesHooded: 1.9, eyesMonolid: 2.6,
  jawWide: 1.5, chinStrong: 1.8, cheekbones: 1, cheeksFull: 1.3, earsLarge: 2.6, browRaise: 1.3,
};
/** Shapes that are another one turned round: the files need nothing new for them. */
export const SHAPE_TURNED: Readonly<Record<string, readonly [string, number]>> = {
  noseFlat: ['noseAquiline', -0.8], lipsThin: ['lipsFull', -0.55], mouthSmall: ['mouthWide', -1.7], eyesSmall: ['eyesRound', -1.3], jawNarrow: ['jawWide', -1.1], chinShort: ['chinLong', -0.6], cheeksHollow: ['cheeksFull', -1.1], browLow: ['browRaise', -1.3], earsSmall: ['earsLarge', -1.6],
  // (the files have these two the wrong way round: they move the eye's inner corner and leave the outer one, so their "Upturned" drew eyes that fall to the outside. Measured on both heads,
  //  2026-12-27. When a body build sets that right this line goes with it: sliderReach.test.ts fails on either one alone)
  eyesUpturned: ['eyesDownturned', 2.5], eyesDownturned: ['eyesUpturned', 2.5],
};
/** WHERE A NAME DID NOT DO WHAT IT SAYS (measured on both heads, 2026-12-27: sliderReach.test.ts holds them to it). The files' "jawWide" moves the chin and not the jaw behind it, and their
 *  "faceLong" makes the jaw wider and the face no longer. The shapes that do it are in the files under other names; these go along with the slider, as much as is written here at its end.
 *  assumption: the amounts are by eye, on both bodies. */
export const SHAPE_ALSO: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  jawWide: { faceSquare: 0.6 }, jawNarrow: { faceSquare: -0.4, faceHeart: 0.2 }, faceLong: { chinLong: 0.75, faceSquare: -0.75 },
};
/** How far those may go when several sliders ask for the same one. */
const ALSO_ENDS: Readonly<Record<string, readonly [number, number]>> = { faceSquare: [-0.9, 1.25], chinLong: [-0.6, 1.25], faceHeart: [0, 1.15] };
/** What each of a finished head's own shapes is set to, for the sliders as the player left them. */
export function shapeAmounts(s: Readonly<Shapes>): Shapes {
  const out: Shapes = {}; for (const [k, v] of Object.entries(s)) if (!SHAPE_TURNED[k]) out[k] = (out[k] ?? 0) + v * (SHAPE_ENDS[k] ?? 1);
  for (const [k, [of, by]] of Object.entries(SHAPE_TURNED)) if (s[k]) out[of] = (out[of] ?? 0) + s[k] * by;
  for (const [k, more] of Object.entries(SHAPE_ALSO)) if (s[k]) for (const [of, by] of Object.entries(more)) { const [lo, hi] = ALSO_ENDS[of]; out[of] = Math.min(hi, Math.max(lo, (out[of] ?? 0) + s[k] * by)); }
  return out;
}
/** The sliders a body with these shapes has. */
export const slidersOf = (names: readonly string[]): string[] => [...names, ...Object.keys(SHAPE_TURNED).filter((k) => names.includes(SHAPE_TURNED[k][0]) && !names.includes(k))];

/** Shapes that push the same bone or lid: together they may add up to `most`. One slider at full is a person; five at full are not. */
const FAMILIES: readonly { of: readonly string[]; most: number }[] = [
  { of: ['faceLong', 'faceRound', 'faceSquare', 'faceHeart', 'faceDiamond'], most: 1.15 },
  { of: ['noseWide', 'noseNarrow', 'noseRounded', 'noseButton', 'noseAquiline', 'noseFlat'], most: 1.3 },
  { of: ['eyesRound', 'eyesHooded', 'eyesMonolid', 'eyesSmall'], most: 1.1 }, { of: ['eyesUpturned', 'eyesDownturned'], most: 1 },
  { of: ['jawWide', 'faceSquare', 'cheeksFull', 'faceRound'], most: 1.6 }, { of: ['chinLong', 'chinStrong', 'faceLong'], most: 1.8 }, { of: ['jawWide', 'jawNarrow'], most: 1 }, { of: ['lipsFull', 'lipsThin'], most: 1 }, { of: ['mouthWide', 'mouthSmall'], most: 1 }, { of: ['cheeksFull', 'cheeksHollow'], most: 1 }, { of: ['chinLong', 'chinShort'], most: 1 }, { of: ['browRaise', 'browLow'], most: 1 }, { of: ['earsLarge', 'earsSmall'], most: 1 }, { of: ['cheekbones', 'faceDiamond', 'cheeksFull'], most: 1.6 },
];
/** Keep a face human while a slider moves: the one being moved gets what it asks for, its rivals give way. Without `held` all give way alike. */
export function humanShapes(s: Shapes, held?: string): Shapes {
  const out = { ...s };
  for (const { of, most } of FAMILIES) {
    const h = held && of.includes(held) ? Math.min(out[held] ?? 0, most) : 0, rest = of.filter((k) => !(h && k === held) && (out[k] ?? 0) > 0), sum = rest.reduce((a, k) => a + out[k], 0), room = Math.max(0, most - h);
    if (sum > room) for (const k of rest) out[k] = Math.round((out[k] * room / sum) * 1000) / 1000;
  }
  return out;
}

export interface StartFace {
  id: string; label: string; shapes: Shapes; tone: readonly [Undertone, number]; eyes: string;
  /** [style, colour] for him and for her */
  him: readonly [string, string]; her: readonly [string, string];
  beard?: BeardStyle; skin?: CreatorSkin; brows?: string;
}
const BLACK = '#0B0B0B', DARK = '#2B1B0E', BROWN = '#5A351A', LIGHT = '#8D5524', COPPER = '#9A4A22', SAND = '#C9A56A', GREY = '#B0B0B0';
export const START_FACES: readonly StartFace[] = [
  { id: 'broadCalm', label: 'Broad and calm', shapes: { faceSquare: 0.6, jawWide: 0.9, chinStrong: 0.5, noseWide: 1, noseRounded: 0.3, lipsFull: 1, mouthWide: 0.5, eyesSmall: 0.5, browLow: 0.8 }, tone: ['even', 9], eyes: '#3B2A1A', him: ['Waves', BLACK], her: ['Box Braids', BLACK], beard: 'short', skin: { flush: 0.2 } },
  { id: 'longSharp', label: 'Long and sharp', shapes: { faceLong: 0.8, noseNarrow: 0.8, noseAquiline: 0.45, cheekbones: 0.5, chinStrong: 0.5, lipsThin: 0.6, mouthWide: 0.3, cheeksHollow: 0.4 }, tone: ['rosy', 1], eyes: '#3A5A7A', him: ['Swept', SAND], her: ['Long Layered', SAND], skin: { flush: 0.65, moles: 0.3 } },
  { id: 'roundWarm', label: 'Round and warm', shapes: { faceRound: 0.85, noseButton: 0.4, noseRounded: 0.6, cheeksFull: 0.7, lipsFull: 0.3, chinShort: 0.4, mouthSmall: 0.4, eyesRound: 0.3 }, tone: ['golden', 6], eyes: '#3B2A1A', him: ['Curly', DARK], her: ['Curly', DARK], skin: { flush: 0.45, moles: 0.35 } },
  { id: 'cutHigh', label: 'High cheekbones', shapes: { faceDiamond: 0.45, cheekbones: 1, jawNarrow: 1, chinShort: 0.2, eyesUpturned: 1, eyesSmall: 0.3, noseWide: 0.5, noseFlat: 0.4, lipsFull: 0.9, lipsDefined: 0.6, mouthSmall: 0.4 }, tone: ['even', 10], eyes: '#2B1B0E', him: ['Buzz', BLACK], her: ['Cornrows', BLACK], skin: { flush: 0.2 } },
  { id: 'softClear', label: 'Soft and clear', shapes: { faceRound: 0.8, cheeksFull: 0.8, eyesMonolid: 1, eyesUpturned: 0.5, noseFlat: 0.6, noseButton: 0.6, lipsThin: 0.3, mouthSmall: 0.8, chinShort: 0.9, jawNarrow: 0.4, browRaise: 0.6, earsSmall: 0.4 }, tone: ['golden', 2], eyes: '#2B1B0E', him: ['Cropped', BLACK], her: ['Bob', BLACK], skin: { flush: 0.4 } },
  { id: 'strongJaw', label: 'Strong jaw', shapes: { faceSquare: 0.85, jawWide: 0.7, chinStrong: 0.7, eyesHooded: 0.5, noseAquiline: 0.25, browLow: 0.6, lipsThin: 0.4, mouthWide: 0.4 }, tone: ['even', 3], eyes: '#4A6B4A', him: ['Taper', BROWN], her: ['Ponytail', BROWN], beard: 'stubble', skin: { flush: 0.5, lines: 0.2 }, brows: 'Straight' },
  { id: 'copper', label: 'Freckled', shapes: { faceHeart: 0.6, jawNarrow: 0.8, chinShort: 0.3, mouthSmall: 0.6, noseNarrow: 0.7, noseButton: 0.3, cheekbones: 0.5, lipsThin: 0.2, browRaise: 0.6, eyesRound: 0.4, eyesDownturned: 0.3 }, tone: ['rosy', 0], eyes: '#4A6B4A', him: ['Wavy', COPPER], her: ['Wavy', COPPER], skin: { flush: 0.75, freckles: 0.85 } },
  { id: 'proud', label: 'Proud profile', shapes: { faceLong: 0.5, noseAquiline: 0.95, eyesDownturned: 0.5, lipsDefined: 0.4, chinStrong: 0.3, browLow: 0.3, noseWide: 0.2 }, tone: ['golden', 4], eyes: '#5A3B1A', him: ['Swept', BLACK], her: ['Long Layered', BLACK], beard: 'full', skin: { flush: 0.45, moles: 0.4 } },
  { id: 'wideSmile', label: 'Wide mouth', shapes: { faceSquare: 0.3, faceDiamond: 0.3, mouthWide: 1, lipsFull: 0.6, noseWide: 0.6, eyesUpturned: 0.3, chinShort: 0.3, browRaise: 0.3 }, tone: ['rosy', 7], eyes: '#3B2A1A', him: ['Locs', BLACK], her: ['Locs', DARK], skin: { flush: 0.3, freckles: 0.25 } },
  { id: 'steady', label: 'Steady eyes', shapes: { faceSquare: 0.4, faceRound: 0.35, eyesHooded: 0.6, eyesMonolid: 0.4, jawWide: 0.6, noseWide: 0.4, noseFlat: 0.5, browLow: 0.3 }, tone: ['golden', 5], eyes: '#2B1B0E', him: ['Top Knot', BLACK], her: ['Braided Ponytail', BLACK], skin: { flush: 0.35 } },
  { id: 'weathered', label: 'Weathered', shapes: { faceLong: 1, jawNarrow: 0.6, chinLong: 0.3, noseAquiline: 1, noseNarrow: 0.3, eyesDownturned: 1, eyesHooded: 0.6, lipsThin: 1, cheeksHollow: 0.55, cheekbones: 0.5, browLow: 0.5, earsLarge: 0.9 }, tone: ['golden', 4], eyes: '#6B6B6B', him: ['Swept', GREY], her: ['Bob', GREY], beard: 'full', skin: { flush: 0.6, lines: 0.9, moles: 0.5 } },
  { id: 'elder', label: 'Silver', shapes: { faceRound: 0.4, noseWide: 0.9, cheeksFull: 0.3, lipsFull: 0.45, eyesDownturned: 0.6, earsLarge: 0.6, eyesSmall: 0.3 }, tone: ['even', 8], eyes: '#3B2A1A', him: ['Cropped', GREY], her: ['Afro', GREY], beard: 'goatee', skin: { flush: 0.25, lines: 0.75, moles: 0.7 } },
  { id: 'fineSharp', label: 'Fine and sharp', shapes: { faceHeart: 0.85, noseNarrow: 0.8, eyesUpturned: 0.8, cheekbones: 0.55, lipsDefined: 0.6, jawNarrow: 0.6, mouthSmall: 0.3 }, tone: ['even', 6], eyes: '#7A5230', him: ['Twists', BLACK], her: ['Bun', BLACK], skin: { flush: 0.35, moles: 0.25 } },
  { id: 'patched', label: 'Two tones', shapes: { faceRound: 0.7, cheeksFull: 0.7, chinShort: 0.6, jawNarrow: 0.4, noseWide: 0.9, noseFlat: 0.3, lipsFull: 0.8, mouthSmall: 0.2, eyesRound: 0.8, browRaise: 0.6 }, tone: ['even', 7], eyes: '#5A3B1A', him: ['High-Top Fade', BLACK], her: ['Afro Puffs', BLACK], skin: { flush: 0.25, patches: 0.5 } },
  { id: 'heavyBrow', label: 'Deep set', shapes: { faceSquare: 0.6, eyesHooded: 0.75, noseWide: 0.25, noseAquiline: 0.4, chinStrong: 0.5, browLow: 0.9, jawWide: 0.3, eyesSmall: 0.3 }, tone: ['golden', 3], eyes: '#3B2A1A', him: ['Buzz', DARK], her: ['Straight', DARK], beard: 'stubble', skin: { flush: 0.45, stubble: 0.5, scars: ['brow'] } },
  { id: 'open', label: 'Open and bright', shapes: { faceRound: 0.3, eyesRound: 0.75, mouthWide: 0.5, noseButton: 0.3, browRaise: 0.6, lipsFull: 0.3, earsLarge: 0.3 }, tone: ['rosy', 5], eyes: '#5A3B1A', him: ['Afro', DARK], her: ['Twists', DARK], skin: { flush: 0.4, freckles: 0.45 } },
];

type Face = FaceConfig & { creator?: unknown };
/** The presets a shape by name replaces: put back to the untouched face, so nothing pulls against it. */
const PLAIN = { faceShape: 'Oval', eyeShape: 'Almond', mouth: 'Neutral', nose: 'Straight' } as const;

/** Put a starting face on: the face, its skin, eyes, hair and beard. The body, clothes, parts, paint and tattoos stay the player's. */
export function wearFace(face: Face, doc: CreatorDoc, f: StartFace, her: boolean): { face: Partial<FaceConfig>; doc: CreatorDoc } {
  const [hairStyle, hairColor] = her ? f.her : f.him;
  let d = withSkin({ ...doc, shape: { ...doc.shape, face: {} } }, { tone: 2, freckles: 0, moles: 0, patches: 0, lines: 0, stubble: 0, flush: 0, scars: [], seed: 0, ...f.skin, ...(her ? { stubble: 0 } : {}) });
  d = withHairExtras(d, { beard: her ? undefined : f.beard, beardColour: undefined, colour2: undefined, acc: undefined });
  d = pickHair(d, hairStyle);
  return { face: { ...PLAIN, brows: f.brows ?? 'Natural', skinTone: TONES[f.tone[0]][f.tone[1]], eyeColor: f.eyes, hairStyle, hairColor, sliders: sanitizeMorphWeights(humanShapes(f.shapes), false) }, doc: d };
}

const lin = (v: number): number => Math.pow(v / 255, 2.2), byte = (v: number): number => Math.round(Math.pow(v, 1 / 2.2) * 255);
/** Two colours mixed as light, so a mid tone is not muddy. */
export function mixHex(a: string, b: string, t: number): string {
  return `#${[1, 3, 5].map((i) => { const x = lin(parseInt(a.slice(i, i + 2), 16)), y = lin(parseInt(b.slice(i, i + 2), 16)); return byte(x + (y - x) * t).toString(16).padStart(2, '0'); }).join('')}`.toUpperCase();
}
/** Somewhere between two faces: t 0 is the player's own, 1 the other. Shapes and tone move together; hair, eyes and marks stay the player's. */
export function mixFace(own: { shapes: Shapes; tone: string }, other: { shapes: Shapes; tone: string }, t: number): { shapes: Shapes; tone: string } {
  const k = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0)), shapes: Shapes = {};
  for (const n of new Set([...Object.keys(own.shapes), ...Object.keys(other.shapes)])) shapes[n] = (own.shapes[n] ?? 0) * (1 - k) + (other.shapes[n] ?? 0) * k;
  return { shapes: sanitizeMorphWeights(humanShapes(shapes), false), tone: k === 0 ? own.tone : mixHex(own.tone, other.tone, k) };
}
/** How different two faces are (0 the same): the shape distance, for the test that no two starting faces are one person. */
export const faceDistance = (a: Shapes, b: Shapes): number => Math.sqrt([...new Set([...Object.keys(a), ...Object.keys(b)])].reduce((s, k) => s + ((a[k] ?? 0) - (b[k] ?? 0)) ** 2, 0));
