import { describe, expect, it } from 'vitest';
import { installStubCanvas } from './stubCanvas';

/**
 * The stand-in has to behave enough like a canvas that code under test exercises its REAL path. Its first version
 * returned undefined from everything, so the first line of layout code that measured its own text failed on the
 * stub rather than on anything real — and the tempting fix was to bend the production code around it.
 */
describe('the canvas stand-in', () => {
  installStubCanvas();
  const ctx = () => {
    const C = (globalThis as unknown as { OffscreenCanvas: new (w: number, h: number) => { getContext(k: string): CanvasRenderingContext2D | null } }).OffscreenCanvas;
    return new C(1024, 256).getContext('2d')!;
  };

  it('installs something that answers for a 2d context', () => {
    expect(ctx()).toBeTruthy();
    expect(typeof ctx().fillText).toBe('function');
  });

  it('measureText returns a real width, which is the whole reason it exists', () => {
    const c = ctx();
    c.font = '46px sans-serif';
    const w = c.measureText('3h').width;
    expect(Number.isFinite(w)).toBe(true);
    expect(w).toBeGreaterThan(0);
  });

  it('a longer string measures wider, and a bigger font measures wider', () => {
    const c = ctx();
    c.font = '46px sans-serif';
    expect(c.measureText('12345').width).toBeGreaterThan(c.measureText('1').width);
    const small = c.measureText('abc').width;
    c.font = '92px sans-serif';
    expect(c.measureText('abc').width).toBeGreaterThan(small);
  });

  it('an empty string measures zero, so an absent label takes no room', () => {
    const c = ctx();
    c.font = '46px sans-serif';
    expect(c.measureText('').width).toBe(0);
  });

  it('the drawing calls are harmless, and the context remembers what it was set to', () => {
    const c = ctx();
    c.fillStyle = '#100e14';
    c.textAlign = 'right';
    expect(() => { c.clearRect(0, 0, 10, 10); c.fillRect(0, 0, 10, 10); c.fillText('x', 1, 1); }).not.toThrow();
    expect(c.fillStyle).toBe('#100e14');
    expect(c.textAlign).toBe('right');
  });

  it('it never replaces a real OffscreenCanvas', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const mine = g.OffscreenCanvas;
    installStubCanvas();
    expect(g.OffscreenCanvas).toBe(mine);           // installing twice keeps the first one
  });
});
