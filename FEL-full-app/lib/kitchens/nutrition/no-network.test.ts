// quality pass 6, item #60, the proof: NO NETWORK CALL TO ANY OUTSIDE NUTRITION SERVICE (or to anything at all). Two ways:
// the source of every file of the meal log is read for a way to make a request, and the whole flow is run with every network
// door replaced by one that throws.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FOODS } from './foods';
import { confirmFood, parseMeal } from './parse';
import { addConfirmed, emptyNutritionState, readNutritionState, ringsFor, setTargets, totalsOf, writeNutritionState } from './rings';

const ROOT = join(__dirname, '../../..');
const FILES = [
  ...readdirSync(__dirname).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => `lib/kitchens/nutrition/${f}`),
  'components/kitchens/nutrition-log.tsx',
];
/** Any way a browser or Node file could reach a server. */
const NETWORK = /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\baxios\b|node:https?|from 'https?'|require\(\s*'https?'|https?:\/\/|\/api\/|navigator\.connection|import\s*\(/;

describe('#60 the meal log makes no network call', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('reads the three modules and the component', () => {
    expect(FILES.sort()).toEqual(['components/kitchens/nutrition-log.tsx', 'lib/kitchens/nutrition/foods.ts', 'lib/kitchens/nutrition/parse.ts', 'lib/kitchens/nutrition/rings.ts']);
  });

  it.each(FILES)('%s has no way to make a request, and imports nothing that could', (file) => {
    const src = readFileSync(join(ROOT, file), 'utf8');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(NETWORK);
    const imports = [...code.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    const allowed = /^(react|\.\/foods|\.\/parse|\.\/rings|\.\.\/types|@\/lib\/progress\/consistency|@\/lib\/wallet\/dailyKey|@\/lib\/kitchens\/nutrition\/(foods|parse|rings)|@\/lib\/mirror-loop\/switches)$/;
    for (const i of imports) expect(i, `${file} imports ${i}`).toMatch(allowed);
  });

  it('the scan does catch a request (the control)', () => {
    for (const bad of ["await fetch('/api/x')", "new XMLHttpRequest()", "navigator.sendBeacon(u)", "const u = 'https://api.example.com/foods'", "await import('x')"]) expect(bad).toMatch(NETWORK);
  });

  it('the whole flow runs with every network door shut: parse, confirm, add, total, rings, save, read', () => {
    const shut = vi.fn(() => { throw new Error('a network call was made'); });
    vi.stubGlobal('fetch', shut);
    vi.stubGlobal('XMLHttpRequest', shut);
    vi.stubGlobal('WebSocket', shut);
    vi.stubGlobal('EventSource', shut);
    const m = new Map<string, string>();
    const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    const meal = parseMeal('3 eggs, chicken breast, rice, mystery stew');
    let s = addConfirmed(emptyNutritionState(), '2026-12-22', meal.foods);
    s = addConfirmed(s, '2026-12-22', [confirmFood('mystery stew', 'lentils', 1, 'cup')!]);
    s = setTargets(s, { kcal: 2500 });
    writeNutritionState(s, st);
    const rings = ringsFor(totalsOf(readNutritionState(st).days['2026-12-22']), s.targets);
    for (const f of FOODS) parseMeal(f.aliases.join(', '));
    expect(rings[0].total).toBe(618 + 230);
    expect(shut).not.toHaveBeenCalled();
  });
});
