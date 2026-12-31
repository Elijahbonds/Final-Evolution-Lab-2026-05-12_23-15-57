// lane/touch-3v3: the 3v3 deck follows the play and the pass fake has a button of its own (hoops.threesDeck, 1 since the owner's answer of 2026-12-31).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { controlRows, controlsSheet } from '@/lib/ui/controlsScreen';
import { LocalInputSource } from '../core/PlayerSlot';
import type { FelInput } from '../core/InputBus';
import { touchHint } from './hudHints';
import { MODE_VERBS } from './modeVerbs';
import { oneVOneDeckSlots, passPressEvents, passSwipeRead, releaseOf, slotSig, PASS_SWIPE_PX, PASS_TAP_MS, type DeckSlot } from './touch2k';
import { BANK_MAX_DIST, BANK_MIN_DIST } from '../core/HoopsMoves';
import { DriftPress, HOOPS_THREES_DECK, THREES_GLASS_M, threesDeckFor, threesDeckProps, threesDeckSlots, type ThreesDeck } from './threesDeck';
import { FOOTBALL_SLING_BUTTON, footballSlingOverrides, slingReadyLabel } from './footballSling';

const DECKS: ThreesDeck[] = ['ball', 'ball-glass', 'mate', 'def', 'ball-board', 'def-board'];
const SLOTS = ['A', 'B', 'X', 'Y'] as const;
const on = (id = 'hoops.threesDeck', v = 1): void => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
afterEach(() => resetFeelForTests());
const src = (p: string): string => readFileSync(path.join(process.cwd(), p), 'utf8');
/** What the game's own reader makes of a press held down (the same wire a pad uses). */
const intentOf = (e: FelInput): Record<string, unknown> => { const s = new LocalInputSource(); s.feed(e); return s.poll() as unknown as Record<string, unknown>; };

describe('the 3v3 deck, by the play', () => {
  it('the read: a shot that is up first, then whose ball it is, then whose hands it is in, then the glass', () => {
    expect(threesDeckFor({ mine: true, me: true, shotUp: false, glass: false })).toBe('ball');
    expect(threesDeckFor({ mine: true, me: true, shotUp: false, glass: true })).toBe('ball-glass');
    expect(threesDeckFor({ mine: true, me: false, shotUp: false, glass: true })).toBe('mate');
    expect(threesDeckFor({ mine: false, me: false, shotUp: false, glass: false })).toBe('def');
    expect(threesDeckFor({ mine: true, me: true, shotUp: true, glass: true })).toBe('ball-board');
    expect(threesDeckFor({ mine: false, me: false, shotUp: true, glass: false })).toBe('def-board');
  });
  it('GLASS hides SCREEN only near the rim, well inside the bank band (most of both wings keep SCREEN)', () => {
    expect(THREES_GLASS_M).toBeLessThan(BANK_MAX_DIST - 2); expect(THREES_GLASS_M).toBeGreaterThan(BANK_MIN_DIST + 2);
    expect(src('lib/babylon/modes/ThreeVThreeMode.ts')).toMatch(/distXZ\(me\.char\.root\.position, RIM_FLOOR\) <= THREES_GLASS_M && inBankBand\(/);
  });
  it('every action can be reached: each has a button in a deck where the game takes it', () => {
    const say = (d: ThreesDeck): string => SLOTS.map((k) => threesDeckSlots(d)[k].label || '-').join(' ');
    expect(Object.fromEntries(DECKS.map((d) => [d, say(d)]))).toEqual({
      ball: 'PASS SCREEN SHOOT POST UP', 'ball-glass': 'PASS GLASS SHOOT POST UP', mate: 'BALL! - SHOOT -',
      def: 'SIT DOWN CHARGE STEAL BLOCK', 'ball-board': '- BOX OUT SHOOT -', 'def-board': '- BOX OUT STEAL BLOCK',
    });
    // and what the game reads from each press, on the wire a pad uses
    const read = (d: ThreesDeck, k: (typeof SLOTS)[number]): Record<string, unknown> => intentOf(threesDeckSlots(d)[k].emit!);
    expect(read('ball', 'Y')).toMatchObject({ brace: true });                       // post up, plant and pivot (and the drift, off the trigger)
    expect(threesDeckSlots('ball').Y.emit).toEqual({ t: 'trigger', side: 'L', value: 1 });
    expect(read('def', 'A')).toMatchObject({ intense: true });                      // sit down
    expect(read('def', 'B')).toMatchObject({ takeCharge: true });
    expect(read('def', 'X')).toMatchObject({ steal: true });
    expect(read('def', 'Y')).toMatchObject({ jump: true });
    for (const d of ['ball-board', 'def-board'] as const) expect(read(d, 'B')).toMatchObject({ brace: true });   // box out
    expect(read('ball-glass', 'B')).toMatchObject({ glass: true });
    expect(read('ball', 'B')).toMatchObject({ screen: true });
    expect(read('ball', 'A')).toMatchObject({ pass: true });
    expect(read('mate', 'A')).toMatchObject({ pass: true });
  });
  it('none can be reached twice: in any deck no two buttons send the same press or carry the same name', () => {
    for (const d of DECKS) {
      const live = SLOTS.map((k) => threesDeckSlots(d)[k]).filter((s) => s.emit);
      expect(new Set(live.map((s) => JSON.stringify(s.emit))).size, d).toBe(live.length);
      expect(new Set(live.map((s) => s.label)).size, d).toBe(live.length);
    }
    // the fake's press is the pad's Y: no button of a deck with the ball sends it, so the swipe is the only way there
    for (const d of ['ball', 'ball-glass'] as const) for (const k of SLOTS) expect(threesDeckSlots(d)[k].emit).not.toMatchObject({ btn: 'Y' });
  });
  it('1v1\'s words and places: the same name in the same slot, but for POST UP (its slot is PASS here)', () => {
    const same = (d: ThreesDeck, o: Parameters<typeof oneVOneDeckSlots>[0], ks: readonly (typeof SLOTS)[number][]): void => {
      for (const k of ks) { const a = threesDeckSlots(d)[k], b = oneVOneDeckSlots(o)[k]; expect([a.label, a.emit, !!a.hold, !!a.latch, a.tag ?? '', a.color], `${d} ${k}`).toEqual([b.label, b.emit, !!b.hold, !!b.latch, b.tag ?? '', b.color]); }
    };
    same('def', 'def', SLOTS); same('def-board', 'def-board', SLOTS); same('ball-board', 'ball-board', SLOTS);
    same('ball', 'ball', ['X']); same('ball-glass', 'ball-glass', ['X', 'B']);
    const post = threesDeckSlots('ball').Y, ones = oneVOneDeckSlots('ball').A;
    expect([post.label, post.emit, post.latch]).toEqual([ones.label, ones.emit, ones.latch]);
  });
  it('PASS, SCREEN and SHOOT send exactly what they send today, as quickly: a deck changes no press that was there', () => {
    const [a, b, x] = MODE_VERBS.threevthree.buttons, s = threesDeckSlots('ball');
    expect([s.A.label, s.A.emit, !!s.A.hold, s.A.swipe]).toEqual([a.label, a.emit, !!a.hold, a.swipe]);
    expect([s.B.label, s.B.emit, !!s.B.hold]).toEqual([b.label, b.emit, !!b.hold]);
    expect([s.X.label, s.X.emit, !!s.X.hold]).toEqual([x.label, x.emit, !!x.hold]);
    expect([threesDeckSlots('mate').A.label, threesDeckSlots('mate').A.emit, threesDeckSlots('mate').A.swipe]).toEqual(['BALL!', a.emit, false]);
    // the shot's button keeps one identity from the ball in hand to the rebound: a held SHOOT is never let go for the player
    expect(new Set(['ball', 'ball-glass', 'mate', 'ball-board'].map((d) => slotSig(threesDeckSlots(d as ThreesDeck).X))).size).toBe(1);
  });
  it('every slot is marked to stay as it is under a finger, and writes every field (nothing of PASS is left under SIT DOWN)', () => {
    for (const d of DECKS) for (const k of SLOTS) {
      const s: DeckSlot = threesDeckSlots(d)[k];
      expect(s.keep, `${d} ${k}`).toBe(true);
      for (const f of ['hold', 'latch', 'swipe', 'swipeFake', 'tag', 'color', 'rev']) expect(f in s, `${d} ${k} ${f}`).toBe(true);
    }
    expect(slotSig(threesDeckSlots('ball', 1).Y)).not.toBe(slotSig(threesDeckSlots('ball', 2).Y));   // a drift lets the toggle go
    expect(slotSig(threesDeckSlots('ball', 1).A)).toBe(slotSig(threesDeckSlots('ball', 2).A));
  });
});

describe('the switch at 0: nothing changes', () => {
  it('ships 1 (the owner, 2026-12-31: "Turn them on"); the panel still has the way back to 0', () => {
    expect(HOOPS_THREES_DECK).toBe(1); expect(FEEL_KNOB_BY_ID.get('hoops.threesDeck')).toMatchObject({ def: 1, min: 0, max: 1 });
    expect(threesDeckProps({ deck: 'def' }).overrides?.A.label).toBe('SIT DOWN');
  });
  it('no deck, whatever the mode names: the host keeps its own BALL! retitle, word for word', () => {
    on('hoops.threesDeck', 0);
    for (const deck of [undefined, 'ball', 'def']) expect(threesDeckProps({ deck })).toEqual({});
    expect(src('components/games/three-v-three-babylon.tsx')).toMatch(/overrides=\{hud\.onBall === false \? \{ A: \{ label: 'BALL!', color: '#fbbf24', swipe: false \} \} : undefined\}\n\s*\{\.\.\.threesDeckProps\(hud\)\}/);
    on(); expect(threesDeckProps({ deck: 'def' }).overrides?.A.label).toBe('SIT DOWN');
    expect(threesDeckProps({ deck: 'nope' })).toEqual({});
    setFeelOverride('touch.deckContext', 0); expect(threesDeckProps({ deck: 'def' })).toEqual({});
  });
  it('the mode names no deck, takes no fake and plants as before unless it is on', () => {
    const M = src('lib/babylon/modes/ThreeVThreeMode.ts');
    expect(M).toMatch(/if \(threesTouchDeckOn\(\)\) putHud\(ctx, \{ deckRev: kin\.drifts, deck: threesDeckFor\(/);
    expect(M).toMatch(/function fakeable\(\): boolean \{\n    return threesDeckOn\(\) && carrierId === 'me'/);
    expect(M).toMatch(/const fakePress = !!meIntent\.jump && fakeable\(\);/);
    // the hold still belongs to the lob: with pass variants on, a held PASS never fakes
    expect(M).toMatch(/meIntent\.passFake && passFakeCooldown <= 0 && !variantsOn\) \|\| \(fakePress && passFakeCooldown <= 0\)/);
    const p = new DriftPress(); p.drifted(); expect(p.mayPlant(true, false)).toBe(true);
    // CHARGE is a real press on defense: with the switch on it is not answered with a refusal about screens; at 0 the line is as it was
    expect(M).toMatch(/if \(threesDeckOn\(\)\) SoundKit\.play\([^\n]*\n\s*else refuse\(ctx, 'NOBODY TO SCREEN FOR ON D'\);/);
  });
  it('the lists and the live hints: the words of the deck that is drawn', () => {
    const t = (d: 'pad' | 'keys' | 'touch'): string => controlsSheet('threevthree', d).lines.join('\n');
    on('hoops.threesDeck', 0);
    const off = { pad: t('pad'), keys: t('keys'), touch: t('touch') };
    for (const d of ['pad', 'keys', 'touch'] as const) expect(off[d], d).not.toMatch(/FAKE(?! ·|,|\))/);
    expect(off.touch).not.toMatch(/POST UP|SIT DOWN|BOX OUT|GLASS|STEAL|CHARGE:/);
    const def = 'STAY IN FRONT OF THE RING · SQUARE (L) POKE · HOLD CIRCLE (K) TAKE THE CHARGE';
    const was = touchHint(def, 'threevthree');
    on();
    for (const d of ['pad', 'keys'] as const) { expect(t(d)).toContain('TRIANGLE (I) with the ball: PASS FAKE'); expect(t(d).replace(/\nTRIANGLE \(I\) with the ball: PASS FAKE/, '')).toBe(off[d]); }
    for (const w of [/swipe sideways = FAKE/, /GLASS:/, /POST UP: tap/, /to PIVOT/, /= DRIFT/, /SIT DOWN: tap/, /STEAL: tap/, /CHARGE: hold/, /BOX OUT: hold/]) expect(t('touch')).toMatch(w);
    expect(t('touch')).not.toMatch(/SHOOT: tap it to POKE|SCREEN: hold/);
    expect(touchHint(def, 'threevthree')).toBe('STAY IN FRONT OF THE RING · TAP STEAL · HOLD CHARGE');
    expect(touchHint('SHOT UP — HOLD L1 (Q) TO BOX OUT YOUR MARK', 'threevthree')).toBe('SHOT UP — HOLD BOX OUT YOUR MARK');
    expect(was).not.toMatch(/STEAL|HOLD CHARGE/);
  });
});

describe('the pass fake: a press no pass can be mistaken for', () => {
  const read = (dx: number, dy: number, ms: number, up = false, fake = true) => passSwipeRead(dy, ms, up, PASS_SWIPE_PX, PASS_TAP_MS, fake ? dx : null);
  it('sideways past the swipe distance is the fake; up, down, a tap and a held press are what they were', () => {
    expect(read(PASS_SWIPE_PX, 3, 20)).toBe('fake'); expect(read(-PASS_SWIPE_PX - 9, 0, 20)).toBe('fake');
    expect(read(5, -PASS_SWIPE_PX, 20)).toBe('lob'); expect(read(-5, PASS_SWIPE_PX, 20)).toBe('bounce');
    expect(read(20, -40, 20)).toBe('lob');                       // a lob that leans is a lob
    expect(read(PASS_SWIPE_PX - 1, 0, 20)).toBeNull(); expect(read(PASS_SWIPE_PX - 1, 0, 20, true)).toBe('tap');
    expect(read(0, 0, PASS_TAP_MS)).toBe('tap');                 // no slower than today: the tap still goes at the tap time
    for (const [dx, dy, ms] of [[40, 0, 20], [40, 0, PASS_TAP_MS], [-60, 5, 10]] as const) expect(read(dx, dy, ms, false, false)).toBe(passSwipeRead(dy, ms, false));
  });
  it('it goes out as BLOCK\'s button and lets it go; the pass reader never sees it', () => {
    const [p, r] = passPressEvents('fake');
    expect(p).toEqual({ t: 'button', btn: 'Y', pressed: true }); expect(r).toEqual(releaseOf(p));
    expect(intentOf(p)).toMatchObject({ jump: true, pass: false, passHeld: false, passFake: false });
    const s = new LocalInputSource(); s.feed({ t: 'button', btn: 'A', pressed: true });   // a real pass, held (the lob), is no fake press
    expect(s.poll()).toMatchObject({ pass: true, passHeld: true, jump: false });
  });
});

describe('the drift keeps its speed while L2 is down', () => {
  it('the press that made the drift does not plant; the next press does', () => {
    const p = new DriftPress();
    expect(p.mayPlant(true, true)).toBe(true);
    p.drifted(); expect(p.mayPlant(true, true)).toBe(false); expect(p.mayPlant(true, true)).toBe(false);
    expect(p.mayPlant(false, true)).toBe(true); expect(p.mayPlant(true, true)).toBe(true);
  });
});

describe('football\'s slingshot and the dance list', () => {
  it('the full meter names the device\'s own button; a phone is never told to press L1', () => {
    expect(FOOTBALL_SLING_BUTTON).toBe(1); expect(FEEL_KNOB_BY_ID.get('touch.footballSling')?.def).toBe(1);
    expect(slingReadyLabel('pad')).toBe('SLINGSHOT READY — L1'); expect(slingReadyLabel('pad', 'xbox')).toBe('SLINGSHOT READY — LB'); expect(slingReadyLabel('keys')).toBe('SLINGSHOT READY — Q');
    on('touch.footballSling', 0); expect(slingReadyLabel('touch')).toBe('SLINGSHOT'); expect(footballSlingOverrides(100)).toBeUndefined();
    resetFeelForTests();   // as it ships
    expect(slingReadyLabel('touch')).toBe('SLINGSHOT READY — SLING');
    expect(footballSlingOverrides(100)?.B).toMatchObject({ label: 'SLING', emit: { t: 'button', btn: 'L1', pressed: true }, hold: false });
    expect(footballSlingOverrides(99)).toEqual({ B: { keep: true } }); expect(footballSlingOverrides(undefined)).toBeUndefined();
    expect(MODE_VERBS.football.buttons.some((b) => (b.emit as { btn?: string } | null)?.btn === 'L1')).toBe(false);   // control: L1 is on no other button
  });
  it('the dance has no answers to give: the pad and the keys name what each button does; the quizzes keep ANSWER', () => {
    const rows = (d: 'pad' | 'keys') => Object.fromEntries(controlRows('dance', d).map((r) => [r.input, r.action]));
    expect(rows('pad')).toMatchObject({ A: 'TAP', B: 'TAP', X: expect.stringMatching(/^FREE DANCE/), Y: expect.stringMatching(/^MATCH/) });
    expect(rows('keys')).toMatchObject({ J: 'TAP', K: 'TAP' });
    for (const d of ['pad', 'keys', 'touch'] as const) expect(JSON.stringify(controlRows('dance', d))).not.toMatch(/ANSWER/);
    expect(JSON.stringify(controlRows('brainbrawl', 'pad'))).toMatch(/ANSWER D/);
  });
});
