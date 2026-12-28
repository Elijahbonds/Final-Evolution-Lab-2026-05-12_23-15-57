// shotDiff — blur, then diff, on synthetic frames (quality pass 8, plan #56).
import { describe, expect, it } from 'vitest';
import { DEFAULT_DIFF, boxBlur, diffFrames, diffPicture, toLuma, type Rgba } from './shotDiff';

/** A frame from a per-pixel grey function. */
function frame(w: number, h: number, grey: (x: number, y: number) => number): Rgba {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const g = Math.max(0, Math.min(255, Math.round(grey(x, y)))), p = (y * w + x) * 4;
    data[p] = g; data[p + 1] = g; data[p + 2] = g; data[p + 3] = 255;
  }
  return { width: w, height: h, data };
}
/** A small deterministic generator for the noise (never Math.random: a test is the same every run). */
function lcg(seed: number): () => number { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const scene = (x: number, y: number) => 60 + 100 * (x / 200) + (y > 60 ? 40 : 0);

describe('toLuma + boxBlur', () => {
  it('luma weighs green most, and ignores alpha', () => {
    const img: Rgba = { width: 3, height: 1, data: new Uint8Array([255, 0, 0, 0, 0, 255, 0, 255, 0, 0, 255, 9]) };
    const l = toLuma(img);
    expect(l[1]).toBeGreaterThan(l[0]); expect(l[0]).toBeGreaterThan(l[2]);
    expect(l[0]).toBeCloseTo(76.245, 2);
    expect(() => toLuma({ width: 4, height: 4, data: new Uint8Array(8) })).toThrow(/bytes/);
  });

  it('a flat image stays flat, the mean is kept, and radius 0 is a copy', () => {
    const flat = new Float32Array(20 * 10).fill(100);
    expect([...boxBlur(flat, 20, 10, 3)].every((v) => Math.abs(v - 100) < 1e-3)).toBe(true);
    const src = Float32Array.from({ length: 64 }, (_, i) => (i * 37) % 255);
    expect([...boxBlur(src, 8, 8, 0)]).toEqual([...src]);
  });

  it('one bright pixel is spread over the box and its peak drops by the box area', () => {
    const src = new Float32Array(21 * 21); src[10 * 21 + 10] = 250;
    const out = boxBlur(src, 21, 21, 2);
    expect(out[10 * 21 + 10]).toBeCloseTo(250 / 25, 3);
    expect(out[8 * 21 + 8]).toBeCloseTo(250 / 25, 3);
    expect(out[7 * 21 + 10]).toBeCloseTo(0, 5);
    expect([...out].reduce((a, b) => a + b, 0)).toBeCloseTo(250, 2);
  });
});

describe('diffFrames', () => {
  const a = frame(200, 120, scene);

  it('identical frames: nothing changed', () => {
    expect(diffFrames(a, frame(200, 120, scene))).toMatchObject({ sameSize: true, changedPixels: 0, changedShare: 0, maxDelta: 0, pass: true });
  });

  it('per-pixel noise of a re-render passes with the blur, and would fail an exact diff', () => {
    const rnd = lcg(42);
    const noisy = frame(200, 120, (x, y) => scene(x, y) + (rnd() - 0.5) * 40);   // ±20 grey on every pixel
    expect(diffFrames(a, noisy).pass).toBe(true);
    expect(diffFrames(a, noisy).changedShare).toBeLessThan(0.005);
    const exact = diffFrames(a, noisy, { ...DEFAULT_DIFF, blurRadius: 0 });
    expect(exact.pass).toBe(false);
    expect(exact.changedShare).toBeGreaterThan(0.2);
  });

  it('a prop that moved (a 40 px block) is caught, blur or not, and the mask marks where', () => {
    const moved = frame(200, 120, (x, y) => (x >= 100 && x < 140 && y >= 30 && y < 70 ? 250 : scene(x, y)));
    const d = diffFrames(a, moved);
    expect(d.pass).toBe(false);
    expect(d.changedShare).toBeGreaterThan(0.04);
    expect(d.mask![50 * 200 + 120]).toBe(1);
    expect(d.mask![5 * 200 + 5]).toBe(0);
  });

  it('a whole-frame light change (every pixel 25 brighter) fails; a 5-grey drift passes', () => {
    expect(diffFrames(a, frame(200, 120, (x, y) => scene(x, y) + 25))).toMatchObject({ pass: false, changedShare: 1 });
    expect(diffFrames(a, frame(200, 120, (x, y) => scene(x, y) + 5)).pass).toBe(true);
  });

  it('a small change under the share threshold passes, and is still counted', () => {
    const dot = frame(200, 120, (x, y) => (x >= 10 && x < 20 && y >= 10 && y < 20 ? 250 : scene(x, y)));   // 100 px of 24,000
    const d = diffFrames(a, dot);
    expect(d.changedPixels).toBeGreaterThan(0);
    expect(d.changedShare).toBeLessThan(DEFAULT_DIFF.maxChangedShare);
    expect(d.pass).toBe(true);
    expect(diffFrames(a, dot, { ...DEFAULT_DIFF, maxChangedShare: 0 }).pass).toBe(false);
  });

  it('a different size is a failure by itself', () => {
    expect(diffFrames(a, frame(200, 121, scene))).toMatchObject({ sameSize: false, pass: false, changedShare: 1 });
  });

  it('the diff picture is the frame in grey with the changed pixels red', () => {
    const moved = frame(200, 120, (x, y) => (x >= 100 && x < 140 && y >= 30 && y < 70 ? 250 : scene(x, y)));
    const d = diffFrames(a, moved);
    const pic = diffPicture(moved, d.mask!);
    expect(pic.length).toBe(200 * 120 * 4);
    const at = (x: number, y: number) => [...pic.subarray((y * 200 + x) * 4, (y * 200 + x) * 4 + 4)];
    expect(at(120, 50)).toEqual([255, 0, 0, 255]);
    const [r, g, b, al] = at(5, 5);
    expect(r).toBe(g); expect(g).toBe(b); expect(al).toBe(255);
  });
});
