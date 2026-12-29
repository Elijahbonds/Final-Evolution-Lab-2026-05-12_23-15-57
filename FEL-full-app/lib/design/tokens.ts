// THE DESIGN TOKENS — one set for the app and the TV HUD (A11-06, lane/a11y-design, 2026-10-25).
//
// Before this there were three places a colour could come from and nothing that said which one was the rule:
//   - app/theme.css's --fel-* custom properties (the console identity, measured and written down 2026-09-20),
//   - lib/design/palette.ts (the same accents as hex, for colours built from data: `${accent}14`),
//   - components/games/tv-hud/tokens.ts's HUD_RGB (the HUD's ten tones, eight of them the theme's accents),
// and, in practice, a fourth: ad-hoc Tailwind on every page (`text-white/50`, `bg-[#050505]`, `border-[#00E5FF]/45`).
// The fourth is where the accessibility audit's contrast misses came from: white at 30–45 % on the page ink is 2.5:1
// to 4.46:1, under the WCAG 1.4.3 floor of 4.5:1 for body text.
//
// This module is the set. It re-exports the palette (unchanged), names the surfaces and a TEXT LADDER whose every step
// clears 4.5:1 on every surface the app draws text on (lib/design/tokens.test.ts measures it), adds the two HUD-only
// reads so the HUD's tones have theme names too, and the focus ring. app/theme.css carries each as a --fel-* property
// (held equal by test) and tailwind.config.ts exposes the colours as `fel-*` classes (text-fel-dim, bg-fel-bg,
// border-fel-cyan/45), so a page sweep is a mechanical replacement with the same hex underneath.
//
// NO SIGNED-OFF VALUE CHANGES HERE. The accents, the ink, the surfaces and the HUD tones are the values the owner has
// seen; the text ladder's quiet/soft steps and the focus ring are new.
import { INK, PALETTE, SURFACE } from './palette';

/** Every colour token, as hex. */
export const COLOR = {
  /** The page ink. --fel-bg */
  bg: INK,
  /** The one card material. --fel-surface */
  surface: SURFACE,
  /** A raised panel, a chip. --fel-surface-2 */
  surface2: '#161d27',
  /** A hairline. --fel-line (a border, never a text background) */
  line: '#232c38',

  // THE TEXT LADDER, brightest first. Every step is at least 4.5:1 on bg, surface and surface-2.
  /** Headings and primary copy. --fel-text */
  text: '#f2f5f9',
  /** Body copy under a heading, a lede. --fel-text-soft (new) */
  textSoft: '#c3cad3',
  /** Secondary reads: a label, a count, a caption. --fel-text-dim */
  textDim: '#8b97a5',
  /** The quietest text that still reads: a footer door, a tab at rest. --fel-text-quiet (new) */
  textQuiet: '#7d8794',

  ...PALETTE,

  /** The rival / away side on the HUD (HUD_RGB.them). --fel-them */
  them: '#facc15',
  /** A quiet secondary HUD read (HUD_RGB.info). --fel-info */
  info: '#9ad7ff',

  /** READABLE (2026-11-02): the brand violet and indigo as SMALL TEXT. The accents themselves are 4.28:1 (#A855F7) and
   *  4.03:1 (#7B61FF) on the raised panel, under 4.5:1; these are the same hues, lightened the least that clears 4.5:1 on
   *  every surface (6 % and 9 % toward white). The accents stay for large text, icons and fills. --fel-violet-text,
   *  --fel-indigo-text */
  violetText: '#ad5ff7',
  indigoText: '#876fff',

  /** QUALITY-PLAN phase 3 (owner 2026-12-26, "Yes, lighten both"): crimson and violet as TEXT ON THE GAME HUD'S PLATE. Over a
   *  sunlit court the accents read 2.71:1 and 2.43:1 there; these are the same hues mixed toward white by the least that
   *  clears 4.5:1 (47 % and 44 %). HUD text only (tv-hud/tokens.ts HUD_READ_RGB): fills, edges and the pages keep the accents.
   *  --fel-crimson-read, --fel-violet-read */
  crimsonRead: '#ff93ae',
  violetRead: '#cea0fb',

  /** The keyboard / pad / remote focus ring (the primary-action cyan). --fel-focus (new) */
  focus: PALETTE.cyan,
  /** A working muscle on the exercise demo, and its legend marks. --fel-muscle (new 2026-12-27; was the error crimson) */
  muscle: PALETTE.muscle,   // (named so it sorts before the see-through white scale: see-through.test.ts ORDER)
} as const;

export type ColorToken = keyof typeof COLOR;

/** The CSS custom property that carries each colour token in app/theme.css. */
export const COLOR_VAR: Record<ColorToken, string> = {
  bg: '--fel-bg', surface: '--fel-surface', surface2: '--fel-surface-2', line: '--fel-line',
  text: '--fel-text', textSoft: '--fel-text-soft', textDim: '--fel-text-dim', textQuiet: '--fel-text-quiet',
  cyan: '--fel-cyan', gold: '--fel-gold', ember: '--fel-ember', crimson: '--fel-crimson', emerald: '--fel-emerald',
  violet: '--fel-violet', indigo: '--fel-indigo', them: '--fel-them', info: '--fel-info', focus: '--fel-focus',
  violetText: '--fel-violet-text', indigoText: '--fel-indigo-text', muscle: '--fel-muscle',
  crimsonRead: '--fel-crimson-read', violetRead: '--fel-violet-read',
};

/** The text steps, in order. */
// (no `satisfies` in this file: tailwind.config.ts imports it through jiti, whose transform predates that syntax)
export const TEXT_LADDER: readonly ColorToken[] = ['text', 'textSoft', 'textDim', 'textQuiet'];

/** The surfaces text is drawn on. */
export const TEXT_SURFACES: readonly ColorToken[] = ['bg', 'surface', 'surface2'];

/** WCAG 1.4.3 for body text. */
export const BODY_CONTRAST_MIN = 4.5;

/**
 * The Tailwind colour family (`fel-*` classes), from the same hex: `text-fel-dim`, `bg-fel-bg`, `border-fel-cyan/45`.
 * Hex rather than var() so Tailwind's opacity modifier (`/45`) keeps working.
 */
export const TAILWIND_FEL = {
  bg: COLOR.bg, surface: COLOR.surface, 'surface-2': COLOR.surface2, line: COLOR.line,
  text: COLOR.text, soft: COLOR.textSoft, dim: COLOR.textDim, quiet: COLOR.textQuiet,
  cyan: COLOR.cyan, gold: COLOR.gold, ember: COLOR.ember, crimson: COLOR.crimson, emerald: COLOR.emerald,
  violet: COLOR.violet, indigo: COLOR.indigo, them: COLOR.them, info: COLOR.info, focus: COLOR.focus,
  'violet-text': COLOR.violetText, 'indigo-text': COLOR.indigoText, muscle: COLOR.muscle,
} as const;

/**
 * THE SEE-THROUGH SCALE (owner 2026-12-26: "Yes, exact-match tokens"). White and black at an alpha, as tokens.
 *
 * About 5,400 classes were `text-white/60`, `bg-white/5`, `border-white/10`, `bg-black/60`: a colour by hand each time,
 * with no name. These are the same values, named by what they are for. NOTHING IS ROUNDED: a step exists only because
 * that exact alpha was already in use at least 20 times, so `border-white/6` did not become `/5`; it is its own step.
 * An alpha that is not a step here has no token and stays written by hand until the owner picks a step for it.
 *
 *   white     see-through white as TEXT. The lowest step is 50: white under 50 % is under 4.5:1 on the ink.
 *   wash      see-through white as a FILL: a faint surface, a hover, a pressed chip.
 *   wire      see-through white as a LINE: a hairline, a card edge, a divider.
 *   backdrop  see-through black as a FILL: a scrim under a sheet, a caption plate over a picture, an inset well.
 *
 * The number is the alpha in percent. It is in the name for a reason beyond honesty: Tailwind 3.3 writes same-property
 * classes in class-name order, so `fel-wash-10` sorts before `fel-wash-5` exactly as `white/10` sorts before `white/5`,
 * and the family names are chosen to sort after (white, wash, wire) or before (backdrop) every other fel-* colour, as
 * `white` and `black` do. STYLE_GUIDE.md section 1, "The trap".
 */
export const SEE_THROUGH = {
  white: { rgb: '255 255 255', steps: [50, 55, 60, 65, 70, 75, 80, 85, 90] },
  wash: { rgb: '255 255 255', steps: [5, 10, 15] },
  wire: { rgb: '255 255 255', steps: [5, 6, 8, 10, 15, 20, 25, 30] },
  backdrop: { rgb: '0 0 0', steps: [30, 40, 50, 60, 70, 75, 80] },
} as const;

export type SeeThroughFamily = keyof typeof SEE_THROUGH;

/** The Tailwind property each family is for, and the hand-written colour it names (`text-white/60` is `text-fel-white-60`). */
export const SEE_THROUGH_USE: Record<SeeThroughFamily, { property: 'text' | 'bg' | 'border'; raw: 'white' | 'black' }> = {
  white: { property: 'text', raw: 'white' },
  wash: { property: 'bg', raw: 'white' },
  wire: { property: 'border', raw: 'white' },
  backdrop: { property: 'bg', raw: 'black' },
};

/** A see-through token's CSS value, written exactly as Tailwind writes `white/NN`: `rgb(255 255 255 / 0.6)`. */
export const seeThrough = (family: SeeThroughFamily, step: number): string => `rgb(${SEE_THROUGH[family].rgb} / ${String(step / 100)})`;

/**
 * The see-through scale as `fel-*` classes: `text-fel-white-60`, `bg-fel-wash-5`, `border-fel-wire-10`, `bg-fel-backdrop-60`.
 * The alpha is in the value, so these take NO opacity modifier (a `/80` written after `text-fel-white-60` would be white at 80 %
 * under the wrong name; lib/design/see-through.test.ts fails one).
 */
export const TAILWIND_FEL_SEE_THROUGH: Record<string, string> = Object.fromEntries(
  (Object.keys(SEE_THROUGH) as SeeThroughFamily[]).flatMap((f) => SEE_THROUGH[f].steps.map((n) => [`${f}-${n}`, seeThrough(f, n)])),
);

/** Every `fel-*` colour class: the solid tokens and the see-through scale. tailwind.config.ts reads this. */
export const TAILWIND_FEL_ALL: Record<string, string> = { ...TAILWIND_FEL, ...TAILWIND_FEL_SEE_THROUGH };

/** The focus ring every keyboard, pad and remote stop draws (2.4.7, and visible on every surface: 1.4.11's 3:1). */
export const FOCUS_RING = { width: 2, offset: 2, color: COLOR.focus } as const;

/** Radii (px). --fel-r-card, --fel-r-pill */
export const RADIUS = { card: 20, pill: 999 } as const;
