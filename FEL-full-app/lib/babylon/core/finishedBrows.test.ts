// lane/builder-bar: the brow menu on the finished bodies.
import { describe, expect, it } from 'vitest';
import { onlyPhase2 } from '@/tests/quality/phase2Switches';
import { resetFeelForTests } from '@/lib/feel-panel/feel';
import { BROWS } from '../../closet/wearable-catalog';
import { BROW_WEIGHTS, faceOptionRenders } from './faceMorphs';
import { BROW_PLACE, BROW_STYLES, browShift } from './finishedBrows';

describe.each(Object.entries(BROW_PLACE))('%s', (_, p) => {
  const mid = p.mid + (p.from + p.to) / 2, at = p.line[0] + p.line[1] / 2 + p.line[2] / 4;
  it('every brow on the menu is the painted one, a face shape or a reading of its own', () => { for (const b of BROWS) expect(b === 'Natural' || b in BROW_WEIGHTS || b in BROW_STYLES, b).toBe(true);
    onlyPhase2(); expect(faceOptionRenders('brows', 'Thin')).toBe(false); expect(faceOptionRenders('brows', 'Thin', true)).toBe(true);
    onlyPhase2('ui.closetFaceMorphs'); expect(faceOptionRenders('brows', 'Thin')).toBe(true); resetFeelForTests(); });
  it('both sides alike, nothing between the brows, on the lid’s far side, or out on the temple', () => {
    for (const s of Object.values(BROW_STYLES)) { expect(browShift(p, s, at + 0.004, mid)).toBeCloseTo(browShift(p, s, at + 0.004, 2 * p.mid - mid), 9); for (const [x, y] of [[at, p.mid], [at + 0.06, mid], [at - 0.06, mid], [at, p.mid + p.to * 1.4]]) expect(Math.abs(browShift(p, s, x, y))).toBeLessThan(1e-4); }
  });
  it('the picture is never folded over itself: going down the face it is read going down', () => {
    for (const [n, s] of Object.entries(BROW_STYLES)) for (let y = p.mid; y < p.mid + p.to * 1.3; y += 0.004) { let was = -9; for (let x = at - 0.07; x < at + 0.07; x += 0.0005) { const r = x + browShift(p, s, x, y); expect(r, `${n} ${x} ${y}`).toBeGreaterThan(was); was = r; } }
  });
  it('straight carries the brow’s thin tail along: left at its own place it hung from the end and read worried', () => {
    const [a, k, c] = p.line, q = 1.15, y = p.mid + p.from + q * (p.to - p.from), own = a + k * q + c * q * q, want = a + k / 2 + c / 3 + 0.14 * k * (q - 0.5);
    if (own - want < 0.004) return;   // (his ends level)
    expect(browShift(p, BROW_STYLES.Straight, want, y)).toBeGreaterThan(0.6 * (own - want));
  });
  it('thick reads nearer the brow’s own line, thin further from it', () => {
    const up = at - p.half; expect(browShift(p, BROW_STYLES.Thick, up, mid)).toBeGreaterThan(0.001); expect(browShift(p, BROW_STYLES.Thin, up, mid)).toBeLessThan(-0.001);
  });
});
