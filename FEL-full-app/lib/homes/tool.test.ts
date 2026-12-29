// lane/homes-cities: a scripted player with the build tool: the same acts whatever is in their hands.
import { describe, expect, it } from 'vitest';
import { BuildTool } from './tool';
import { starterHome } from './templates';
import { homeProblems } from './plan';
import { PARTS, THINGS, THING_KINDS } from './catalog';

describe('the build tool', () => {
  it('five pieces of furniture moved, turned and painted, and every step undone', () => {
    const t = new BuildTool(starterHome(), 'in'), start = JSON.stringify(t.doc);
    const moves: Array<[string, number, number, number]> = [['armchair', 3.25, -1.5, 6], ['plant', 1.25, -7.25, 3], ['cushion', 0, -3.75, 9], ['desk', -4.75, 1.25, 11], ['mirror', -0.5, 1.5, 23]];
    for (const [k, x, z, col] of moves) { t.hold(k as never); t.aim(x, z); while (t.held!.t !== 2) t.turn(); t.paint(col); expect(t.mark().ok, `${k}: ${t.mark().why}`).toBe(true); expect(t.press(), k).toBe(true); expect(t.doc.items.at(-1)).toMatchObject({ k, col, t: 2 }); expect(t.chosen).toBe(t.doc.items.at(-1)!.id); t.turn(); t.turn(); }
    while (t.h.canUndo) t.undo();
    expect(JSON.stringify(t.doc)).toBe(start);
  });
  it('pressing on a thing picks it up, letting go puts it back, and a bad spot is refused with a reason', () => {
    const t = new BuildTool(starterHome(), 'in'), sofa = t.doc.items.find((i) => i.k === 'sofa')!;
    t.aim(3.25, -3.5); t.press(); expect(t.held?.id).toBe(sofa.id); expect(t.hidden.has(sofa.id)).toBe(true);
    t.aim(5.5, 0.5); expect(t.mark().ok).toBe(false); expect(t.press()).toBe(false); expect(t.said).toMatch(/wall|way/); expect(t.held).not.toBeNull();
    t.drop(); expect(t.doc.items.find((i) => i.id === sofa.id)).toEqual(sofa); expect(t.hidden.size).toBe(0);
  });
  it('a small thing lands on the table, a picture on the wall, an awning over a window', () => {
    const t = new BuildTool(starterHome(), 'in'), table = t.doc.items.find((i) => i.k === 'table')!;
    t.hold('lamp_table'); t.aim(-4.3, -5); expect(t.held).toMatchObject({ on: table.id }); expect(t.held!.at[1]).toBeCloseTo(0.77); expect(t.press()).toBe(true);
    t.hold('painting'); t.aim(-0.8, 1); expect(t.mark().ok, `${t.mark().why}`).toBe(true); expect(t.held!.at[2]).toBe(2); expect(t.held!.t).toBe(2); expect(t.press()).toBe(true);
    const y = new BuildTool(starterHome(), 'yard'); y.hold('awning'); y.aim(5, 3); expect(y.mark().ok, `${y.mark().why}`).toBe(true); expect(y.held).toMatchObject({ t: 0 }); expect(y.held!.at[2]).toBe(2); expect(y.press()).toBe(true);
  });
  it('a house built up from the open plot: a room more, windows, a fence, a path, all by pressing', () => {
    const t = new BuildTool(starterHome(), 'yard');
    t.useBrush({ kind: 'edge', p: 'wall_flowerbox' }); t.aim(-1, 2.6); expect(t.press()).toBe(true); expect(t.doc.parts.find((p) => p.id === t.chosen)?.p).toBe('wall_flowerbox');
    t.useBrush({ kind: 'path', on: true }); t.aim(5, 9); expect(t.press()).toBe(true); expect(t.press()).toBe(false); expect(t.said).toBe('There is a path already.');
    t.useBrush({ kind: 'floor', on: true }); t.aim(7, -3); expect(t.press(), `${t.said}`).toBe(true);
    t.useBrush({ kind: 'edge', p: 'fence' }); t.aim(-8, 0); expect(t.press(), `${t.said}`).toBe(true);
    t.useBrush({ kind: 'edge', p: 'wall_arch' }); t.aim(-14, 12); expect(t.press()).toBe(false); expect(t.said).toBe('Aim at the edge of a floor.');
    expect(homeProblems(t.doc)).toEqual([]);
  });
  it('three thousand random presses never break a home, throw, or leave a thing standing where it may not', () => {
    let s = 7; const r = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    const parts = Object.keys(PARTS).filter((k) => PARTS[k as keyof typeof PARTS].edge) as Array<keyof typeof PARTS>;
    for (const place of ['in', 'yard'] as const) {
      const t = new BuildTool(starterHome(), place); let done = 0;
      for (let n = 0; n < 1500; n++) {
        const k = r(); t.aim(r() * 32 - 16, r() * 28 - 14);
        if (k < 0.3) t.hold(THING_KINDS[Math.floor(r() * THING_KINDS.length)]); else if (k < 0.45) t.useBrush({ kind: 'edge', p: parts[Math.floor(r() * parts.length)] }); else if (k < 0.55) t.useBrush({ kind: 'floor', on: r() < 0.6 });
        else if (k < 0.6) t.turn(); else if (k < 0.65) t.take(); else if (k < 0.68) t.undo();
        if (t.press()) done++;
        if (n % 150 === 0) expect(homeProblems(t.doc)).toEqual([]);
      }
      expect(done).toBeGreaterThan(50); expect(homeProblems(t.doc)).toEqual([]);
      expect(Object.keys(THINGS).length).toBe(THING_KINDS.length);
    }
  });
});
