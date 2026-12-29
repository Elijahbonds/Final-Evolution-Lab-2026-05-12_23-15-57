'use client';

// THE IN-GAME KIT (docs/QUALITY-PLAN.md phase 3, 2026-12-26; lib/ui/inGameKit.ts for the switch and the migration list).
//
// The TV HUD system already had the readouts (HudPlate, HudChip, Scorebug, ScoreValue), the prompt and the toast (HudLine,
// HudBanner, HudLowerThird), the meters and the safe frame. What every host still wrote by hand, or what was drawn somewhere
// else in another look, is here:
//
//   HudTopBar     THE SCORE / CLOCK BAR. One row at the top of the HudFrame; the host fills it. Three ways to lay it out, each
//                 the classes the hosts already used, so moving a host onto it changes no pixel:
//                   split  (default) first child at the left edge, last at the right — the versus bar (1v1, the Dunk);
//                   wrap   the same, and the chips wrap to a second row on a narrow phone (3v3);
//                   stack  one centred column — the score-attack bar (3-Point: the big score and the clock).
//                 It is the HudFrame's direct child and keeps the `absolute inset-x-0 top-0 … justify-between` shape that
//                 app/game-surface.css moves clear of the shell's corner buttons (rule 6); a stack carries HUD_CLEAR_CORNER.
//   HudButton     THE IN-GAME BUTTON. 48 px tall (the 44 px rule with room), the HUD's face, three weights: `primary` is the
//                 app's one action cyan (the start card's START), `secondary` a glass button, `quiet` an outline. `hudButtonClass`
//                 is the same look for a link.
//   HudSheet      THE IN-GAME SHEET (pause today; any "the game is stopped, choose" screen): a scrim over the whole screen, one
//                 card on the app's card surface, the mode's name in the mode's colour over the sheet's title — the start
//                 card's language (owner 2026-12-26: one button colour, the mode's colour on its title).
//   HudCountdown  THE COUNTDOWN. The number in the HUD's face; GO! in the mode's colour.
//
// PRESENTATION ONLY, like the rest of tv-hud: nothing here reads a mode, a rule, a timer or a feel knob. All colour is a token.
import type { ButtonHTMLAttributes, CSSProperties, ReactNode, RefObject } from 'react';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { HUD_CLEAR_CORNER } from './hud-frame';
import { HudText, ScoreValue, Scorebug } from './scorebug';
import { HUD_TEXT_ALPHA, HUD_TEXT_SHADOW } from './tokens';

// ── The score / clock bar ────────────────────────────────────────────────────────────────────────────────────────────

export type HudTopBarLayout = 'split' | 'wrap' | 'stack';
/** Where the row's items sit against each other when one is taller (a scorebug beside a column of chips). */
export type HudTopBarAlign = 'start' | 'center' | 'stretch';

const BAR_ALIGN: Record<HudTopBarAlign, string> = { start: 'items-start', center: 'items-center', stretch: '' };
/** The bar's own box: full width at the top of the frame, the frame's 16 px gutter and 12 px head-room. */
export const HUD_TOP_BAR_BOX = 'inset-x-0 top-0 flex justify-between px-4 py-3';

/** The class a top bar draws with. Pure, so a test can ask it. */
export function hudTopBarClass({ layout = 'split', align = 'start', gap = false, flow = false, fixed = false, className = '' }: {
  layout?: HudTopBarLayout; align?: HudTopBarAlign; gap?: boolean | 2 | 3; flow?: boolean; fixed?: boolean; className?: string;
} = {}): string {
  if (layout === 'stack') return `absolute inset-x-0 top-3 z-20${className ? ` ${className}` : ''}`;
  const place = flow ? 'relative' : 'absolute inset-x-0 top-0';
  const row = layout === 'wrap' ? 'flex flex-wrap' : 'flex';
  const gaps = layout === 'wrap' ? ' gap-x-2 gap-y-1' : gap === 3 ? ' gap-3' : gap ? ' gap-2' : '';
  // `fixed` (the timing games): the same 12 / 16 px as gap-3 px-4, written in px so the row does not grow with the phone's text size
  if (fixed) return `${place} ${row}${BAR_ALIGN[align] ? ` ${BAR_ALIGN[align]}` : ''} justify-between gap-[12px] px-[16px] py-3${className ? ` ${className}` : ''}`;
  return `${place} ${row}${BAR_ALIGN[align] ? ` ${BAR_ALIGN[align]}` : ''} justify-between${gaps} px-4 py-3${className ? ` ${className}` : ''}`;
}

export function HudTopBar({ children, layout = 'split', align = 'start', gap = false, flow = false, fixed = false, className = '', style, barRef, 'data-bb': bb }: {
  children: ReactNode;
  layout?: HudTopBarLayout;
  align?: HudTopBarAlign;
  /** 8 px between the row's items (a row that can run close on a phone); 3 = 12 px (the combat and board rows). */
  gap?: boolean | 2 | 3;
  /** In the flow of a column the host owns (the Dunk's upright zones), instead of pinned to the frame's top. */
  flow?: boolean;
  className?: string;
  /** A host's own layer order (the karate run lifts its bar over the fight band). */
  style?: CSSProperties;
  /** Gaps and gutters in px (12 / 16), for a row whose readouts are px and must not grow with the phone's text size. */
  fixed?: boolean;
  /** Brain Brawl's own mark on its bar (its tests and probes find the bar by it). */
  'data-bb'?: string;
  /** The bar's element, for a host that measures it (useHudBarFit). */
  barRef?: RefObject<HTMLDivElement>;
}) {
  return (
    <div ref={barRef} data-hud-top-bar={layout} {...(layout === 'stack' ? HUD_CLEAR_CORNER : {})} data-bb={bb} className={hudTopBarClass({ layout, align, gap, flow, fixed, className })} style={style}>
      {children}
    </div>
  );
}

// ── a bar wider than its frame (2026-12-29) ──────────────────────────────────────────────────────────────────────────
// The timing games' bar in its fullest moment (FLOW with KINETIC, a combo, the block chip) is wider than a 390 px phone: 60 to 120 px
// of it, the round and the clock, ran off the right edge (pictured 2026-12-29). A bar that is all on screen is left exactly as it is.
// A bar that is not keeps its two ends on the first row (the score at the left end, the clock or the round at the right end) and moves what
// sits between them to a second row under it. No word, number or size changes; nothing is squeezed.

/** On a bar that did not fit: its rows wrap, 8 px apart; and what the host anchors under a one-row bar (its later siblings at top-12
 *  and top-14) moves down by the second row, so nothing lands on it. */
export const HUD_BAR_WRAPPED = 'flex-wrap gap-y-[8px] [&~.top-12]:mt-[36px] [&~.top-14]:mt-[36px]';
/** On a bar that did not fit: the box that holds what sat between the two ends. A full row of its own, after the first. */
export const HUD_BAR_MID_WRAPPED = 'order-last flex basis-full flex-wrap items-start gap-x-[12px] gap-y-[8px]';
export const HUD_BAR_MID_ATTR = 'data-hud-bar-mid';
/** The second row's height with its gap, in px (a 28 px plate row and the 8 px between the rows). */
export const HUD_BAR_SECOND_ROW_PX = 36;
/** A top bar drawn over the cinema bars (lib/babylon/visual/Letterbox.ts, z 1) of an intro or a replay. Under every overlay, sheet and card. */
export const HUD_OVER_CINEMA_BARS: CSSProperties = { zIndex: 2 };

/**
 * Pure: would one row run off the bar's right edge? `items` are the widths of everything in the row, in px; `leftPx` is the bar's
 * left gutter. The RIGHT gutter is not counted: the plain kick row (points, FLOW, the round, the clock) reaches 11 px into it on a
 * 390 px phone and is all on screen, and a row that is all on screen is left exactly as it is. Only a row that would pass the
 * bar's own edge wraps.
 */
export function hudBarNeedsWrap(items: readonly number[], gapPx: number, leftPx: number, barPx: number): boolean {
  const shown = items.filter((w) => w > 0);
  if (!shown.length || !(barPx > 0)) return false;
  return leftPx + shown.reduce((a, w) => a + w, 0) + gapPx * (shown.length - 1) > barPx;
}

/**
 * Whether the bar must wrap. `contentKey` changes when the bar's words or numbers do (the host builds it from what it draws), so the
 * bar is measured when its content or its width changes and not on every frame. Measured after the first paint: the server's and the
 * first client markup is the one-row bar, as it always was.
 */
export function useHudBarFit(contentKey: string): { ref: RefObject<HTMLDivElement>; wrapped: boolean } {
  const ref = useRef<HTMLDivElement>(null);
  const [wrapped, setWrapped] = useState(false);
  useEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const measure = (): void => {
      const cs = getComputedStyle(bar);
      const gap = parseFloat(cs.columnGap) || 0, left = parseFloat(cs.paddingLeft) || 0;
      // every piece of the one row: the bar's children, with the middle box (when it is up) counted as its own children
      const items: number[] = [];
      for (const el of Array.from(bar.children) as HTMLElement[]) {
        if (el.hasAttribute(HUD_BAR_MID_ATTR)) for (const c of Array.from(el.children) as HTMLElement[]) items.push(c.offsetWidth);
        else items.push(el.offsetWidth);
      }
      setWrapped(hudBarNeedsWrap(items, gap, left, bar.clientWidth));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [contentKey]);
  return { ref, wrapped };
}

// ── the score cell ─────────────────────────────────────────────────────────────────────�
/**
 * ONE SCORE ARRANGEMENT (owner, in-game screens card 2026-12-26: "Yes, one layout, switch it on"). A two-sided score is drawn one
 * way wherever it appears: one plate at the bar's left end, YOURS first, a faint dash, THEIRS, both 18 px (the `stat` step), then
 * the mode's own cell if it has one (the shot clock). The clock or the target goes at the bar's right end; a mode's extra chips
 * sit between. Before this the Dunk wrote "0 vs 0" with a 12 px "vs", the 1v1 and 3v3 "0 – 0". 3-Point is a solo score and keeps its
 * large centred number (the score is the whole screen there): the one named exception, held in kit.scan.test.ts.
 */
export const HUD_SCORE_DASH = '–';
export function HudScore({ you, them, children }: { you: ReactNode; them: ReactNode; children?: ReactNode }) {
  return (
    <Scorebug>
      <ScoreValue value={you} size="stat" />
      <HudText size="stat" alpha={HUD_TEXT_ALPHA.faint}>{HUD_SCORE_DASH}</HudText>
      <ScoreValue value={them} size="stat" />
      {children}
    </Scorebug>
  );
}

// ── The in-game button ───────────────────────────────────────────────────────────────────────────────────────────────

export type HudButtonKind = 'primary' | 'secondary' | 'quiet' | 'gold';
/** The shortest side of anything a thumb presses in the kit, in px (min-h-12). The rule is 44. */
export const HUD_TAP_MIN_PX = 48;

/**
 * HIT SLOP (owner 2026-12-26, "Yes, all four to 44 px"). A control drawn smaller than 44 px keeps its look and gains an
 * invisible box, centred on it, at least 44 x 44 px and never smaller than the control: taps in that box are the control's.
 * The same device as body-control.tsx COMPACT_TAP and the capture menu's box in app/game-surface.css. Not for a control
 * with overflow hidden (the box would be clipped). `HUD_TAP_SLOP_Y` only reaches up and down, for a pill in a tight row.
 */
export const HUD_TAP_SLOP = "relative before:absolute before:left-1/2 before:top-1/2 before:h-full before:min-h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']";
export const HUD_TAP_SLOP_Y = "relative before:absolute before:left-0 before:top-1/2 before:h-full before:min-h-11 before:w-full before:-translate-y-1/2 before:content-['']";

const BUTTON_SIZE = 'min-h-12 min-w-12 px-5 text-[20px]';
const BUTTON_LOOK = 'inline-flex items-center justify-center gap-2 rounded-xl border font-display font-bold uppercase leading-none tracking-[0.06em] disabled:opacity-50';
const BUTTON_BASE = 'inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border px-5 font-display text-[20px] font-bold uppercase leading-none tracking-[0.06em] transition-colors disabled:opacity-50';
const BUTTON_KIND: Record<HudButtonKind, string> = {
  primary: 'border-fel-cyan bg-fel-cyan text-fel-bg hover:bg-fel-cyan/90',
  secondary: 'border-fel-wire-30 bg-fel-wash-10 text-fel-text hover:bg-fel-wash-15',
  quiet: 'border-fel-wire-20 bg-transparent text-fel-soft hover:bg-fel-wash-10',
  // THE GOLD MAIN ACTION (the end screen's tray, owner 2026-12-29): the one action that is a prize, not a routine (the next stop of
  // a Game Night, its results). Same weight as primary, in the theme's gold.
  gold: 'border-fel-gold bg-fel-gold text-fel-bg hover:bg-fel-gold/90',
};

/**
 * A BUTTON THAT SCALES WITH ITS CARD (the end screen, owner 2026-12-29). The end card sets its own font size from the screen
 * (15 px on a phone, 28 px on a TV: the console zoom), so a fixed 48 px button would look small beside a TV's headline. `zoom`
 * sizes the button in the card's em and never below the kit's floor: 48 px tall on a phone, 2.6 em (main) or 2.4 em (side) on a
 * bigger card. `main` is the one main action; `side` is a button that shares a row with others (16 px words on a phone, so three
 * fit across 390 px).
 */
export type HudButtonZoom = 'main' | 'side';
const BUTTON_ZOOM: Record<HudButtonZoom, string> = {
  main: 'min-h-[max(48px,2.6em)] min-w-12 px-[max(20px,1.2em)] text-[length:max(20px,1.15em)]',
  side: 'min-h-[max(48px,2.4em)] min-w-12 px-[max(8px,0.8em)] text-[length:max(16px,0.9em)]',
};
/**
 * THE PAD'S FOCUS RING (the end screen's, kept: owner 2026-12-29). A button that takes `focused` is in a focus grid a pad, a
 * remote or the arrow keys move through: the focused one grows a little and wears a 4 px ring with a dark gap, as the end screen's
 * buttons always have. White on a filled button, the action cyan on the others. The ring follows `data-focused`, which the
 * screen's focus code also writes straight onto the element.
 */
export const HUD_BUTTON_FOCUS = 'outline-none transition-[transform,box-shadow,background-color] duration-150 data-[focused=true]:scale-[1.04] data-[focused=true]:ring-4 data-[focused=true]:ring-offset-2 data-[focused=true]:ring-offset-fel-bg';
const BUTTON_RING: Record<HudButtonKind, string> = {
  primary: 'data-[focused=true]:ring-white', gold: 'data-[focused=true]:ring-white',
  secondary: 'data-[focused=true]:ring-fel-cyan', quiet: 'data-[focused=true]:ring-fel-cyan',
};

/** The kit button's classes (for a link that should look like one). With no options it is the string it always was. */
export const hudButtonClass = (kind: HudButtonKind = 'secondary', className = '', opts: { zoom?: HudButtonZoom; focusable?: boolean } = {}): string => {
  const extra = className ? ` ${className}` : '';
  if (!opts.zoom && !opts.focusable) return `${BUTTON_BASE} ${BUTTON_KIND[kind]}${extra}`;
  const motion = opts.focusable ? `${HUD_BUTTON_FOCUS} ${BUTTON_RING[kind]}` : 'transition-colors';
  return `${BUTTON_LOOK} ${opts.zoom ? BUTTON_ZOOM[opts.zoom] : BUTTON_SIZE} ${motion} ${BUTTON_KIND[kind]}${extra}`;
};

export const HudButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: HudButtonKind;
  /** Size the button in its card's em, never under 48 px (see BUTTON_ZOOM). */
  zoom?: HudButtonZoom;
  /** In a pad / keyboard focus grid: true or false draws the ring's classes and `data-focused`; leave it out for a plain button. */
  focused?: boolean;
}>(
  function HudButton({ kind = 'secondary', zoom, focused, className = '', type = 'button', children, ...rest }, ref) {
    const focusable = focused !== undefined;
    // a plain button keeps its attribute order (kind, class, the caller's); a focusable one writes the caller's id first and the
    // focus mark straight after it, the order the end screen's buttons always had (`data-end-focus="primary" data-focused="true"`)
    if (!focusable) return <button ref={ref} type={type} data-hud-button={kind} className={hudButtonClass(kind, className, { zoom })} {...rest}>{children}</button>;
    return <button ref={ref} type={type} data-hud-button={kind} {...rest} data-focused={focused} className={hudButtonClass(kind, className, { zoom, focusable })}>{children}</button>;
  },
);

// ── The in-game sheet ────────────────────────────────────────────────────────────────────────────────────────────────

/** On the sheet's root: app/game-surface.css lets it cover the whole screen in console view, as the READY card does. */
export const HUD_SHEET_ATTR = 'data-hud-sheet';

/**
 * The sheet. `eyebrow` is the mode's name and `accent` the mode's colour (a CSS colour from the mode's own art; the start
 * card's title is the same two). `aside` is a second column on a wide screen and a block under the actions on a narrow one
 * (the pause's controls): it scrolls inside the card, so nothing is cut off and the actions never leave the screen.
 * Upright the card starts 64 px down, under the shell's capture menu (⋯, top-left, 68 px tall, drawn over every layer); on a short
 * sideways screen it ends 56 px up, over the shell's bottom-centre buttons. A desktop or TV keeps the 64 px at the top: the
 * shell's buttons are along the top there (seen at 1440 x 900: with 16 px the card's edge ran under them).
 */
/** The least stage height, in px, at which the sheet's title and three actions are all on screen without scrolling: 64 px above the
 *  card and 16 under it, the card's 40 px of padding, the eyebrow and the title (14 + 4 + 36), 12, three 48 px buttons 8 px apart. */
export const HUD_SHEET_MIN_STAGE_PX = 346;
/** Where the sheet is anchored: its stage (every mode), or the whole screen for a host whose stage is shorter than the sheet. */
const SHEET_PLACE = { stage: 'absolute inset-0 z-[25]', screen: 'fixed inset-0 z-[60]' } as const;

export function HudSheet({ title, eyebrow, accent, children, aside, footer, label, screen = false, className = '', ...rest }: {
  title: ReactNode;
  eyebrow?: ReactNode;
  accent?: string;
  /** The actions. */
  children: ReactNode;
  aside?: ReactNode;
  /** A quiet line under the actions (how a pad or the body resumes). */
  footer?: ReactNode;
  /** The dialog's accessible name. */
  label: string;
  className?: string;
  /** Cover the whole screen, not the stage: for a stage shorter than HUD_SHEET_MIN_STAGE_PX (Spot the Scene on an upright phone,
   *  232 px), where the sheet could only scroll inside a strip. Off (every other host): the sheet is the stage's, as it was. */
  screen?: boolean;
  'data-pause-sheet'?: boolean;
  /** The end screen's More sheet (components/games/end-screen). */
  'data-end-more'?: boolean;
}) {
  const accentStyle: CSSProperties | undefined = accent ? { color: accent } : undefined;
  return (
    <div {...{ [HUD_SHEET_ATTR]: screen ? 'screen' : '' }} {...rest}
      className={`${SHEET_PLACE[screen ? 'screen' : 'stage']} flex items-center justify-center bg-fel-backdrop-80 px-4 pb-4 pt-16 font-sans [@media(orientation:landscape)_and_(max-height:520px)]:pb-14 [@media(orientation:landscape)_and_(max-height:520px)]:pt-4 ${className}`}>
      {/* overflow-y-auto (pictured 2026-12-27): Spot the Scene's stage is 232 px tall on an upright phone, shorter than the title and
          three buttons; the card scrolls there so Restart and Quit can be reached. Where the card fits, nothing changes. */}
      <div role="dialog" aria-modal="true" aria-label={label}
        className={`flex max-h-full w-full min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain rounded-[20px] border border-fel-line bg-fel-surface p-5 text-fel-text shadow-2xl [scrollbar-width:thin] ${aside ? 'max-w-sm landscape:max-w-3xl landscape:flex-row landscape:items-stretch' : 'max-w-sm'}`}>
        <div className="flex min-w-0 shrink-0 flex-col gap-3 landscape:w-64">
          <div className="flex flex-col gap-1 text-center landscape:text-left">
            {eyebrow != null && eyebrow !== '' && (
              <p data-hud-sheet-eyebrow className="font-display text-[14px] font-bold uppercase leading-none tracking-[0.18em] text-fel-cyan" style={accentStyle}>{eyebrow}</p>
            )}
            <p data-hud-sheet-title className="font-display text-[36px] font-extrabold uppercase leading-none tracking-[0.01em] text-white">{title}</p>
          </div>
          <div className="flex flex-col items-stretch gap-2">{children}</div>
          {footer != null && footer !== false && <div data-hud-sheet-footer className="flex flex-col items-center gap-1 text-center text-[14px] font-medium text-fel-dim landscape:items-start landscape:text-left">{footer}</div>}
        </div>
        {aside != null && aside !== false && (
          <div data-hud-sheet-aside className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain [scrollbar-width:thin]">{aside}</div>
        )}
      </div>
    </div>
  );
}

// ── The countdown ────────────────────────────────────────────────────────────────────────────────────────────────────

/** The word the countdown ends on. */
export const COUNTDOWN_GO = 'GO!';

/** The countdown's number (3, 2, 1) and GO!, re-keyed by the caller so each arrives with the card's own pop (`fel-count`). */
export function HudCountdown({ value, accent, className = 'fel-count' }: { value: number | string | undefined; accent?: string; className?: string }) {
  const go = value === 0 || value === undefined;
  return (
    <div data-hud-countdown={go ? 'go' : 'count'} className={`${className} font-display text-8xl font-extrabold tabular-nums leading-none text-white`}
      style={{ textShadow: HUD_TEXT_SHADOW, ...(go && accent ? { color: accent } : {}) }}>
      {go ? COUNTDOWN_GO : value}
    </div>
  );
}
