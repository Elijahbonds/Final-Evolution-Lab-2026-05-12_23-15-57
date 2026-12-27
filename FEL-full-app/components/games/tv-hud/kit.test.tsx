// THE IN-GAME KIT (docs/QUALITY-PLAN.md phase 3, 2026-12-26): what the kit draws, held —
//   the score bar is each migrated host's own row, class for class (moving a host onto it moved no pixel);
//   every button a thumb presses in the kit is at least 44 px on its short side;
//   the kit's own colours clear WCAG AA on the card they sit on, for every court's accent;
//   HUD text on the HUD's plate clears AA over a BRIGHT and a DARK court sample, both measured from the game
//   (scripts/probes/quality-p3/states.mts, the 1v1 at Venice, 390 x 844: the brightest 1 % of the frame is sunlit sand
//   rgb(207, 182, 152); the darkest 5 % is rgb(15, 24, 33)). The tones that do NOT clear it are named, as a list that only shrinks.
import { afterEach, describe, expect, it } from 'vitest';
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
  COUNTDOWN_GO, HUD_PLATE, HUD_RGB, HUD_TAP_MIN_PX, HUD_TEXT_ALPHA, HudButton, HudCountdown, HudSheet, HudTopBar, hudButtonClass, hudTopBarClass,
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
  it('the mode\'s colour as the eyebrow: every court\'s accent, and the two the hoops cards fall back to', () => {
    const accents = [...Object.values(COURT_LOCATIONS).map((l) => l.tint), '#22d3ee', '#ffb36b'];
    expect(accents.length).toBeGreaterThanOrEqual(7);
    for (const a of accents) expect(ratio(hex(a), surface), a).toBeGreaterThan(AA);
  });
});

describe('contrast: HUD text on its plate, over a bright and a dark court', () => {
  /** Measured from the game (see the header): sunlit Venice sand, and the court's deep shade. */
  const BRIGHT: RGB = [207, 182, 152];
  const DARK: RGB = [15, 24, 33];
  const plate = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(HUD_PLATE.background)!;
  const plateOn = (court: RGB) => over([Number(plate[1]), Number(plate[2]), Number(plate[3])], Number(plate[4]), court);
  const on = (tone: HudTone, court: RGB, alpha = 1) => ratio(over(HUD_RGB[tone], alpha, plateOn(court)), plateOn(court));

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
  it('the side, score, success and quiet tones: AA over both', () => {
    for (const tone of ['you', 'them', 'score', 'good', 'info'] as HudTone[]) for (const court of [BRIGHT, DARK]) expect(on(tone, court), tone).toBeGreaterThan(AA);
  });
  it('heat clears the large-text bar (3:1) over the bright court, and AA over the dark one', () => {
    expect(on('heat', BRIGHT)).toBeGreaterThan(AA_LARGE);
    expect(on('heat', DARK)).toBeGreaterThan(AA);
  });
  it('FINDING, held as a list that only shrinks: over the bright court two tones are under 3:1 on the plate', () => {
    // danger (the last-seconds clock, a lost line) reads 2.7:1 and power (a special) 2.4:1 over sunlit sand: under AA even for
    // large text. They pass over the dark court. Reported for the owner (a darker plate under a danger read is a look change);
    // not edited here. If the plate or a tone changes and one clears 3:1, this list must lose it.
    const UNDER_OVER_BRIGHT: HudTone[] = ['danger', 'power'];
    const under = (Object.keys(HUD_RGB) as HudTone[]).filter((t) => t !== 'ink' && on(t, BRIGHT) < AA_LARGE);
    expect(under.sort()).toEqual([...UNDER_OVER_BRIGHT].sort());
    expect(on('danger', BRIGHT)).toBeGreaterThan(2.6);
    expect(on('power', BRIGHT)).toBeGreaterThan(2.3);
    for (const t of UNDER_OVER_BRIGHT) expect(on(t, DARK), t).toBeGreaterThan(AA);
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
  it('the countdown: the number, then GO! in the mode\'s colour', () => {
    expect(html(h(HudCountdown, { value: 3, accent: '#ffb36b' }))).toMatch(/data-hud-countdown="count"[^>]*>3<\/div>$/);
    expect(html(h(HudCountdown, { value: 3, accent: '#ffb36b' }))).not.toContain('#ffb36b');
    const go = html(h(HudCountdown, { value: 0, accent: '#ffb36b' }));
    expect(go).toContain(`>${COUNTDOWN_GO}</div>`); expect(go).toContain('color:#ffb36b');
    expect(html(h(HudCountdown, { value: undefined }))).toContain(COUNTDOWN_GO);
    expect(go).toContain('font-display'); expect(go).toContain('fel-count');
  });
});

describe('ui.inGameKit: ships OFF, and off is the screen as it was', () => {
  const card = (modeId: string, phase: BootSplashProps['phase'], detail?: number) =>
    html(h(SplashCard, { modeId, title: 'TEST', phase, detail, onStart: () => {}, onRetry: () => {} } as BootSplashProps));
  // the feel panel reads this device's storage: a stand-in window, as tests/fel-quality-phase1 uses
  const g = globalThis as unknown as { window?: unknown };
  const savedWindow = g.window; const store = new Map<string, string>();
  afterEach(() => { resetFeelForTests(); store.clear(); g.window = savedWindow; });
  const withKit = (fn: () => void) => {
    if (!g.window) g.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, location: { search: '', pathname: '/play/onevone', href: 'http://x/play/onevone' }, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } } };
    setFeelUser(true); setFeelSession(null);
    expect(setFeelOverride('ui.inGameKit', 1)).toBe(1);
    fn();
  };

  it('a 0/1 switch in the catalogue, 0 its module\'s constant', () => {
    const k = FEEL_KNOB_BY_ID.get('ui.inGameKit')!;
    expect(k).toBeDefined();
    expect(IN_GAME_KIT).toBe(0);
    expect([k.def, k.min, k.max, k.step]).toEqual([0, 0, 1, 1]);
    expect(k.source).toBe('lib/ui/inGameKit.ts IN_GAME_KIT');
    expect(k.group).toBe('Screens · phone');
  });
  it('0: every listed mode\'s pause is the tap-to-resume layer and its countdown the card\'s own, as before', () => {
    for (const m of IN_GAME_KIT_MODES) {
      expect(inGameKitFor(m), m).toBe(false);
      const p = card(m, 'paused');
      expect(p, m).toContain(PAUSED_HEADLINE); expect(p, m).not.toContain('data-hud-sheet');
      const c = card(m, 'countdown', 3);
      expect(c, m).toContain('<div class="fel-count text-8xl font-black text-white">3</div>'); expect(c, m).not.toContain('data-hud-countdown');
    }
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
  it('1: a mode outside the list keeps its screens', () => {
    withKit(() => {
      for (const m of ['karate', 'tennis', 'velocitykart']) {
        expect(inGameKitFor(m), m).toBe(false);
        expect(card(m, 'paused'), m).toContain(PAUSED_HEADLINE);
        expect(card(m, 'countdown', 3), m).toContain('<div class="fel-count text-8xl font-black text-white">3</div>');
      }
    });
  });
});
