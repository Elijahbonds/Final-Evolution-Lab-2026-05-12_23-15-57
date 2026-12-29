// MOMENT TEXT: ONE RULE (owner, decision card 2026-12-28: "One rule: cyan call, green success, yellow points", always on a plate).
// What is held here: the rule's three tones; how a line's kind is read from its words, against lines the modes really say; that
// HudBanner draws every line on the plate in its kind's colour and takes no colour from a host; and the contrast of the three
// colours on the plate over the three court samples the kit measures with (kit.test.tsx: Venice sand, the deep shade, the Rec Gym).
import { describe, expect, it } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { COLOR } from '@/lib/design/tokens';
import { HUD_MOMENT_KINDS, HUD_MOMENT_TONE, HUD_PLATE, HUD_RGB, HudBanner, MOMENT_SUCCESS_WORDS, MOMENT_THEIRS_IN, hudColor, hudMomentTone, hudTextColor, momentKind, type HudMomentKind } from './index';

const html = (el: ReactElement) => renderToStaticMarkup(el);
type RGB = readonly [number, number, number];
const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const lum = (c: RGB) => { const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const over = (fg: RGB, a: number, bg: RGB): RGB => [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
const ratio = (a: RGB, b: RGB) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const rgb = (css: string): RGB => (/rgba?\((\d+), (\d+), (\d+)/.exec(css)!.slice(1, 4).map(Number)) as unknown as RGB;

describe('the rule', () => {
  it('is three kinds, and each is the theme\'s own colour: cyan call, green success, yellow points', () => {
    expect([...HUD_MOMENT_KINDS]).toEqual(['call', 'success', 'points']);
    expect(HUD_MOMENT_TONE).toEqual({ call: 'you', success: 'good', points: 'score' });
    expect([...HUD_RGB[HUD_MOMENT_TONE.call]]).toEqual([...hex(COLOR.cyan)]);
    expect([...HUD_RGB[HUD_MOMENT_TONE.success]]).toEqual([...hex(COLOR.emerald)]);
    expect([...HUD_RGB[HUD_MOMENT_TONE.points]]).toEqual([...hex(COLOR.gold)]);
  });
});

describe('a line\'s kind, read from its words', () => {
  /** Lines the modes say (lib/babylon/modes), and the kind each must read as. */
  const LINES: [string, HudMomentKind][] = [
    // the owner's two examples
    ['AND ONE', 'call'], ['+3', 'points'],
    // points: the line pays
    ['SWISH +3', 'points'], ['BANK +2 — AND ONE!', 'points'], ['FREE THROW GOOD +1', 'points'], ['RING CHAIN! +250', 'points'], ['HUGE! +1,200', 'points'],
    ['BARRELED! +500', 'points'], ['CLEARED THE YETI +300', 'points'], ['P1 CORRECT +100', 'points'], ['LIFT CABLE GRIND! +500', 'points'], ['12 · MIX +3', 'points'],
    // success: you got it right, no number
    ['GREEN!', 'success'], ['GREEN! — WIDE OPEN', 'success'], ['FADEAWAY — PERFECT!', 'success'], ['PERFECT PARRY!', 'success'], ['PERFECT DODGE — PUNISH!', 'success'],
    ['TOUCHDOWN!', 'success'], ['GOAL!', 'success'], ['WAVE 3 CLEAR · 12 DOWN', 'success'], ['CROWD CLEAR!', 'success'], ['CLEAN RETURN!', 'success'], ['NEW BEST · 4200', 'success'],
    // owner, decision card 2026-12-29 ("Green: they're successes"): SAVED! and STRIKE! were 'call' here until then
    ['SAVED!', 'success'], ['STRIKE!', 'success'], ['HIT!', 'success'], ['CRUSHED!', 'success'], ['SAVED IT!', 'success'],
    ['SAVED! — read it perfectly', 'success'], ['GUARD IMPACT! FREE HIT!', 'success'],
    // …and only with the "!": the same words as a plain report stay calls
    ['SAVED', 'call'], ['SAVED — off his line', 'call'], ['STRIKE — LOOKING · 1 STRIKE', 'call'], ['STRIKE THREE — YOU\'RE OUT', 'call'], ['DIRECT HIT — ACE', 'call'],
    ['HIT BY A SHELL', 'call'], ['YOU HIT THE ROPES!', 'call'], ['THEY HIT THE THREE', 'call'], ['DEBRIS HIT VEGA', 'call'], ['WHITTLED!', 'call'], ['STRIKE STORM', 'call'],
    // calls: what happened, what to do
    ['POSTERIZED — AND ONE!', 'call'], ['YOUR BALL', 'call'], ['ANKLES!', 'call'], ['WAVE 2', 'call'], ['WRONG WAY', 'call'], ['LOW AND FAST', 'call'], ['FIGHT!', 'call'],
    ['PASS TO PLAYER 2', 'call'], ['DEAD HEAT!', 'call'], ['OUT OF TIME · 3200', 'call'], ['412 FT', 'call'],
    // a miss, a penalty, the other side: never green or yellow
    ['MISS', 'call'], ['MISS — TOO SHORT', 'call'], ['MISSED GATE +3s', 'call'], ['ROCK! -50', 'call'], ['SPRINGBOARD — +30% off the pad', 'call'],
    ['THEY SCORE — THROUGH YOUR CONTEST', 'call'], ['THEIR TIP IN! +2', 'call'], ['THEY THREW IT DOWN', 'call'], ['RIVAL SUBSTITUTED — BEHIND YOU!', 'call'],
    // words that only look like the list's
    ['GOAL: GRIND THE PATROL RAIL', 'call'], ['LAND A 800+ COMBO', 'call'], ['GREENLIGHT', 'call'], ['CLEARANCE', 'call'], ['PLAYERS   ◀  2  ▶', 'call'],
  ];
  it.each(LINES)('%s is a %s', (line, kind) => { expect(momentKind(line)).toBe(kind); });
  it('nothing, or not a string: a call', () => {
    for (const v of ['', '   ', null, undefined, false, {}]) expect(momentKind(v)).toBe('call');
  });
  it('the success words are the short list, and each reads as a success by itself', () => {
    expect([...MOMENT_SUCCESS_WORDS]).toEqual(['PERFECT', 'GREEN!', 'GOAL!', 'TOUCHDOWN', 'CORRECT', 'CLEAR', 'CLEARED', 'CLEAN', 'NEW BEST', 'NEW RECORD', 'SAVED!', 'SAVED IT!', 'STRIKE!', 'HIT!', 'CRUSHED!']);
    for (const w of MOMENT_SUCCESS_WORDS) expect(momentKind(w), w).toBe('success');
  });
  it('the other side\'s lines, by host: the same words are a call where the mode says them about the rival (owner 2026-12-29)', () => {
    expect(MOMENT_THEIRS_IN).toEqual({ carnival: ['SAVED!', 'HIT!'], timing: ['PARRIED CLEAR — SAVED'] });
    // the carnival: the keeper saved YOUR shot, the rival hit YOU
    expect(momentKind('SAVED!', 'carnival')).toBe('call');
    expect(momentKind('HIT!', 'carnival')).toBe('call');
    expect(momentKind('hit!', 'carnival')).toBe('call');
    // …and nothing else there changes: exact lines only
    expect(momentKind('PERFECT! +3', 'carnival')).toBe('points');
    expect(momentKind('CLEAN RETURN!', 'carnival')).toBe('success');
    // the timing games: YOUR save as the keeper is green, the keeper's parry of YOUR strike is not (it was green by its CLEAR)
    expect(momentKind('SAVED!', 'timing')).toBe('success');
    expect(momentKind('SAVED! — read it perfectly', 'timing')).toBe('success');
    expect(momentKind('PARRIED CLEAR — SAVED')).toBe('success');   // the control: with no host named the words alone say success
    expect(momentKind('PARRIED CLEAR — SAVED', 'timing')).toBe('call');
    // a host that is not in the table reads the words
    expect(momentKind('SAVED!', 'nobody')).toBe('success');
    expect(hudMomentTone('HIT!', undefined, 'carnival')).toBe('you');
    expect(hudMomentTone('HIT!')).toBe('good');
  });
  it('a stated kind wins over the words (a distance is the result)', () => {
    expect(hudMomentTone('412 FT')).toBe('you');
    expect(hudMomentTone('412 FT', 'points')).toBe('score');
  });
});

describe('HudBanner draws by the rule', () => {
  const call = (m: string) => /<span data-hud-call="([^"]*)"[^>]*style="([^"]*)"/.exec(m)!;
  it.each([['AND ONE!', 'call', 'you'], ['GREEN!', 'success', 'good'], ['SWISH +3', 'points', 'score']] as const)('%s: a %s, in the %s tone, on the plate', (text, kind, tone) => {
    const [, as, style] = call(html(h(HudBanner, { text })));
    expect(as).toBe(kind);
    expect(style).toContain(`color:${hudColor(tone)}`);
    expect(style).toContain(`background:${HUD_PLATE.background}`);
    expect(style).toContain(`border:1px solid ${hudColor(tone, 0.45)}`);
  });
  it('a host named in MOMENT_THEIRS_IN draws the rival\'s line as a call, and its own successes green', () => {
    const [, as, style] = call(html(h(HudBanner, { text: 'SAVED!', host: 'carnival' })));
    expect(as).toBe('call');
    expect(style).toContain(`color:${hudColor('you')}`);
    const mine = call(html(h(HudBanner, { text: 'SAVED!', host: 'timing' })));
    expect(mine[1]).toBe('success');
    expect(mine[2]).toContain(`color:${hudColor('good')}`);
  });
  it('a host can state the kind', () => {
    const [, as, style] = call(html(h(HudBanner, { text: '412 FT', kind: 'points' })));
    expect(as).toBe('points');
    expect(style).toContain(`color:${hudColor('score')}`);
  });
  it('there is no way to take the plate off', () => {
    // the `plate` prop is gone; a stray one (an old call site, a cast) changes nothing
    const m = html(h(HudBanner, { text: 'AND ONE!', ...({ plate: false } as object) }));
    expect(call(m)[2]).toContain(`background:${HUD_PLATE.background}`);
  });
  it('the Studio\'s own tone is marked off the rule, and still sits on the plate', () => {
    const [, as, style] = call(html(h(HudBanner, { text: 'WHAT A POINT!', tone: 'heat' })));
    expect(as).toBe('off-rule');
    expect(style).toContain(`color:${hudColor('heat')}`);
    expect(style).toContain(`background:${HUD_PLATE.background}`);
  });
});

describe('contrast: the three colours on the plate, over the three court samples', () => {
  /** kit.test.tsx's samples: sunlit Venice sand, the court's deep shade (night), the Rec Gym's floor (the brightest court). */
  const COURTS: Record<string, RGB> = { 'Venice sand': [207, 182, 152], night: [15, 24, 33], 'Rec Gym': [234, 222, 197] };
  const plate = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(HUD_PLATE.background)!;
  const plateOn = (court: RGB) => over([Number(plate[1]), Number(plate[2]), Number(plate[3])], Number(plate[4]), court);
  const AA = 4.5;
  it('the measure, against a control: white on black is 21:1, and with no plate cyan on the Rec Gym floor is unreadable', () => {
    expect(ratio([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 5);
    expect(ratio(rgb(hudTextColor('you')), COURTS['Rec Gym'])).toBeLessThan(1.5);   // what the four plate-less hosts drew over a bright court
    expect(ratio(rgb(hudTextColor('you')), COURTS['Venice sand'])).toBeLessThan(2);
  });
  it.each(HUD_MOMENT_KINDS.flatMap((k) => Object.keys(COURTS).map((c) => [k, c] as const)))('%s over %s clears 4.5:1', (kind, court) => {
    expect(ratio(rgb(hudTextColor(HUD_MOMENT_TONE[kind])), plateOn(COURTS[court]))).toBeGreaterThanOrEqual(AA);
  });
  it('the worst case of the nine is over 7:1', () => {
    const all = HUD_MOMENT_KINDS.flatMap((k) => Object.values(COURTS).map((c) => ratio(rgb(hudTextColor(HUD_MOMENT_TONE[k])), plateOn(c))));
    expect(Math.min(...all)).toBeGreaterThan(7);
  });
});
