// TEXT SIZES ON THE TYPE SCALE (docs/QUALITY-PLAN.md Q16; switch ui.typeSnap, ships 0).
//   0  nothing sets data-fel-type-snap on <html>, and every rule this switch owns is written under that attribute, so no size moves;
//   1  on pages outside games, 3D places and tools, each off-scale size is drawn at the nearest size of the scale.
// The count of off-scale sizes written in the pages is held here as a ceiling that only falls, so new ones are not added.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { TYPE_SIZES_PX } from '@/lib/design/type';
import { TYPE_SNAP, TYPE_SNAP_PX, typeSnapOn, typeSnapPath } from '@/lib/ui/pageFrame';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const ROOT = join(__dirname, '..', '..');
const css = readFileSync(join(ROOT, 'app/theme.css'), 'utf8');
const SCALE = new Set(Object.values(TYPE_SIZES_PX).flatMap((r) => [r.phone, r.wide]));

describe('ui.typeSnap ships 0, and 0 moves nothing', () => {
  it('the switch is registered at 0 and reads 0', () => {
    expect(TYPE_SNAP).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.typeSnap')?.def).toBe(TYPE_SNAP);
    expect(typeSnapOn()).toBe(false);
  });

  it('every rule that names the attribute is one of the snap rules, and each is written under it', () => {
    const rules = css.split('\n').filter((l) => l.includes('data-fel-type-snap') && l.includes('{'));
    expect(rules.length).toBe(Object.keys(TYPE_SNAP_PX).length);
    for (const r of rules) expect(r).toMatch(/^html\[data-fel-type-snap\] \.text-\\\[[\d\\.]+px\\\] \{ font-size: \d+px; \}$/);
  });

  it('only the layout\'s TypeSnap sets the attribute, and only with the switch on and off a game', () => {
    const src = readFileSync(join(ROOT, 'components/shell/type-snap.tsx'), 'utf8');
    expect(src).toContain('if (on && typeSnapPath(pathname)) root.dataset.felTypeSnap');
    expect(src).toContain('return null;');
    expect(readFileSync(join(ROOT, 'app/layout.tsx'), 'utf8')).toContain('<TypeSnap />');
  });
});

describe('ui.typeSnap 1: the nearest size of the scale', () => {
  it('each off-scale size goes to a scale size, the nearest one, a tie going up, never under 12', () => {
    const steps = [...SCALE].sort((a, b) => a - b);
    for (const [from, to] of Object.entries(TYPE_SNAP_PX)) {
      const f = Number(from);
      expect(SCALE.has(f), from).toBe(false);
      expect(SCALE.has(to), `${from} -> ${to}`).toBe(true);
      const best = Math.min(...steps.map((s) => Math.abs(s - f)));
      expect(Math.abs(to - f), `${from} -> ${to}`).toBe(best);
      const ties = steps.filter((s) => Math.abs(s - f) === best);
      expect(to).toBe(Math.max(...ties));
      expect(to).toBeGreaterThanOrEqual(12);
      expect(css).toContain(`html[data-fel-type-snap] .text-\\[${from.replace('.', '\\.')}px\\] { font-size: ${to}px; }`);
    }
  });

  it('never in a game, a 3D place, a developer page or a tool', () => {
    for (const p of ['/play/onevone', '/play/venice', '/play/mirror/assess', '/dev/rig', '/studio', '/screen', '/controller/abc', '/host']) expect(typeSnapPath(p), p).toBe(false);
    for (const p of ['/', '/play', '/train', '/train/progress', '/profile', '/profile/week', '/modes', '/account', null]) expect(typeSnapPath(p), String(p)).toBe(true);
  });
});

describe('off-scale sizes written in the pages only fall', () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) { if (e !== 'node_modules' && e !== 'api') walk(p, out); } else if (/\.tsx$/.test(e) && !/\.test\.tsx$/.test(e)) out.push(p);
    }
    return out;
  }
  const offScale = (src: string): number => [...src.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)].filter((m) => !SCALE.has(Number(m[1]))).length;

  it('the count sees an off-scale size and passes a scale one (controls)', () => {
    expect(offScale('<p className="text-[13px] md:text-[15px]">')).toBe(2);
    expect(offScale('<p className="text-[12px] md:text-[16px] text-[44px]">')).toBe(0);
  });

  it('at most the 2026-12-29 count in app/ and components/', () => {
    const n = ['app', 'components'].flatMap((d) => walk(join(ROOT, d))).reduce((a, f) => a + offScale(readFileSync(f, 'utf8')), 0);
    expect(n).toBeLessThanOrEqual(441);
  });
});
