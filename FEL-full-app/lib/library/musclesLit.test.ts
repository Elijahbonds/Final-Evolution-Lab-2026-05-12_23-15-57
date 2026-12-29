// LIBRARY slice 1 (2026-12-26): the lit muscles on the moving demo, as data. The pictures are scripts/probes/library-s1.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor } from '@/lib/a11y/wcag';
import { COLOR } from '@/lib/design/tokens';
import { ATOMS, ATOM_COUNT, GROUP_COUNT, type Classified } from '@/lib/babylon/creator/paint/bodyChart';
import { MUSCLE_REGIONS, anatomyLegend, muscleWeights } from './anatomy';
import { demoFor, muscleMap } from './demo';
import { loadLibraryFiles } from './files';
import { BACK_MUSCLES, litFrame, litLieOf, LIBRARY_MUSCLES_LIT, LIT_CLOTHES, LIT_LOOK, LIT_MARK, LIT_REGIONS, litAny, litWeights, musclesLitOn } from './musclesLit';

const ALL = loadLibraryFiles();
const WITH_LOOP = ALL.filter((e) => demoFor(e)?.clip);

describe('the knob', () => {
  it('ships 1 (owner yes, 2026-12-26), and reads 1 where no feel panel is open', () => {
    expect(LIBRARY_MUSCLES_LIT).toBe(1);
    expect(musclesLitOn()).toBe(true);
  });
  it('at 0 the stage never loads the lit module: it is asked for only inside the branch a `lit` stage takes', () => {
    const stage = readFileSync('components/library/exercise-stage.tsx', 'utf8');
    // no static import of the module (type-only `import(...)` in a type position is erased)
    expect(stage).not.toMatch(/^import [^\n]*babylon\/library\/musclesLit/m);
    const asks = [...stage.matchAll(/void import\('@\/lib\/babylon\/library\/musclesLit'\)/g)];
    expect(asks).toHaveLength(1);
    const before = stage.slice(0, asks[0].index);
    expect(before.slice(before.lastIndexOf('if (wantLit) {'))).not.toContain('\n    }\n');   // still inside `if (wantLit) {`
    expect(stage).toContain("const wantLit = p.view === 'demo' && !!p.lit && !!p.clip && !litFailed;");
    // the stage's fade is the look's
    expect(stage).toContain(`const LIT_FADE_MS = ${LIT_LOOK.fadeMs};`);
  });
});

describe('every exercise with a loop lights something, and only zones that exist', () => {
  it('uses the catalogue\'s main and other muscles: no entry lights nothing, no key is unknown', () => {
    expect(WITH_LOOP.length).toBeGreaterThan(2500);
    const bad: string[] = [];
    for (const e of WITH_LOOP) {
      const m = muscleMap(e);
      const keys = [...m.primary, ...m.secondary];
      if (m.primary.length === 0) bad.push(`${e.id}: no main muscle`);
      for (const k of keys) if (!LIT_REGIONS[k] || LIT_REGIONS[k].length === 0) bad.push(`${e.id}: unknown zone ${k}`);
      // the legend names exactly the muscles that are lit, main first
      const legend = anatomyLegend(e);
      if (legend.length !== new Set([...e.primaryMuscles, ...e.secondaryMuscles]).size) bad.push(`${e.id}: legend`);
      if (legend.some((r) => !r.label)) bad.push(`${e.id}: a legend row with no name`);
    }
    expect(bad).toEqual([]);
  });
  it('the zones are the still chart\'s, but the forearms stop at the wrist', () => {
    expect(Object.keys(LIT_REGIONS).sort()).toEqual(Object.keys(MUSCLE_REGIONS).sort());
    for (const k of Object.keys(MUSCLE_REGIONS)) if (k !== 'forearms') expect(LIT_REGIONS[k], k).toBe(MUSCLE_REGIONS[k]);
    expect(LIT_REGIONS.forearms.flatMap((p) => p.atoms)).toEqual(['forearmL', 'forearmR']);
    for (const parts of Object.values(LIT_REGIONS)) for (const p of parts) for (const a of p.atoms) expect(ATOMS).toContain(a);
  });
});

describe('the weights a vertex carries', () => {
  // four vertices, each wholly one atom: left thigh front (mid-thigh), left thigh back, left forearm, left hand
  const atoms = ['thighL', 'thighL', 'forearmL', 'handL'] as const;
  const cls: Classified = { n: 4, atomW: new Float32Array(4 * ATOM_COUNT), ang: new Float32Array(4 * GROUP_COUNT), t: new Float32Array(4 * GROUP_COUNT).fill(0.5) };
  atoms.forEach((a, v) => { cls.atomW[v * ATOM_COUNT + ATOMS.indexOf(a)] = 1; });
  cls.ang.fill(0); for (let g = 0; g < GROUP_COUNT; g++) cls.ang[1 * GROUP_COUNT + g] = Math.PI;
  const extent = new Float32Array(ATOM_COUNT * 4); for (let a = 0; a < ATOM_COUNT; a++) { extent[a * 4] = 0; extent[a * 4 + 1] = 1; }
  const w = (k: string) => muscleWeights(k, cls, extent, LIT_LOOK.soft, LIT_REGIONS);

  it('main and also are two channels, each the strongest of its muscles', () => {
    const out = litWeights(4, { primary: ['quads'], secondary: ['hamstrings', 'forearms'] }, w);
    expect(Array.from(out).map((x) => Math.round(x))).toEqual([1, 0, 0, 1, 0, 1, 0, 0]);
    expect(litAny(out)).toBe(true);
  });
  it('the hand is not lit with the forearms; nothing asked for lights nothing', () => {
    expect(w('forearms')[3]).toBe(0);
    expect(muscleWeights('forearms', cls, extent)[3]).toBe(1);   // the still chart's own zone is unchanged
    expect(litAny(litWeights(4, { primary: [], secondary: [] }, w))).toBe(false);
    expect(litAny(litWeights(4, { primary: ['chest'], secondary: [] }, w))).toBe(false);   // no torso vertex here
  });
  it('the wider ease only softens an edge: inside a zone the weight is still 1', () => {
    expect(w('quads')[0]).toBeCloseTo(1, 5);
    expect(muscleWeights('quads', cls, extent)[0]).toBeCloseTo(1, 5);
  });
});

describe('the look', () => {
  const hex = (h: string) => parseColor(h)!;
  it('one hue, a design token; main and also differ by strength only', () => {
    expect(Object.values(COLOR)).toContain(LIT_LOOK.color);
    expect(LIT_LOOK.color).toBe(COLOR.muscle);
    expect(COLOR.muscle).not.toBe(COLOR.crimson);   // owner 2026-12-26: "A dedicated warm red, its own token" (crimson is the error colour)
    expect(LIT_LOOK.primaryMix).toBeGreaterThan(LIT_LOOK.secondaryMix * 1.8);
    expect(LIT_MARK.primary).toBe('bg-fel-muscle');
    expect(LIT_MARK.secondary).toBe('border-2 border-fel-muscle');   // a ring: told from the dot by shape, not by shade
    expect(LIT_CLOTHES).toBe('fade');   // owner, 2026-12-26: "Clothes fade over the lit area"
  });
  it('the legend\'s text is AA on the card (names and the Main / Also word), and the marks are seen against it (3:1)', () => {
    for (const t of [COLOR.text, COLOR.textSoft, COLOR.textDim]) for (const s of [COLOR.surface, COLOR.surface2]) expect(contrastRatio(hex(t), hex(s))).toBeGreaterThanOrEqual(4.5);
    for (const s of [COLOR.surface, COLOR.surface2]) expect(contrastRatio(hex(LIT_LOOK.color), hex(s))).toBeGreaterThanOrEqual(3);
  });
});

describe('clothes fade and the framing while lit (owner, 2026-12-26: "Clothes fade over the lit area")', () => {
  const base = { alpha: Math.PI / 2 - 0.5, beta: 1.4, radius: 2.55, y: 0.86 };
  it('a movement whose main muscles are on the back is framed from behind: the same framing, mirrored', () => {
    expect(litFrame(base, { primary: ['lats'] })).toEqual({ ...base, alpha: -base.alpha });
    expect(litFrame(base, { primary: ['hamstrings', 'glutes', 'quads'] }).alpha).toBe(-base.alpha);
  });
  it('front muscles, a tie, and no main muscle keep the demo\'s own framing', () => {
    expect(litFrame(base, { primary: ['quads'] })).toBe(base);
    expect(litFrame(base, { primary: ['chest', 'triceps'] })).toBe(base);
    expect(litFrame(base, { primary: [] })).toBe(base);
  });
  it('every back muscle is a muscle the chart draws', () => { for (const m of BACK_MUSCLES) expect(Object.keys(LIT_REGIONS)).toContain(m); });
  it('a faint shell of the cloth is always kept, and only a main muscle opens it', () => {
    expect(LIT_LOOK.shell).toBeGreaterThanOrEqual(0.25);
    expect(LIT_LOOK.alsoFade).toBe(0);
  });
  it('chest on a bench is framed from above, a plank keeps its framing; standing front muscles keep the framing', () => {
    expect(litLieOf('ex_bench_press', 'bench')).toBe('up'); expect(litLieOf('ex_plank', undefined)).toBe('down'); expect(litLieOf('ex_squat', undefined)).toBe(null);
    expect(litFrame(base, { primary: ['chest'] }, 'up')).toEqual({ ...base, beta: 0.8 });
    expect(litFrame(base, { primary: ['abs'] }, 'down')).toBe(base);   // (a floor-level camera was shot and not kept)
    expect(litFrame(base, { primary: ['chest'] }, null)).toBe(base);
    expect(litFrame(base, { primary: ['quads'] }, 'up')).toBe(base);
  });
});
