// lane/flick-slices (owner card, 2026-12-05 21:00 UTC: "Flick moves: the 95% target can't be reached by reading flicks better" →
// "Accept ~94% (equalise the slices for +0.5)"). A TOUCH dribble flick is read with eight equal 45° slices (touch.flickEqualSlices 1);
// a pad and the keys keep DIAG_MIN 0.42 (49.7° axes, 40.3° diagonals), whatever the knob says.
import { afterEach, describe, expect, it } from 'vitest';
import { StickHandleReader, stickMoveFor, dir8Of, flickDiagMin, DIAG_MIN, DIAG_MIN_EQUAL, TOUCH_FLICK_EQUAL_SLICES, type StickDir8, type StickGesture, type StickRead } from './StickHandle';
import { pressDevice } from './PressLatency';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';

afterEach(() => resetFeelForTests());
const D2R = Math.PI / 180;
/** Stick space: +x right, +y DOWN (screen). Bearing in degrees, 0 = right, 90 = down. */
const at = (deg: number): [number, number] => [Math.cos(deg * D2R), Math.sin(deg * D2R)];
/** The width in degrees of each of the eight ways, swept at 0.01°. */
function widths(diagMin: number): Record<StickDir8, number> {
  const w = {} as Record<StickDir8, number>;
  for (let i = 0; i < 36000; i++) { const d = dir8Of(...at(i / 100), diagMin); w[d] = (w[d] ?? 0) + 0.01; }
  for (const k of Object.keys(w) as StickDir8[]) w[k] = +w[k].toFixed(1);
  return w;
}
/** One flick on a reader: home, then past the flick ring 2 frames later (the shape the touch zone sends), then home. */
function flickOn(r: StickHandleReader, x: number, y: number): StickGesture[] {
  return [...r.feed(0, 0, 1), ...r.feed(x * 0.5, y * 0.5, 1 + 1 / 60), ...r.feed(x, y, 1 + 2 / 60), ...r.feed(0, 0, 1 + 6 / 60)];
}
const R: StickRead = { speed01: 0.6, pressured: true, sprint: false, hand: 'Right' };

describe('the eight slices', () => {
  it('DIAG_MIN is unchanged (0.42), and dir8Of with no third argument is exactly dir8Of with DIAG_MIN', () => {
    expect(DIAG_MIN).toBe(0.42);
    for (let i = 0; i < 3600; i++) { const [x, y] = at(i / 10); expect(dir8Of(x, y)).toBe(dir8Of(x, y, DIAG_MIN)); }
  });
  it('the old slices (a pad and the keys): 49.7° for each axis, 40.3° for each diagonal', () => {
    const w = widths(DIAG_MIN);
    for (const d of ['right', 'left', 'up', 'down'] as const) expect(w[d], d).toBeCloseTo(49.7, 0);
    for (const d of ['upright', 'upleft', 'downright', 'downleft'] as const) expect(w[d], d).toBeCloseTo(40.3, 0);
  });
  it('DIAG_MIN_EQUAL = sin 22.5°: every one of the eight ways is 45.0° wide, centred on its own direction', () => {
    expect(DIAG_MIN_EQUAL).toBeCloseTo(Math.sin(22.5 * D2R), 12);
    const w = widths(DIAG_MIN_EQUAL);
    for (const d of Object.keys(w) as StickDir8[]) expect(w[d], d).toBeCloseTo(45, 1);
    // the nearest way: 22.4° off an axis is the axis, 22.6° is the diagonal, on all sixteen edges
    for (let k = 0; k < 8; k++) {
      const c = k * 45; const centre = dir8Of(...at(c), DIAG_MIN_EQUAL);
      expect(dir8Of(...at(c + 22.4), DIAG_MIN_EQUAL)).toBe(centre); expect(dir8Of(...at(c - 22.4), DIAG_MIN_EQUAL)).toBe(centre);
      expect(dir8Of(...at(c + 22.6), DIAG_MIN_EQUAL)).not.toBe(centre); expect(dir8Of(...at(c - 22.6), DIAG_MIN_EQUAL)).not.toBe(centre);
    }
  });
  it('the band that changes: 22.5°–24.8° off an axis (the axis\'s before, the diagonal\'s now), nothing else', () => {
    let changed = 0;
    for (let i = 0; i < 36000; i++) {
      const deg = i / 100; const a = dir8Of(...at(deg)), b = dir8Of(...at(deg), DIAG_MIN_EQUAL);
      if (a === b) continue;
      changed++;
      const off = Math.min(deg % 90, 90 - (deg % 90));   // degrees off the nearest axis
      expect(['right', 'left', 'up', 'down']).toContain(a);
      expect(off).toBeGreaterThanOrEqual(22.5); expect(off).toBeLessThanOrEqual(Math.asin(DIAG_MIN) / D2R + 0.01);
    }
    expect(changed / 100).toBeCloseTo(8 * (Math.asin(DIAG_MIN) / D2R - 22.5), 0);   // 8 × 2.33° ≈ 18.7° of the circle
  });
});

describe('the knob: touch.flickEqualSlices (touch only)', () => {
  it('ships at 1: a touch sample reads DIAG_MIN_EQUAL; a pad, the keys, Controller Link and the body read DIAG_MIN', () => {
    expect(TOUCH_FLICK_EQUAL_SLICES).toBe(1);
    expect(flickDiagMin(true)).toBe(DIAG_MIN_EQUAL);
    expect(flickDiagMin(false)).toBe(DIAG_MIN);
  });
  it('at 0: touch reads DIAG_MIN too (the game before this lane)', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('touch.flickEqualSlices', 0);
    expect(flickDiagMin(true)).toBe(DIAG_MIN);
    expect(flickDiagMin(false)).toBe(DIAG_MIN);
  });
  it('a pad and the keys are the same whatever the knob says (0 and 1)', () => {
    const at1 = flickDiagMin(false);
    setFeelUser(true); setFeelSession(null); setFeelOverride('touch.flickEqualSlices', 0);
    expect(flickDiagMin(false)).toBe(at1);
  });
  it('the device the modes hand it (PressLatency.pressDevice): a pointer / touch event is touch; a key, a pad poll, the body are not', () => {
    expect(pressDevice({ type: 'pointermove' }, false) === 'touch').toBe(true);
    expect(pressDevice({ type: 'touchmove' }, false) === 'touch').toBe(true);
    expect(pressDevice({ type: 'keydown' }, false) === 'touch').toBe(false);
    expect(pressDevice(undefined, true) === 'touch').toBe(false);            // a pad: polled in the frame loop, no DOM event
    expect(pressDevice(undefined, false, 'key') === 'touch').toBe(false);
    expect(pressDevice({ type: 'message' }, false) === 'touch').toBe(false); // Controller Link
  });
});

describe('the reader and the move map', () => {
  it('a pad\'s reader (the default) emits exactly the gesture it did before: no new field, the old slices', () => {
    const r = new StickHandleReader();
    expect(r.diagMin).toBe(DIAG_MIN);
    const [x, y] = at(23.5);   // 23.5° below right: inside the band that changed
    expect(flickOn(r, x, y)).toEqual([{ kind: 'flick', dir: 'right', dir8: 'right', x, y }]);
  });
  it('a touch reader (diagMin = DIAG_MIN_EQUAL) reads the same flick as the diagonal, and carries the slices to the move map', () => {
    const r = new StickHandleReader(); r.diagMin = DIAG_MIN_EQUAL;
    const [x, y] = at(23.5);
    expect(flickOn(r, x, y)).toEqual([{ kind: 'flick', dir: 'right', dir8: 'downright', x, y, diagMin: DIAG_MIN_EQUAL }]);
  });
  it('the slow path (a push resolved from its peak) reads the same slices', () => {
    const r = new StickHandleReader(); r.diagMin = DIAG_MIN_EQUAL;
    const [x, y] = at(-23.5);
    const g = [...r.feed(0, 0, 0), ...r.feed(x * 0.4, y * 0.4, 0.05), ...r.feed(x * 0.6, y * 0.6, 0.15), ...r.feed(x * 0.85, y * 0.85, 0.24), ...r.feed(0, 0, 0.32)];
    expect(g).toHaveLength(1); expect(g[0]).toMatchObject({ kind: 'flick', dir8: 'upright', diagMin: DIAG_MIN_EQUAL });
  });
  it('stickMoveFor reads the move with the flick\'s own slices: 23.5° below right is the hesi on a pad, the step-back toward on touch', () => {
    const [x, y] = at(23.5);
    const pad = flickOn(new StickHandleReader(), x, y)[0];
    const r = new StickHandleReader(); r.diagMin = DIAG_MIN_EQUAL; const touch = flickOn(r, x, y)[0];
    expect(stickMoveFor(pad, R)).toEqual({ move: 'hesi', side: null });
    expect(stickMoveFor(touch, R)).toEqual({ move: 'stepback', side: 'right' });
  });
  it('the ball in the left hand mirrors the touch slices exactly (every 0.5°, both hands, both slice sets)', () => {
    for (const dm of [DIAG_MIN, DIAG_MIN_EQUAL]) for (let i = 0; i < 720; i++) {
      const [x, y] = at(i / 2);
      const g = (gx: number): StickGesture => ({ kind: 'flick', dir: 'right', dir8: dir8Of(gx, y, dm), x: gx, y, ...(dm === DIAG_MIN ? {} : { diagMin: dm }) });
      const right = stickMoveFor(g(x), R)!, left = stickMoveFor(g(-x), { ...R, hand: 'Left' })!;
      const flip = (s: 'left' | 'right' | null) => (s === 'left' ? 'right' : s === 'right' ? 'left' : null);
      expect(left.move, `${i / 2}°`).toBe(right.move); expect(left.side).toBe(flip(right.side));
    }
  });
  it('a gesture with no diagMin (a pad\'s, the keys\', every hand-built test gesture) reads DIAG_MIN, as before', () => {
    for (let i = 0; i < 720; i++) {
      const [x, y] = at(i / 2);
      const g: StickGesture = { kind: 'flick', dir: 'right', dir8: dir8Of(x, y), x, y };
      expect(stickMoveFor(g, R)).toEqual(stickMoveFor({ ...g, diagMin: DIAG_MIN }, R));
    }
  });
});
