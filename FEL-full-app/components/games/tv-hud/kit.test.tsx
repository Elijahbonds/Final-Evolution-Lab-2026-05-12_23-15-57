// THE IN-GAME KIT (docs/QUALITY-PLAN.md phase 3, 2026-12-26): what the kit draws, held —
//   the score bar is each migrated host's own row, class for class (moving a host onto it moved no pixel);
//   every button a thumb presses in the kit is at least 44 px on its short side;
//   the kit's own colours clear WCAG AA on the card they sit on, for every court's accent;
//   HUD text on the HUD's plate clears AA over a BRIGHT and a DARK court sample, both measured from the game
//   (scripts/probes/quality-p3/states.mts, the 1v1 at Venice, 390 x 844: the brightest 1 % of the frame is sunlit sand
//   rgb(207, 182, 152); the darkest 5 % is rgb(15, 24, 33)). The tones that do NOT clear it are named, as a list that only shrinks.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { COLOR, SEE_THROUGH } from '@/lib/design/tokens';
import { COURT_LOCATIONS } from '@/lib/babylon/nexus/courtLocations';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { IN_GAME_KIT, IN_GAME_KIT_MODES, inGameKitFor } from '@/lib/ui/inGameKit';
import { PAUSE_SHEET_COPY } from '@/lib/ui/pauseSheet';
import { PauseSheet } from '../pause-sheet';
import { PAUSED_HEADLINE } from '../paused-layer';
import { SplashCard, type BootSplashProps } from '../boot-splash';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import {
  COUNTDOWN_GO, HUD_PLATE, HUD_READ_RGB, HUD_RGB, HUD_SCORE_DASH, HUD_TAP_MIN_PX, HUD_TAP_SLOP, HUD_BUTTON_FOCUS, HUD_TAP_SLOP_Y, hudColor, hudTextColor, HUD_TEXT_ALPHA, HudButton, HudCountdown, HudScore, HudSheet, HudTopBar, hudButtonClass, hudTopBarClass,
  HUD_BAR_MID_ATTR, HUD_BAR_MID_WRAPPED, HUD_BAR_SECOND_ROW_PX, HUD_BAR_WRAPPED, HUD_OVER_CINEMA_BARS, HUD_SHEET_MIN_STAGE_PX, hudBarNeedsWrap,
  type HudButtonKind, type HudTone,
} from './index';

const html = (el: ReactElement) => renderToStaticMarkup(el);

// ── colour maths (WCAG 2.x relative luminance) ───────────────────────────────────────────────────────────────────────
type RGB = readonly [number, number, number];
const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const lum = (c: RGB) => { const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const over = (fg: RGB, a: number, bg: RGB): RGB => [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
const ratio = (a: RGB, b: RGB) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const AA = 4.5, AA_LARGE = 3;

describe('colour maths, against known values', () => {
  it('white on black is 21:1, and the app\'s quietest text on its ink is over 4.5:1', () => {
    expect(ratio([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 5);
    expect(ratio(hex(COLOR.textQuiet), hex(COLOR.bg))).toBeGreaterThan(AA);
    expect(ratio([119, 119, 119], [255, 255, 255])).toBeLessThan(AA);   // #777 on white: the textbook near miss (4.48)
  });
});

describe('HudTopBar: the score / clock bar', () => {
  it('is each migrated host\'s own row, class for class', () => {
    expect(hudTopBarClass({ align: 'center' })).toBe('absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3');   // the 1v1
    expect(hudTopBarClass({ layout: 'wrap', align: 'center' })).toBe('absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-3');   // the 3v3
    expect(hudTopBarClass({ gap: true })).toBe('absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-4 py-3');   // the Dunk
    expect(hudTopBarClass({ gap: true, flow: true })).toBe('relative flex items-start justify-between gap-2 px-4 py-3');   // the Dunk, upright zones
    expect(hudTopBarClass({ layout: 'stack' })).toBe('absolute inset-x-0 top-3 z-20');   // 3-Point
    expect(hudTopBarClass()).toBe('absolute inset-x-0 top-0 flex items-start justify-between px-4 py-3');   // the planes, the free run, the kart
    expect(hudTopBarClass({ align: 'stretch' })).toBe('absolute inset-x-0 top-0 flex justify-between px-4 py-3');   // the dunk duel
    expect(hudTopBarClass({ gap: 3 })).toBe('absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-4 py-3');   // the boards, the karate run
    expect(hudTopBarClass({ gap: 2 })).toBe(hudTopBarClass({ gap: true }));   // the scene quiz
  });
  it('keeps the shape app/game-surface.css moves clear of the shell\'s corner (rule 6): the bar\'s classes, or the corner mark on a stack', () => {
    for (const c of [hudTopBarClass(), hudTopBarClass({ layout: 'wrap' }), hudTopBarClass({ align: 'center', gap: true })]) {
      for (const cls of ['absolute', 'inset-x-0', 'top-0', 'justify-between']) expect(c.split(' ')).toContain(cls);
    }
    expect(html(h(HudTopBar, { layout: 'stack' }, 'x'))).toBe('<div data-hud-top-bar="stack" data-hud-clear-corner="" class="absolute inset-x-0 top-3 z-20">x</div>');
    expect(html(h(HudTopBar, { align: 'center' }, 'x'))).toBe('<div data-hud-top-bar="split" class="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3">x</div>');
  });
});

describe('HudScore: the one two-sided score cell', () => {
  it('yours, a faint dash, theirs: both numbers at the 18 px step, in one plate, then the mode\'s own cell', () => {
    const m = html(h(HudScore, { you: 7, them: 5 }, h('span', { 'data-x': '' }, 'clock')));
    expect(m).toMatch(/^<div data-hud-plate="true"/); expect((m.match(/data-hud="scorebug"/g) ?? []).length).toBe(1);
    const order = [m.indexOf('>7<'), m.indexOf(`>${HUD_SCORE_DASH}<`), m.indexOf('>5<'), m.indexOf('data-x')];
    expect(order.every((v, i) => v > -1 && (i === 0 || v > order[i - 1]))).toBe(true);
    expect((m.match(/font-size:calc\(18px/g) ?? m.match(/font-size:18px/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(m).not.toContain('vs');
  });
});

describe('tap targets: at least 44 px in the kit', () => {
  /** The px a Tailwind min-h / min-w / h / w step is (step x 4). */
  const px = (cls: string, prop: string) => { const m = new RegExp(`(?:^|\\s)${prop}-(\\d+(?:\\.\\d+)?)(?:\\s|$)`).exec(cls); return m ? Number(m[1]) * 4 : 0; };
  it('the reader, against a control: a 36 px button fails, a 44 px one passes', () => {
    expect(px('h-9 w-9', 'h')).toBe(36);
    expect(px('grid min-h-11 place-items-center', 'min-h')).toBe(44);
  });
  it.each(['primary', 'secondary', 'quiet'] as HudButtonKind[])('HudButton %s is 48 px tall and at least 48 px wide', (kind) => {
    const cls = hudButtonClass(kind);
    expect(px(cls, 'min-h')).toBe(HUD_TAP_MIN_PX);
    expect(px(cls, 'min-w')).toBeGreaterThanOrEqual(44);
    expect(HUD_TAP_MIN_PX).toBeGreaterThanOrEqual(44);
    expect(html(h(HudButton, { kind }, 'Go'))).toContain(`data-hud-button="${kind}"`);
  });
  it('the gold button is the same size as the others', () => {
    expect(px(hudButtonClass('gold'), 'min-h')).toBe(HUD_TAP_MIN_PX);
    expect(html(h(HudButton, { kind: 'gold' }, 'Next'))).toContain('data-hud-button="gold"');
  });
  it('a plain button is as it was: no zoom, no focus mark, the same class string', () => {
    expect(hudButtonClass('secondary')).toBe('inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border px-5 font-display text-[20px] font-bold uppercase leading-none tracking-[0.06em] transition-colors disabled:opacity-50 border-fel-wire-30 bg-fel-wash-10 text-fel-text hover:bg-fel-wash-15');
    expect(html(h(HudButton, null, 'Go'))).toBe(`<button type="button" data-hud-button="secondary" class="${hudButtonClass('secondary')}">Go</button>`);
    expect(html(h(HudButton, null, 'Go'))).not.toContain('data-focused');
  });
  it('a button that grows with its card (zoom) never goes under 48 px, and its words never under 16 px', () => {
    for (const zoom of ['main', 'side'] as const) {
      const cls = hudButtonClass('secondary', '', { zoom });
      expect(cls).toMatch(/min-h-\[max\(48px,[\d.]+em\)\]/);
      expect(cls).toContain('min-w-12');
      const words = /text-\[length:max\((\d+)px,/.exec(cls)!;
      expect(Number(words[1])).toBeGreaterThanOrEqual(16);
      expect(cls).not.toMatch(/(?:^|\s)min-h-12(?:\s|$)/);   // the fixed step is replaced, not doubled
    }
  });
  it('a button in a pad\'s focus grid says whether it has the focus, and draws the ring when it does', () => {
    const on = html(h(HudButton, { kind: 'primary', focused: true, 'data-end-focus': 'primary' } as never, 'Go'));
    expect(on).toContain('data-end-focus="primary" data-focused="true"');
    expect(html(h(HudButton, { focused: false }, 'Go'))).toContain('data-focused="false"');
    for (const kind of ['primary', 'secondary', 'quiet', 'gold'] as HudButtonKind[]) {
      const cls = hudButtonClass(kind, '', { focusable: true });
      for (const c of HUD_BUTTON_FOCUS.split(' ')) expect(cls.split(' ')).toContain(c);
      expect(cls).toMatch(kind === 'primary' || kind === 'gold' ? /data-\[focused=true\]:ring-white/ : /data-\[focused=true\]:ring-fel-cyan/);
    }
    expect(HUD_BUTTON_FOCUS).toContain('data-[focused=true]:ring-4');
  });
  it('every button the kit\'s pause draws is a kit button', () => {
    const m = html(h(PauseSheet, { onResume: () => {}, kit: { modeId: 'onevone', title: 'ONES', accent: '#22d3ee' } }));
    const buttons = [...m.matchAll(/<button\b[^>]*>/g)].map((b) => b[0]);
    expect(buttons).toHaveLength(3);
    for (const b of buttons) { expect(b).toContain('data-hud-button='); expect(px(/class="([^"]*)"/.exec(b)![1], 'min-h')).toBeGreaterThanOrEqual(44); }
  });
});

describe('contrast: the kit\'s own colours on its card', () => {
  const surface = hex(COLOR.surface);
  const wash = (n: number) => over([255, 255, 255], n / 100, surface);
  it('the steps the kit uses exist on the see-through scale', () => {
    expect(SEE_THROUGH.wash.steps).toEqual(expect.arrayContaining([10, 15]));
    expect(SEE_THROUGH.wire.steps).toEqual(expect.arrayContaining([20, 30]));
    expect(SEE_THROUGH.backdrop.steps).toContain(80);
  });
  it('the three buttons, the title, the footer', () => {
    expect(ratio(hex(COLOR.bg), hex(COLOR.cyan))).toBeGreaterThan(AA);              // primary: ink on the one cyan
    expect(ratio(hex(COLOR.text), wash(10))).toBeGreaterThan(AA);                   // secondary, and its hover
    expect(ratio(hex(COLOR.text), wash(15))).toBeGreaterThan(AA);
    expect(ratio(hex(COLOR.textSoft), surface)).toBeGreaterThan(AA);                // quiet
    expect(ratio(hex(COLOR.textSoft), wash(10))).toBeGreaterThan(AA);
    expect(ratio([255, 255, 255], surface)).toBeGreaterThan(AA);                    // the title
    expect(ratio(hex(COLOR.textDim), surface)).toBeGreaterThan(AA);                 // the footer
  });
  it('the gold main action (a Game Night stop on the end card): ink on gold, and the pad\'s rings against the card', () => {
    expect(ratio(hex(COLOR.bg), hex(COLOR.gold))).toBeGreaterThan(AA);              // gold: ink on the theme's gold
    expect(ratio(hex(COLOR.bg), over(hex(COLOR.gold), 0.9, surface))).toBeGreaterThan(AA);   // and its hover (gold at 90 %)
    // the control: white words on the gold would not do
    expect(ratio([255, 255, 255], hex(COLOR.gold))).toBeLessThan(AA_LARGE);
    // the focus ring is a shape, not words: 3:1 against the card (white round the filled buttons, the cyan round the others)
    expect(ratio([255, 255, 255], surface)).toBeGreaterThan(AA_LARGE);
    expect(ratio(hex(COLOR.cyan), surface)).toBeGreaterThan(AA_LARGE);
  });
  it('the end card\'s tray is darker than the card (black at 45 % over it): the buttons\' words still clear AA there', () => {
    const foot = over([0, 0, 0], 0.45, surface);
    const washOn = (n: number) => over([255, 255, 255], n / 100, foot);
    expect(ratio(hex(COLOR.text), washOn(10))).toBeGreaterThan(AA);                 // All modes, Home
    expect(ratio(hex(COLOR.textSoft), foot)).toBeGreaterThan(AA);                   // More
    expect(ratio(hex(COLOR.bg), hex(COLOR.cyan))).toBeGreaterThan(AA);              // Play again
  });
  it('the mode\'s colour as the eyebrow: every court\'s accent, and the two the hoops cards fall back to', () => {
    const accents = [...Object.values(COURT_LOCATIONS).map((l) => l.tint), '#22d3ee', '#ffb36b'];
    expect(accents.length).toBeGreaterThanOrEqual(7);
    for (const a of accents) expect(ratio(hex(a), surface), a).toBeGreaterThan(AA);
  });
});

describe('tap targets drawn under 44 px keep an invisible 44 px box (owner 2026-12-26, "Yes, all four to 44 px")', () => {
  const src = (f: string) => readFileSync(path.resolve(__dirname, '../../..', f), 'utf8');
  it('the slop is a centred ::before, at least 44 x 44 px and never smaller than the control', () => {
    for (const c of ['relative', 'before:absolute', "before:content-['']", 'before:min-h-11', 'before:h-full', 'before:w-full']) {
      expect(HUD_TAP_SLOP.split(' ')).toContain(c);
      expect(HUD_TAP_SLOP_Y.split(' ')).toContain(c);
    }
    expect(HUD_TAP_SLOP.split(' ')).toContain('before:min-w-11');
    expect(HUD_TAP_SLOP_Y.split(' ')).not.toContain('before:min-w-11');   // up and down only
    expect(11 * 4).toBeGreaterThanOrEqual(44);
  });
  it('1. the start card\'s "Play with your body" (drawn 42 px tall)', () => {
    expect(src('components/games/body-play.tsx')).toMatch(/data-fel-body-play=[\s\S]{0,200}className=\{`\$\{HUD_TAP_SLOP\} rounded-2xl px-6 py-2\.5 /);
  });
  it('2. 3-Point\'s shot-input picker and its other pills (drawn 24 px tall)', () => {
    const o = src('components/games/three-point-options.tsx');
    expect(o).toContain('const pill = (on: boolean, slop: string = HUD_TAP_SLOP) => ({');
    expect(o).toContain('className: `${pillClass} ${slop}`');
    expect((o.match(/<button\b/g) ?? []).length).toBe((o.match(/\{\.\.\.pill\(/g) ?? []).length);   // every button in the file is a pill
  });
  it('2b. the money-rack pills (2026-12-29; the note of 2026-12-28: "44 tall to tap but 32 to 35 wide"): every one 44 px wide, still 24 px tall', () => {
    const o = src('components/games/three-point-options.tsx');
    // the label and the pills are two pieces of a wrapping row; the pills are one row that does not break
    expect(o).toContain('<div className="flex flex-wrap items-center justify-center gap-1.5" role="radiogroup" aria-label="Money rack">');
    const row = /<div className="([^"]*)" data-money-rack-pills>/.exec(o);
    expect(row).not.toBeNull();
    const cls = row![1].split(' ');
    expect(cls).toContain('[&>button]:min-w-11');   // 44 px, the same for OFF and for a number (read on the rig: they were 51 and 31.5 to 34)
    expect(cls).toContain('[&>button]:px-0');       // the 12 px side padding would make OFF wider than a number again
    expect(cls).toContain('gap-1.5');               // 6 px apart, as before
    expect(cls).not.toContain('flex-wrap');         // no pill drops to a row alone
    // a phone held sideways keeps the row it had (350 px of column, 400 needed: pictured): the group dissolves, the pills keep their own widths
    const SIDE = '[@media(orientation:landscape)_and_(max-height:520px)]';
    for (const c of ['contents', '[&>button]:min-w-0', '[&>button]:px-3']) expect(cls).toContain(`${SIDE}:${c}`);
    expect(o).toContain("const pillClass = 'rounded-full border px-3 py-1 transition';");   // px-3 is the pill's own padding, given back there
    // 6 x 44 + 5 x 6 = 294 px: inside the 326 px the row has on a 390 px phone (read on the rig)
    expect(6 * 44 + 5 * 6).toBeLessThanOrEqual(326);
    expect(11 * 4).toBeGreaterThanOrEqual(44);
    // the tap box follows the pill's width (HUD_TAP_SLOP_Y: full width, 44 px tall), so it is 44 x 44 with no overlap at 6 px apart
    expect(o).toContain("{...pill(moneyRack === r, HUD_TAP_SLOP_Y)}");
    expect(HUD_TAP_SLOP_Y).toContain('before:w-full'); expect(HUD_TAP_SLOP_Y).toContain('before:min-h-11');
  });
  it('3. the shell\'s capture dots sideways (drawn 33.9 px): 16 px more up and left, 45.4 px as drawn (already there since 2026-11-19)', () => {
    const css = src('app/game-surface.css');
    const box = /\[data-testid="capture-overflow"\]::before \{([^}]*)\}/.exec(css);
    expect(box).not.toBeNull();
    expect(box![1]).toMatch(/top: -16px;[\s\S]*left: -16px;/);
    expect((44 + 16) * 0.77).toBeGreaterThanOrEqual(44);   // the menu's button is 44 px before the row's 0.77 scale
  });
  it('4. the body-play corner button (drawn 38 px wide): 4 px more each side, 46 px (already there: COMPACT_TAP)', () => {
    const b = src('components/games/body-control.tsx');
    expect(b).toContain("export const COMPACT_TAP = \"relative before:absolute before:inset-y-0 before:-inset-x-[4px] before:content-['']\";");
    expect(b).toMatch(/min-h-11[\s\S]{0,160}\$\{compact \? COMPACT_TAP : /);
    expect(38 + 2 * 4).toBeGreaterThanOrEqual(44);
  });
});

describe('contrast: HUD text on its plate, over a bright and a dark court', () => {
  /** Measured from the game (see the header): sunlit Venice sand, and the court's deep shade. */
  const BRIGHT: RGB = [207, 182, 152];
  const DARK: RGB = [15, 24, 33];
  const plate = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(HUD_PLATE.background)!;
  const plateOn = (court: RGB) => over([Number(plate[1]), Number(plate[2]), Number(plate[3])], Number(plate[4]), court);
  const on = (tone: HudTone, court: RGB, alpha = 1) => ratio(over(HUD_RGB[tone], alpha, plateOn(court)), plateOn(court));

  /** The Rec Gym's floor under the HUD (courts lane, 2026-12-28): brighter than the sand, the brightest court there is. */
  const GYM: RGB = [234, 222, 197];
  it('the plate holds AA over the brightest court: every text tone, heat included, on the Rec Gym floor', () => {
    expect(lum(GYM)).toBeGreaterThan(lum(BRIGHT));
    const text = (tone: HudTone): RGB => (/rgb\((\d+), (\d+), (\d+)\)/.exec(hudTextColor(tone))!.slice(1, 4).map(Number)) as RGB;
    for (const tone of (Object.keys(HUD_RGB) as HudTone[]).filter((t) => t !== 'ink')) expect(ratio(text(tone), plateOn(GYM)), tone).toBeGreaterThanOrEqual(AA);
    expect(on('text', GYM, HUD_TEXT_ALPHA.muted)).toBeGreaterThanOrEqual(AA);
    expect(on('text', GYM, HUD_TEXT_ALPHA.faint)).toBeGreaterThanOrEqual(AA);
    // the least that does it: the plate's alpha is 0.78, and at 0.77 heat is under 4.5:1 there (at the old 0.66 it was 3.0:1)
    expect(Number(plate[4])).toBe(0.78);
    const at = (a: number) => over([Number(plate[1]), Number(plate[2]), Number(plate[3])], a, GYM);
    expect(ratio(HUD_RGB.heat as unknown as RGB, at(0.77))).toBeLessThan(AA);
    expect(ratio(HUD_RGB.heat as unknown as RGB, at(0.66))).toBeLessThan(3.1);
    // still glass: the court shows through
    expect(Number(plate[4])).toBeLessThan(0.8);
  });
  it('the samples are a bright and a dark one', () => {
    expect(lum(BRIGHT)).toBeGreaterThan(0.45);
    expect(lum(DARK)).toBeLessThan(0.02);
  });
  it('body text, its muted and faint steps: AA over both', () => {
    for (const court of [BRIGHT, DARK]) {
      expect(on('text', court)).toBeGreaterThan(AA);
      expect(on('text', court, HUD_TEXT_ALPHA.muted)).toBeGreaterThan(AA);
      expect(on('text', court, HUD_TEXT_ALPHA.faint)).toBeGreaterThan(AA);
    }
  });
  it('the sprint\'s SUB-13 chip when behind (2026-12-29): the text tone at 0.5 was under AA on the plate over the bright courts; the faint step is not', () => {
    // CONTROL (known bad): the old 0.5 measures 4.0 to 4.3:1 over the gym floor and the sand
    for (const court of [GYM, BRIGHT]) { expect(on('text', court, 0.5)).toBeLessThan(AA); expect(on('text', court, 0.5)).toBeGreaterThan(3.9); }
    for (const court of [GYM, BRIGHT, DARK]) expect(on('text', court, HUD_TEXT_ALPHA.faint)).toBeGreaterThanOrEqual(AA);
    expect(HUD_TEXT_ALPHA.faint).toBe(0.62);
  });
  it('the side, score, success and quiet tones: AA over both', () => {
    for (const tone of ['you', 'them', 'score', 'good', 'info'] as HudTone[]) for (const court of [BRIGHT, DARK]) expect(on(tone, court), tone).toBeGreaterThan(AA);
  });
  it('heat clears the large-text bar (3:1) over the bright court, and AA over the dark one', () => {
    expect(on('heat', BRIGHT)).toBeGreaterThan(AA_LARGE);
    expect(on('heat', DARK)).toBeGreaterThan(AA);
  });
  it('danger and power as TEXT are their readable step: AA over both courts (owner 2026-12-26, "Yes, lighten both")', () => {
    // was a FINDING here until that answer: the base tones read 2.71:1 and 2.43:1 on the plate over sunlit sand
    const text = (tone: HudTone): RGB => (/rgb\((\d+), (\d+), (\d+)\)/.exec(hudTextColor(tone))!.slice(1, 4).map(Number)) as RGB;
    const onText = (tone: HudTone, court: RGB) => ratio(text(tone), plateOn(court));
    // the readable steps were chosen on the plate as it was then (alpha 0.66); the plate is 0.78 since 2026-12-28, so those sums
    // are made on the old plate, and the base tones are still under AA on today's plate over the brightest court
    const oldPlate = over([Number(plate[1]), Number(plate[2]), Number(plate[3])], 0.66, BRIGHT);
    const GYM_FLOOR: RGB = [234, 222, 197];
    for (const tone of ['danger', 'power'] as HudTone[]) {
      expect(ratio(HUD_RGB[tone] as unknown as RGB, oldPlate), `${tone}: the base tone is the one that failed`).toBeLessThan(AA_LARGE);
      expect(on(tone, GYM_FLOOR), `${tone}: the base tone still fails over the gym floor`).toBeLessThan(AA);
      expect(text(tone)).toEqual([...HUD_READ_RGB[tone]!]);
      expect(onText(tone, BRIGHT), tone).toBeGreaterThanOrEqual(AA);
      expect(onText(tone, DARK), tone).toBeGreaterThanOrEqual(AA);
    }
    // the least that clears it: one step less toward white (1 %) is under 4.5:1 over the bright court
    const mix = (c: readonly number[], t: number): RGB => [0, 1, 2].map((k) => Math.round(c[k] + (255 - c[k]) * t)) as RGB;
    expect(mix(HUD_RGB.danger, 0.47)).toEqual([...HUD_READ_RGB.danger!]);
    expect(mix(HUD_RGB.power, 0.44)).toEqual([...HUD_READ_RGB.power!]);
    expect(ratio(mix(HUD_RGB.danger, 0.45), oldPlate)).toBeLessThan(AA);
    expect(ratio(mix(HUD_RGB.power, 0.42), oldPlate)).toBeLessThan(AA);
    // on the 0.66 plate only heat was under 4.5:1 there (3.7:1, large text); on the 0.78 plate nothing is
    const under = (Object.keys(HUD_RGB) as HudTone[]).filter((t) => t !== 'ink' && onText(t, BRIGHT) < AA);
    expect(under).toEqual([]);
    expect((Object.keys(HUD_RGB) as HudTone[]).filter((t) => t !== 'ink' && ratio(text(t), oldPlate) < AA)).toEqual(['heat']);
    // the tokens: the same two values in the design tokens (and so in app/theme.css, by lib/design/tokens.test.ts)
    expect(hex(COLOR.crimsonRead)).toEqual([...HUD_READ_RGB.danger!]);
    expect(hex(COLOR.violetRead)).toEqual([...HUD_READ_RGB.power!]);
    // fills, edges and glows keep the base tone
    expect(hudColor('danger')).toBe('rgb(255, 51, 102)');
    expect(hudColor('power')).toBe('rgb(168, 85, 247)');
  });
});

describe('HudSheet and HudCountdown', () => {
  it('the sheet: a dialog with a name, the mode\'s name in the mode\'s colour over the title, the actions, then the aside', () => {
    const m = html(h(HudSheet, { label: 'Paused', title: 'Paused', eyebrow: 'ONES', accent: '#22d3ee', aside: h('span', null, 'controls'), footer: 'Press ESC' }, h(HudButton, { kind: 'primary' }, 'Resume')));
    expect(m).toMatch(/^<div data-hud-sheet="" class="absolute inset-0 z-\[25\] /);
    expect(m).toContain('role="dialog" aria-modal="true" aria-label="Paused"');
    expect(m).toMatch(/data-hud-sheet-eyebrow="true"[^>]*style="color:#22d3ee">ONES</);
    expect(m.indexOf('data-hud-sheet-title')).toBeGreaterThan(m.indexOf('data-hud-sheet-eyebrow'));
    expect(m.indexOf('data-hud-button')).toBeGreaterThan(m.indexOf('data-hud-sheet-title'));
    expect(m.indexOf('data-hud-sheet-aside')).toBeGreaterThan(m.indexOf('data-hud-sheet-footer'));
    expect(m).toContain('overflow-y-auto');   // the aside scrolls inside the card: nothing is cut off
  });
  it('the sheet sits under the shell\'s corner buttons (z 30) and over the HUD\'s own layers (z 20, 21)', () => {
    const z = Number(/z-\[(\d+)\]/.exec(html(h(HudSheet, { label: 'x', title: 'x' }, 'a')))![1]);
    expect(z).toBeGreaterThan(21); expect(z).toBeLessThan(30);
  });
  it('a sheet for a stage shorter than itself covers the screen, over the shell\'s header (z 40); every other sheet is the stage\'s, as it was', () => {
    const stage = html(h(HudSheet, { label: 'x', title: 'x' }, 'a'));
    const screen = html(h(HudSheet, { label: 'x', title: 'x', screen: true }, 'a'));
    expect(stage).toMatch(/^<div data-hud-sheet="" class="absolute inset-0 z-\[25\] /);
    expect(screen).toMatch(/^<div data-hud-sheet="screen" class="fixed inset-0 z-\[60\] /);
    // nothing else differs: the same card, the same padding
    expect(screen.replace('data-hud-sheet="screen" class="fixed inset-0 z-[60] ', 'data-hud-sheet="" class="absolute inset-0 z-[25] ')).toBe(stage);
    expect(html(h(HudSheet, { label: 'x', title: 'x', screen: false }, 'a'))).toBe(stage);
    // the least stage that shows the title and three actions: 64 + 16 around the card, 40 of padding, 14 + 4 + 36, 12, 3 x 48 + 2 x 8
    expect(HUD_SHEET_MIN_STAGE_PX).toBe(64 + 16 + 40 + 14 + 4 + 36 + 12 + 3 * HUD_TAP_MIN_PX + 2 * 8);
    // the pause hands it down, and only when asked
    const paused = (screen?: boolean) => html(h(PauseSheet, { onResume: () => {}, actions: { restart: () => {}, quit: () => {} }, kit: { modeId: 'who_scene_it', title: 'SPOT THE SCENE', accent: 'var(--fel-cyan)', screen } }));
    expect(paused(true)).toContain('data-hud-sheet="screen"');
    expect(paused(false)).toContain('data-hud-sheet=""');
    expect(paused()).toContain('data-hud-sheet=""');
  });
  it('the countdown: the number, then GO! in the mode\'s colour', () => {
    expect(html(h(HudCountdown, { value: 3, accent: '#ffb36b' }))).toMatch(/data-hud-countdown="count"[^>]*>3<\/div>$/);
    expect(html(h(HudCountdown, { value: 3, accent: '#ffb36b' }))).not.toContain('#ffb36b');
    const go = html(h(HudCountdown, { value: 0, accent: '#ffb36b' }));
    expect(go).toContain(`>${COUNTDOWN_GO}</div>`); expect(go).toContain('color:#ffb36b');
    expect(html(h(HudCountdown, { value: undefined }))).toContain(COUNTDOWN_GO);
    expect(go).toContain('font-display'); expect(go).toContain('fel-count');
  });
});

describe('ui.inGameKit: ships ON (owner 2026-12-26, "Yes, on for the four"; the bar-only modes after pictures); 0 is the screen as it was', () => {
  const card = (modeId: string, phase: BootSplashProps['phase'], detail?: number) =>
    html(h(SplashCard, { modeId, title: 'TEST', phase, detail, onStart: () => {}, onRetry: () => {} } as BootSplashProps));
  // the feel panel reads this device's storage: a stand-in window, as tests/fel-quality-phase1 uses
  const g = globalThis as unknown as { window?: unknown };
  const savedWindow = g.window; const store = new Map<string, string>();
  afterEach(() => { resetFeelForTests(); store.clear(); g.window = savedWindow; });
  const withKit = (fn: () => void, value = 1) => {
    if (!g.window) g.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, location: { search: '', pathname: '/play/onevone', href: 'http://x/play/onevone' }, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } } };
    setFeelUser(true); setFeelSession(null);
    expect(setFeelOverride('ui.inGameKit', value)).toBe(value);
    fn();
  };

  it('a 0/1 switch in the catalogue, 1 its module\'s constant', () => {
    const k = FEEL_KNOB_BY_ID.get('ui.inGameKit')!;
    expect(k).toBeDefined();
    expect(IN_GAME_KIT).toBe(1);
    expect([k.def, k.min, k.max, k.step]).toEqual([1, 0, 1, 1]);
    expect(k.source).toBe('lib/ui/inGameKit.ts IN_GAME_KIT');
    expect(k.group).toBe('Screens · phone');
  });
  it('0: every listed mode\'s pause is the tap-to-resume layer and its countdown the card\'s own, as before', () => {
    withKit(() => {
    for (const m of IN_GAME_KIT_MODES) {
      expect(inGameKitFor(m), m).toBe(false);
      const p = card(m, 'paused');
      expect(p, m).toContain(PAUSED_HEADLINE); expect(p, m).not.toContain('data-hud-sheet');
      const c = card(m, 'countdown', 3);
      expect(c, m).toContain('<div class="fel-count text-8xl font-black text-white">3</div>'); expect(c, m).not.toContain('data-hud-countdown');
    }
    }, 0);
  });
  it('1: a listed mode\'s pause is the kit\'s sheet — Resume, Restart, Quit, the controls — and its countdown the kit\'s', () => {
    withKit(() => {
      for (const m of IN_GAME_KIT_MODES) {
        expect(inGameKitFor(m), m).toBe(true);
        const p = card(m, 'paused');
        expect(p, m).toContain('data-hud-sheet'); expect(p, m).toContain('data-pause-sheet'); expect(p, m).not.toContain(PAUSED_HEADLINE);
        expect(p.match(/data-pause-action="(\w+)"/g), m).toEqual(['data-pause-action="resume"', 'data-pause-action="restart"', 'data-pause-action="quit"']);
        for (const w of [PAUSE_SHEET_COPY.title, PAUSE_SHEET_COPY.resume, PAUSE_SHEET_COPY.restart, PAUSE_SHEET_COPY.quit]) expect(p, m).toContain(`>${w}<`);
        expect(p, m).toContain('data-controls-panel');
        expect(p, m).toMatch(/data-hud-sheet-eyebrow="true"[^>]*>TEST</);
        const c = card(m, 'countdown', 3);
        expect(c, m).toContain('data-hud-countdown="count"'); expect(c, m).not.toContain('<div class="fel-count text-8xl font-black text-white">');
      }
    });
  });
  it('as shipped (no override): a listed mode\'s pause is the kit\'s sheet and its countdown the kit\'s', () => {
    for (const m of IN_GAME_KIT_MODES) {
      expect(inGameKitFor(m), m).toBe(true);
      expect(card(m, 'paused'), m).toContain('data-hud-sheet');
      expect(card(m, 'countdown', 3), m).toContain('data-hud-countdown="count"');
    }
    expect(card('tennis', 'paused')).toContain(PAUSED_HEADLINE);   // a mode outside the list
  });
  it('1: a mode outside the list keeps its screens', () => {
    withKit(() => {
      for (const m of ['karate', 'tennis', 'sprint', 'brainbrawl']) {   // the karate run stays outside (owner, 2026-12-29); Spot the Scene joined the list that day, the kart on 2026-12-27
        expect(inGameKitFor(m), m).toBe(false);
        expect(card(m, 'paused'), m).toContain(PAUSED_HEADLINE);
        expect(card(m, 'countdown', 3), m).toContain('<div class="fel-count text-8xl font-black text-white">3</div>');
      }
    });
  });
});

describe('a bar wider than its frame (2026-12-29): the two ends stay on the first row, what sat between them goes under', () => {
  it('the sum: the left gutter, the pieces and the gaps between them against the bar\'s width', () => {
    // CONTROL (known good), the plain kick row as pictured at 390 px: it reaches 11 px into the right gutter and is all on screen, so it stays
    // (read on the rig: the bar 372 px wide, the row from 25 to 376 px of a bar that ends at 381)
    expect(hudBarNeedsWrap([60, 139, 128], 12, 16, 372)).toBe(false);
    expect(16 + 60 + 139 + 128 + 24).toBeGreaterThan(372 - 16);   // (it would not pass a rule that kept the right gutter clear)
    // CONTROL (known bad), the same row with KINETIC in the FLOW plate (47 px more, read on the rig): past the edge
    expect(hudBarNeedsWrap([60, 186, 128], 12, 16, 372)).toBe(true);
    // exactly to the edge is on screen; one px more is not
    expect(hudBarNeedsWrap([100, 100, 100], 12, 32, 356)).toBe(false);
    expect(hudBarNeedsWrap([100, 100, 101], 12, 32, 356)).toBe(true);
    // a cell that is not drawn (width 0) takes no gap; an empty or unmeasured bar never wraps
    expect(hudBarNeedsWrap([100, 0, 0, 100], 12, 32, 244)).toBe(false);
    expect(hudBarNeedsWrap([], 12, 32, 372)).toBe(false);
    expect(hudBarNeedsWrap([500], 12, 32, 0)).toBe(false);
  });
  it('wrapped: the bar\'s rows wrap, the middle box is a full row after the first, and nothing changes size', () => {
    expect(HUD_BAR_WRAPPED.split(' ').slice(0, 2)).toEqual(['flex-wrap', 'gap-y-[8px]']);
    expect(HUD_BAR_MID_WRAPPED).toMatch(/^order-last flex basis-full /);
    expect(HUD_BAR_MID_ATTR).toBe('data-hud-bar-mid');
    for (const c of [HUD_BAR_WRAPPED, HUD_BAR_MID_WRAPPED]) expect(c).not.toMatch(/text-|scale|zoom|shrink(?!-0)/);   // no word is made smaller, nothing is squeezed
    // what a host anchors under a one-row bar moves down by the second row (a 28 px plate row and its 8 px gap)
    expect(HUD_BAR_SECOND_ROW_PX).toBe(36);
    expect(HUD_BAR_WRAPPED.split(' ').slice(2)).toEqual([`[&~.top-12]:mt-[${HUD_BAR_SECOND_ROW_PX}px]`, `[&~.top-14]:mt-[${HUD_BAR_SECOND_ROW_PX}px]`]);
  });
  it('a bar that fits is the markup it always was: the measuring adds nothing to it', () => {
    const plain = html(h(HudTopBar, { fixed: true }, 'x'));
    expect(html(h(HudTopBar, { fixed: true, className: '', barRef: { current: null } }, 'x'))).toBe(plain);
    expect(html(h(HudTopBar, { fixed: true, className: HUD_BAR_WRAPPED }, 'x'))).toBe(plain.replace('py-3"', `py-3 ${HUD_BAR_WRAPPED.replace(/&/g, '&amp;')}"`));
  });
  it('over the cinema bars (lib/babylon/visual/Letterbox.ts, z 1), under every overlay, sheet and card', () => {
    const letterbox = readFileSync(path.resolve(__dirname, '../../../lib/babylon/visual/Letterbox.ts'), 'utf8');
    const barsZ = Number(/z-index:(\d+);/.exec(letterbox)![1]);
    expect(barsZ).toBe(1);
    expect(Number(HUD_OVER_CINEMA_BARS.zIndex)).toBeGreaterThan(barsZ);
    expect(Number(HUD_OVER_CINEMA_BARS.zIndex)).toBeLessThan(8);   // the lowest page overlay (the name tags, z 8); the sheet is 25, the cards 40
  });
});
