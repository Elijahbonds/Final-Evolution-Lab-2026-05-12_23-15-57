// OUTFITS (owner decision card 2026-12-26, docs/OWNER-DECISIONS.md): a whole, finished set per outfit, with colour and trim choices,
// instead of any shirt with any shorts. This file is the DEFINITION; registry.ts holds the outfits, validate.ts the budget rules,
// wear.ts the pure swap. Nothing here touches Babylon, so the Closet screen, the server and the tests all read the same thing.
//
// HOW AN OUTFIT REACHES A BODY, and why no saved shape changes. A character slot already stores worn items (`equipped`), code-built
// clothes (`doc.clothes`), parts (`doc.parts`) and kit colours (`doc.colours`), and every mode already draws those through
// playerIdentity.applyIdentity. Wearing an outfit WRITES those fields (wear.ts), so the Closet, a share code and every mode show it
// with no new field on the slot, the Profile or the database. Which outfit is worn is read back from the ids of its pieces.
import type { ClothKind, ClothStyle, CreatorCloth, CreatorPart } from '../creator/look/doc';

export const OUTFIT_FAMILIES = ['athletic', 'adventurer', 'fighter', 'streetwear'] as const;
export type OutfitFamily = typeof OUTFIT_FAMILIES[number];
/** Screen names for the family tabs (plain words, not story names). */
export const OUTFIT_FAMILY_LABELS: Record<OutfitFamily, string> = { athletic: 'Pro athletic', adventurer: 'Adventurer', fighter: 'Fighter', streetwear: 'Streetwear' };

/** The four colours a player may change on any outfit. */
export const OUTFIT_CHANNELS = ['primary', 'secondary', 'trim', 'metal'] as const;
export type OutfitChannel = typeof OUTFIT_CHANNELS[number];
export const OUTFIT_CHANNEL_LABELS: Record<OutfitChannel, string> = { primary: 'Main', secondary: 'Second', trim: 'Trim', metal: 'Metal' };
export type OutfitColours = Record<OutfitChannel, string>;

/** The bodies an outfit can be fitted to. The scanned body wears the male set (see registry.ts, "the scanned body"). */
export type OutfitBodyKind = 'male' | 'female';

/** One code-built piece of an outfit: a CreatorCloth whose colours are CHANNELS, so a colour choice recolours the whole set. */
export interface OutfitPiece extends Omit<CreatorCloth, 'id' | 'colour' | 'colour2'> {
  kind: ClothKind; style: ClothStyle;
  colour: OutfitChannel;
  /** the piece's second colour; a trim option may move or remove it */
  colour2?: OutfitChannel;
}
/** One hung piece (a buckle, a strap, a sash tail). `swing` pieces are bendable shapes on their OWN short chain
 *  (lib/babylon/creator/parts/swing.ts): never a bone on the 22-bone body. */
export interface OutfitPart extends Omit<CreatorPart, 'id' | 'colour' | 'colour2'> {
  colour: OutfitChannel;
  colour2?: OutfitChannel;
}

/** How a set is made for one body. */
export type OutfitFit =
  /** built from the body's own surface by the free clothes builder (lib/babylon/creator/clothes), plus worn store items */
  | { kind: 'built'; pieces: readonly OutfitPiece[]; parts?: readonly OutfitPart[]; swing?: readonly OutfitPart[];
      /** THE TAILORED FILE for this body (scripts/avatar/outfits/build.py, docs/OUTFITS.md §6): cut and skinned to this kit body, drawn
       *  IN PLACE OF the built pieces and the hung parts once it has loaded (closet.tailored; lib/babylon/creator/clothes/tailored.ts).
       *  The pieces above stay the record of what is worn (wear.ts) and what is drawn until the file arrives, or if it never does. */
      art?: { url: string; mobileUrl: string };
      /** store items worn with it (kit garments the pieces do not cover, headwear, an accessory) */
      equipped?: Partial<Record<'headwear' | 'tops' | 'shorts' | 'shoes' | 'accessory', string | null>> }
  /** today's kit garments by item id; the channels land on the kit colours */
  | { kind: 'kit'; equipped: Partial<Record<'headwear' | 'tops' | 'shorts' | 'shoes' | 'accessory', string | null>> }
  /** one finished character file whose clothes are modelled in (hero-one). The body is swapped, not dressed. */
  | { kind: 'finished'; url: string; mobileUrl: string;
      /** the material-name prefix each channel tints (heroOne.ts tintFinished); a channel left out cannot be changed on this set */
      tint: Partial<Record<OutfitChannel, readonly string[]>>;
      /** the modes whose player may wear it, and the knob that must be on */
      modes: readonly string[]; knob: string };

/** A trim option: where the second colour goes, per piece kind (none = one colour). */
export interface OutfitTrim { id: string; label: string; tone: Partial<Record<ClothKind, CreatorCloth['tone'] | 'none'>> }

/** What one outfit may cost on one tier, ON TOP OF the bare body (skin, face, hair). Triangles and draws are what is drawn while
 *  it is worn; textureMB is GPU memory (lib/babylon/core/textureBytes.ts), the phone rows' unit. */
export interface OutfitBudget { tris: number; draws: number; textureMB: number }

export type OutfitSource =
  /** built in code from the body: a first pass that stands in until its art arrives */
  | 'code'
  /** today's kit garments */
  | 'kit'
  /** the scripted tailoring pipeline (scripts/avatar/hero-one) */
  | 'tailored'
  /** a base from the owner's 3D art agent, finished here */
  | 'art';

export interface OutfitDef {
  /** stable id, lower case. SAVED-DATA ADJACENT (thumbnails, the brief, the measurements name it): append only. */
  id: string;
  /** two characters [a-z0-9], unique, APPEND ONLY: it is written into the ids of the worn pieces (wear.ts), which ARE saved. */
  code: string;
  family: OutfitFamily;
  /** the screen name. An invented one starts with `[PLACEHOLDER]` until the owner names it (four are named: registry.ts NAMES). */
  name: string;
  source: OutfitSource;
  /** one line for the card */
  blurb: string;
  fits: { male: OutfitFit; female: OutfitFit | null };
  colours: OutfitColours;
  trims: readonly OutfitTrim[];
  budget: { desktop: OutfitBudget; mobile: OutfitBudget };
  /** item ids the account must own to wear it (the free starters count as owned). Empty: free, like every code-built piece. */
  requires: readonly string[];
  /** false: registered and validated, not on the Closet's shelves (its knob or its art is not there yet) */
  offered: boolean;
}

/** What the player chose on an outfit. */
export interface OutfitPick { trim?: string; colours?: Partial<OutfitColours> }
