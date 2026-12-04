// lane/touch-2k (owner card v14, 2026-12-03: "1v1 touch at the 2K bar"): the pure half — the sprint ring, the floating dribble zone, the pass
// swipe, the 1v1 deck's context slots and the player's layout settings (lib/babylon/ui/touch2k.ts). Each switch's 0 is the deck before.
import { afterEach, describe, expect, it } from 'vitest';
import {
  sprintRingNext, SPRINT_RING_K, SPRINT_RING_HOLD_K, dribbleZoneVector, DRIBBLE_ZONE_RADIUS_PX, passSwipeRead, passPressEvents, PASS_SWIPE_PX, PASS_TAP_MS,
  oneVOneDeckFor, oneVOneDeckSlots, oneVOneDeckOverrides, slotSig, releaseOf, cleanTouchLayout, readTouchLayout, writeTouchLayout, touchLayoutFor,
  TOUCH_LAYOUT_KEY, TOUCH_SIZE_MIN, TOUCH_SIZE_MAX, _resetTouchLayoutCache, HOOPS_DECK_MODES, WIDE_DIAMOND_PX, DIAMOND_PX,
} from './touch2k';
import { FLOAT_RADIUS_PX } from './floatStick';
import { StickHandleReader, STICK } from '../core/StickHandle';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';

afterEach(() => { resetFeelForTests(); });

describe('#2 the sprint ring on the move stick', () => {
  const R = FLOAT_RADIUS_PX, ring = R * SPRINT_RING_K;
  it('inside the ring the stick never sprints: full speed (the base\'s rim) is well inside it', () => {
    expect(ring).toBeGreaterThan(R + 10);
    for (const d of [0, 20, R, R + 10, ring - 0.5]) expect(sprintRingNext(false, d, R)).toBe(false);
  });
  it('past the ring it sprints, and holds until the thumb comes back inside the hold line (no flicker on the edge)', () => {
    expect(sprintRingNext(false, ring, R)).toBe(true);
    expect(sprintRingNext(true, ring - 3, R)).toBe(true);
    expect(sprintRingNext(true, ring * SPRINT_RING_HOLD_K - 0.5, R)).toBe(false);
    expect(ring * SPRINT_RING_HOLD_K).toBeGreaterThan(R);   // letting go of the sprint never drops below full speed
  });
});

describe('#3 the floating dribble zone', () => {
  it('a landing is home, wherever it lands (the centre is under the thumb): no flick on contact', () => {
    expect(dribbleZoneVector(0, 0)).toEqual({ x: 0, y: 0 });
    const rd = new StickHandleReader();
    const g = [...rd.feed(0, 0, 1), ...rd.feed(dribbleZoneVector(0, 0).x, 0, 1.02)];
    for (let t = 1.04; t < 1.6; t += 0.02) g.push(...rd.tick(t));
    expect(g).toEqual([]);
  });
  it('full deflection at its radius, the direction the thumb\'s, clamped to the unit circle', () => {
    const v = dribbleZoneVector(DRIBBLE_ZONE_RADIUS_PX, 0); expect(v.x).toBeCloseTo(1, 9);
    const far = dribbleZoneVector(-300, 300); expect(Math.hypot(far.x, far.y)).toBeCloseTo(1, 9); expect(Math.atan2(far.y, far.x)).toBeCloseTo((3 * Math.PI) / 4, 9);
  });
  it('a short 5 mm flick (30 px) crosses the reader\'s flick ring; a 2 mm roll (12 px) stays home', () => {
    expect(Math.hypot(dribbleZoneVector(30, 0).x, 0)).toBeGreaterThanOrEqual(STICK.flick);
    expect(dribbleZoneVector(12, 0).x).toBeLessThan(STICK.centre);
  });
});

describe('#6 the pass swipe', () => {
  it('up past the swipe distance is the lob, down the bounce — at once, whatever the clock', () => {
    expect(passSwipeRead(-PASS_SWIPE_PX, 10, false)).toBe('lob');
    expect(passSwipeRead(PASS_SWIPE_PX, 10, false)).toBe('bounce');
    expect(passSwipeRead(-PASS_SWIPE_PX - 30, 0, true)).toBe('lob');
  });
  it('a lift, or a press held still past the tap time, is the pass; short of both it keeps reading', () => {
    expect(passSwipeRead(3, 40, false)).toBeNull();
    expect(passSwipeRead(3, 40, true)).toBe('tap');
    expect(passSwipeRead(-PASS_SWIPE_PX + 1, PASS_TAP_MS, false)).toBe('tap');
  });
  it('the events are the pad\'s A, pressed and let go, the press tagged with the pass asked for', () => {
    expect(passPressEvents('bounce')).toEqual([{ t: 'button', btn: 'A', pressed: true, pass: 'bounce' }, { t: 'button', btn: 'A', pressed: false }]);
  });
});

describe('#7 the 1v1 deck follows the play', () => {
  it('the context from the mode\'s read', () => {
    expect(oneVOneDeckFor({ mine: true, board: false, glass: false })).toBe('ball');
    expect(oneVOneDeckFor({ mine: true, board: false, glass: true })).toBe('ball-glass');
    expect(oneVOneDeckFor({ mine: false, board: false, glass: false })).toBe('def');
    expect(oneVOneDeckFor({ mine: false, board: true, glass: true })).toBe('def-board');
    expect(oneVOneDeckFor({ mine: true, board: true, glass: false })).toBe('ball-board');
  });
  const lab = (d: Parameters<typeof oneVOneDeckSlots>[0]) => { const s = oneVOneDeckSlots(d); return [s.A.label, s.B.label, s.X.label, s.Y.label]; };
  it('SHOOT on offence is STEAL on defence (the same button X); the hollow slot is POST UP / SIT DOWN (L2); GLASS in the band; BOX OUT off the rim', () => {
    expect(lab('ball')).toEqual(['POST UP', '', 'SHOOT', '']);
    expect(lab('ball-glass')).toEqual(['POST UP', 'GLASS', 'SHOOT', '']);
    expect(lab('def')).toEqual(['SIT DOWN', 'CHARGE', 'STEAL', 'BLOCK']);
    expect(lab('def-board')).toEqual(['', 'BOX OUT', 'STEAL', 'BLOCK']);
    expect(lab('ball-board')).toEqual(['', 'BOX OUT', 'SHOOT', '']);
  });
  it('every press is a button the pad already sends (LocalInputSource reads it the same way); the two held-while-working verbs are toggles', () => {
    const s = oneVOneDeckSlots('ball-glass'), d = oneVOneDeckSlots('def'), b = oneVOneDeckSlots('def-board');
    expect(s.X.emit).toEqual({ t: 'button', btn: 'X', pressed: true }); expect(d.X.emit).toEqual(s.X.emit);
    expect(s.A.emit).toEqual({ t: 'trigger', side: 'L', value: 1 }); expect(d.A.emit).toEqual(s.A.emit);
    expect(s.B.emit).toEqual({ t: 'button', btn: 'R1', pressed: true });
    expect(b.B.emit).toEqual({ t: 'button', btn: 'L1', pressed: true }); expect(b.B.hold).toBe(true);
    expect([s.A.latch, s.B.latch, d.A.latch]).toEqual([true, true, true]);
    expect(s.B.hold).toBe(false);   // never the CHARGE hold it is merged over
    expect(oneVOneDeckSlots('ball').Y.emit).toBeNull();   // a block on offence is refused anyway: a hollow socket, not a dead button
  });
  it('a slot that changes has a new identity (the deck lets the old press go); the release of every press', () => {
    expect(slotSig(oneVOneDeckSlots('ball').A)).not.toBe(slotSig(oneVOneDeckSlots('def').A));
    expect(slotSig(oneVOneDeckSlots('ball').X)).toBe(slotSig(oneVOneDeckSlots('ball-glass').X));
    expect(releaseOf({ t: 'trigger', side: 'L', value: 1 })).toEqual({ t: 'trigger', side: 'L', value: 0 });
    expect(releaseOf({ t: 'button', btn: 'L1', pressed: true })).toEqual({ t: 'button', btn: 'L1', pressed: false });
  });
  it('the overrides: on by default; off (touch.deckContext 0) or a value that is not a deck, none', () => {
    expect(oneVOneDeckOverrides('def')?.X.label).toBe('STEAL');
    expect(oneVOneDeckOverrides(undefined)).toBeUndefined(); expect(oneVOneDeckOverrides('nope')).toBeUndefined();
    setFeelUser(true); setFeelSession(null); setFeelOverride('touch.deckContext', 0);
    expect(oneVOneDeckOverrides('def')).toBeUndefined();
  });
});

describe('#4 the player\'s layout settings (this device)', () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = g.localStorage;
  afterEach(() => { g.localStorage = saved; _resetTouchLayoutCache(); });
  const fakeStore = () => { const m = new Map<string, string>(); g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; return m; };
  it('a stored value is cleaned: the size inside 0.8–1.3 on its 0.05 grid, the mirror a boolean; junk is the default', () => {
    expect(cleanTouchLayout(null)).toEqual({ size: 1, mirror: false });
    expect(cleanTouchLayout({ size: 9, mirror: 'yes' })).toEqual({ size: TOUCH_SIZE_MAX, mirror: false });
    expect(cleanTouchLayout({ size: 0.1, mirror: true })).toEqual({ size: TOUCH_SIZE_MIN, mirror: true });
    expect(cleanTouchLayout({ size: 1.12 })).toEqual({ size: 1.1, mirror: false });
  });
  it('written, it is kept on this device and read back; the hoops decks use it, every other deck the default', () => {
    const m = fakeStore(); _resetTouchLayoutCache();
    expect(readTouchLayout()).toEqual({ size: 1, mirror: false });
    writeTouchLayout({ mirror: true, size: 1.2 });
    expect(JSON.parse(m.get(TOUCH_LAYOUT_KEY)!)).toEqual({ size: 1.2, mirror: true });
    _resetTouchLayoutCache(); expect(readTouchLayout()).toEqual({ size: 1.2, mirror: true });
    expect([...HOOPS_DECK_MODES].sort()).toEqual(['onevone', 'threevthree']);
    expect(touchLayoutFor('onevone')).toEqual({ size: 1.2, mirror: true });
    expect(touchLayoutFor('dunk')).toEqual({ size: 1, mirror: false });
    setFeelUser(true); setFeelSession(null); setFeelOverride('touch.layoutSettingsOn', 0);
    expect(touchLayoutFor('onevone')).toEqual({ size: 1, mirror: false });
  });
  it('no storage (a private window): the default, and a write still applies to this page', () => {
    g.localStorage = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } }; _resetTouchLayoutCache();
    expect(readTouchLayout()).toEqual({ size: 1, mirror: false });
    expect(writeTouchLayout({ mirror: true })).toEqual({ size: 1, mirror: true });
  });
});

describe('#8 the wider diamond', () => {
  it('64 px buttons on a 176 px diamond are ≥ 2 mm (12.2 px) apart edge to edge; on 148 they overlapped', () => {
    const edge = (px: number) => Math.hypot(px / 2 - 32, px / 2 - 32) - 64;
    expect(edge(DIAMOND_PX)).toBeLessThan(0);
    expect(edge(WIDE_DIAMOND_PX)).toBeGreaterThanOrEqual(2 * (390 / 64));
  });
});
