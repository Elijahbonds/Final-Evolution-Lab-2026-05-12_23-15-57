/**
 * lib/progress/playerCardFigure.ts — quality wave 12 (ledger pass 5, item #51's open line: "the player card has no 3D look").
 *
 * The card showed the look as colour swatches and the names of what is worn. This is a FIGURE: a small drawn player built from the
 * card's own look (skin tone, hair colour and style, the top, the shorts, the shoes, the headwear, the jersey number), so the
 * card shows the builder character at a glance. It is a DRAWING, not the 3D body: the hoops builder page keeps one engine, and a
 * second one for a card would cost a phone a whole scene. A still taken from the builder's own canvas is the next step and needs
 * a screen to check; this file is what can be built and tested without one.
 *
 * NO PERSONAL DETAILS, BY CONSTRUCTION: the figure is made only from PlayerCardData (lib/progress/playerCard.ts), which is rebuilt
 * field by field from a fixed list. Nothing typed by a person reaches it; the jersey name plate is never read. Where the look has
 * no skin tone or hair colour, the figure uses a flat neutral grey: it never guesses one.
 *
 * It is drawn on the device and is NOT part of what a share sends (the share is the card's words).
 * `progress.playerCardFigure` ships 0: nobody has seen it. Pure.
 */
import { feel } from '@/lib/feel-panel/feel';
import type { PlayerCardData } from './playerCard';

/** progress.playerCardFigure: 1 = the player card draws a small figure of the look (new, unseen); 0 = swatches only, as before. */
export const PROGRESS_PLAYER_CARD_FIGURE = 0;
export const playerCardFigureOn = (): boolean => feel('progress.playerCardFigure', PROGRESS_PLAYER_CARD_FIGURE) >= 0.5;

/** A colour the figure uses where the look does not say: a flat grey, never a guessed skin or hair colour. */
export const FIGURE_NEUTRAL = '#9CA3AF';
/** The kit's colours when nothing is worn in that slot (the card's own dark panel tones). */
export const FIGURE_DEFAULT = { top: '#334155', shorts: '#1F2937', shoes: '#E5E7EB' } as const;

/** How the hair is drawn, from the catalogue's style name. A style this list does not know draws as 'short'. */
export type HairShape = 'none' | 'short' | 'round' | 'long' | 'up' | 'wrap';
export const HAIR_SHAPE: Readonly<Record<string, HairShape>> = {
  Bald: 'none',
  Fade: 'short', Waves: 'short', Buzz: 'short', Cropped: 'short', Cornrows: 'short',
  Afro: 'round', Curly: 'round', 'Afro Puffs': 'round', 'Bantu Knots': 'round',
  'Box Braids': 'long', Locs: 'long', Straight: 'long', Wavy: 'long', Twists: 'long', Ponytail: 'long',
  Bun: 'up',
  Hijab: 'wrap', Durag: 'wrap', Headwrap: 'wrap',
  'High-Top Fade': 'up', 'Top Knot': 'up', 'Space Buns': 'up', Mohawk: 'up', Frohawk: 'up', Spiky: 'up',
  Taper: 'short', 'Drop Fade': 'short', Swept: 'short', Streaks: 'short',
  'Long Layered': 'long', Bob: 'long', Pigtails: 'long', 'Braided Ponytail': 'long', Mullet: 'long',
};

export interface FigureSpec {
  skin: string; hair: string; hairShape: HairShape;
  top: string; shorts: string; shoes: string;
  /** The headwear's colour, or null when none is worn. */
  headwear: string | null;
  /** The accessory's colour (a wristband), or null. */
  accessory: string | null;
  /** The number on the chest, or null. */
  number: number | null;
  /** What a screen reader is told: what is drawn, in the card's own words. Never a name, a place or an age. */
  label: string;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const colour = (v: unknown, fallback: string): string => (typeof v === 'string' && HEX.test(v) ? v.toUpperCase() : fallback);

/** Pure: the figure for a card. Every colour comes from the card or from the fixed fallbacks above. */
export function figureSpec(card: PlayerCardData): FigureSpec {
  const worn = (slot: string): string | null => { const w = card.look.worn.find((x) => x.slot === slot); return w ? colour(w.accent, FIGURE_NEUTRAL) : null; };
  const style = card.look.hairStyle;
  const hairShape: HairShape = style && Object.prototype.hasOwnProperty.call(HAIR_SHAPE, style) ? HAIR_SHAPE[style] : 'short';
  const n = card.look.jerseyNumber;
  const parts: string[] = [];
  if (style) parts.push(`${style} hair`);
  for (const w of card.look.worn) parts.push(w.name);
  if (n !== null) parts.push(`number ${n}`);
  return {
    skin: colour(card.look.skinTone, FIGURE_NEUTRAL),
    hair: colour(card.look.hairColor, FIGURE_NEUTRAL),
    hairShape,
    top: worn('tops') ?? FIGURE_DEFAULT.top,
    shorts: worn('shorts') ?? FIGURE_DEFAULT.shorts,
    shoes: worn('shoes') ?? FIGURE_DEFAULT.shoes,
    headwear: worn('headwear'),
    accessory: worn('accessory'),
    number: typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 99 ? n : null,
    label: parts.length ? `Your player: ${parts.join(', ')}` : 'Your player',
  };
}

/** Black or white, whichever reads on `hex` (for the number on the chest): the WCAG relative luminance, split at 0.5 of the sRGB
 *  contrast crossover (0.179). */
export function inkOn(hex: string): '#000000' | '#FFFFFF' {
  const v = HEX.test(hex) ? hex : '#000000';
  const lin = (i: number) => { const c = parseInt(v.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const l = 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
  return l > 0.179 ? '#000000' : '#FFFFFF';
}
