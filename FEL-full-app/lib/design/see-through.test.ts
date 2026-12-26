// THE SEE-THROUGH SCALE (lib/design/tokens.ts SEE_THROUGH; owner 2026-12-26: "Yes, exact-match tokens").
// A see-through token is a NAME for a colour that was already on the page, so each of these is a statement of "no change":
//   - every token compiles to exactly the declaration its hand-written class compiles to;
//   - every family sorts, in the stylesheet Tailwind writes, where its hand-written classes sorted among themselves, and
//     on the same side of every solid fel-* colour (STYLE_GUIDE.md section 1, "The trap");
//   - the white TEXT steps start at the readability floor, and the source floor judges a token at its own alpha;
//   - no token is used with an opacity modifier (that would be another colour under this one's name).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import loadConfig from 'tailwindcss/loadConfig';
import type { Config } from 'tailwindcss';
import { contrastOnSurfaces, scanTextColours, textColourAlpha, textColourHex } from '@/lib/readable/sourceScan';
import { BODY_CONTRAST_MIN, SEE_THROUGH, SEE_THROUGH_USE, TAILWIND_FEL, TAILWIND_FEL_ALL, TAILWIND_FEL_SEE_THROUGH, seeThrough, type SeeThroughFamily } from './tokens';

const ROOT = join(__dirname, '..', '..');
const config = loadConfig(join(ROOT, 'tailwind.config.ts')) as Config;
const FAMILIES = Object.keys(SEE_THROUGH) as SeeThroughFamily[];
const pairs = FAMILIES.flatMap((f) => SEE_THROUGH[f].steps.map((n) => {
  const { property, raw } = SEE_THROUGH_USE[f];
  return { f, n, raw: `${property}-${raw}/${n}`, token: `${property}-fel-${f}-${n}` };
}));

/** Each class's place in the stylesheet and what it declares, from one compile with the app's own config. */
async function compile(classes: string[]): Promise<Map<string, { pos: number; decl: string }>> {
  const css = (await postcss([tailwind({ ...config, content: [{ raw: classes.join(' '), extension: 'html' }] })]).process('@tailwind utilities;', { from: undefined })).root;
  const out = new Map<string, { pos: number; decl: string }>();
  let pos = 0;
  css.walkRules((r) => {
    pos += 1;
    const cls = r.selector.replace(/^\./, '').replace(/\\(.)/g, '$1');
    if (!classes.includes(cls)) return;
    let decl = '';
    r.walkDecls((d) => { decl += `${d.prop}:${d.value};`; });
    out.set(cls, { pos, decl });
  });
  return out;
}

describe('the see-through scale: names for colours that were already there', () => {
  it('the scale is small, and every step is a whole percent written as Tailwind writes it', () => {
    expect(FAMILIES).toEqual(['white', 'wash', 'wire', 'backdrop']);
    expect(pairs.length).toBe(27);
    expect(seeThrough('white', 60)).toBe('rgb(255 255 255 / 0.6)');
    expect(seeThrough('wash', 5)).toBe('rgb(255 255 255 / 0.05)');
    expect(seeThrough('backdrop', 75)).toBe('rgb(0 0 0 / 0.75)');
    expect(Object.keys(TAILWIND_FEL_SEE_THROUGH).length).toBe(27);
    // no see-through name shadows a solid token, and the config gets both
    for (const k of Object.keys(TAILWIND_FEL_SEE_THROUGH)) expect(k in TAILWIND_FEL, k).toBe(false);
    expect(Object.keys(TAILWIND_FEL_ALL).length).toBe(Object.keys(TAILWIND_FEL).length + 27);
    expect(readFileSync(join(ROOT, 'tailwind.config.ts'), 'utf8')).toMatch(/fel: TAILWIND_FEL_ALL/);
  });

  it('EXACT: every token compiles to the same declaration as its hand-written class', async () => {
    const css = await compile(pairs.flatMap((p) => [p.raw, p.token]));
    for (const p of pairs) {
      expect(css.get(p.token)?.decl, p.token).toBeTruthy();
      expect(css.get(p.token)!.decl, `${p.token} is ${p.raw}`).toBe(css.get(p.raw)!.decl);
    }
  });

  it('control: a rounded step would not be exact (white/6 is not white/5)', async () => {
    const css = await compile(['border-white/6', 'border-fel-wire-5', 'border-fel-wire-6']);
    expect(css.get('border-fel-wire-5')!.decl).not.toBe(css.get('border-white/6')!.decl);
    expect(css.get('border-fel-wire-6')!.decl).toBe(css.get('border-white/6')!.decl);
  });

  it('ORDER: inside a family the tokens sort as the hand-written classes did', async () => {
    const css = await compile(pairs.flatMap((p) => [p.raw, p.token]));
    for (const f of FAMILIES) {
      const mine = pairs.filter((p) => p.f === f);
      const byRaw = [...mine].sort((a, b) => css.get(a.raw)!.pos - css.get(b.raw)!.pos).map((p) => p.n);
      const byToken = [...mine].sort((a, b) => css.get(a.token)!.pos - css.get(b.token)!.pos).map((p) => p.n);
      expect(byToken, f).toEqual(byRaw);
    }
    // the two fills: black sorted before white, and backdrop sorts before wash
    expect(css.get('bg-fel-backdrop-60')!.pos).toBeLessThan(css.get('bg-fel-wash-5')!.pos);
    expect(css.get('bg-black/60')!.pos).toBeLessThan(css.get('bg-white/5')!.pos);
  });

  it('ORDER: white, wash and wire sort after every solid fel-* colour, backdrop before, as white and black do', async () => {
    const solid = Object.keys(TAILWIND_FEL);
    const classes = [...pairs.flatMap((p) => [p.raw, p.token]), ...(['text', 'bg', 'border'] as const).flatMap((prop) => solid.map((s) => `${prop}-fel-${s}`))];
    const css = await compile(classes);
    for (const p of pairs) {
      const prop = SEE_THROUGH_USE[p.f].property;
      for (const s of solid) {
        const other = css.get(`${prop}-fel-${s}`)!.pos;
        expect(Math.sign(css.get(p.token)!.pos - other), `${p.token} against ${prop}-fel-${s}`).toBe(Math.sign(css.get(p.raw)!.pos - other));
      }
    }
  });

  it('white as text starts at the floor: every step clears 4.5:1 on every text surface, and 45 % would not', () => {
    for (const n of SEE_THROUGH.white.steps) expect(contrastOnSurfaces('#ffffff', n / 100), `white-${n}`).toBeGreaterThanOrEqual(BODY_CONTRAST_MIN);
    expect(Math.min(...SEE_THROUGH.white.steps)).toBe(50);
    expect(contrastOnSurfaces('#ffffff', 0.45)).toBeLessThan(BODY_CONTRAST_MIN);
  });

  it('the source floor judges a token at its own alpha, exactly as it judges the hand-written class', () => {
    expect(textColourHex('fel-white-60')).toBe('rgb(255 255 255 / 0.6)');
    expect(textColourAlpha('fel-white-60')).toBe(0.6);
    expect(textColourAlpha('white', 60)).toBe(0.6);
    expect(textColourAlpha('white')).toBe(1);
    expect(textColourAlpha('fel-dim')).toBe(1);
    expect(textColourAlpha('fel-white-60', 30)).toBe(0.3);   // a modifier replaces the alpha, as Tailwind does
    expect(scanTextColours('text-fel-white-50 text-fel-white-90')).toEqual([]);
    // control: the scan is not blind to the family. The same token pushed under the floor is found, at white/30's ratio.
    const under = scanTextColours('text-fel-white-60/30');
    expect(under.map((f) => f.ratio)).toEqual(scanTextColours('text-white/30').map((f) => f.ratio));
    expect(under.length).toBe(1);
  });

  it('no see-through token carries an opacity modifier anywhere in the app', () => {
    const bad: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir)) {
        const p = join(dir, e);
        if (statSync(p).isDirectory()) { if (e !== 'node_modules') walk(p); continue; }
        if (!/\.tsx?$/.test(e) || /\.test\.tsx?$/.test(e)) continue;
        for (const m of readFileSync(p, 'utf8').matchAll(/-fel-(?:white|wash|wire|backdrop)-\d+\/\d+/g)) bad.push(`${p.slice(ROOT.length + 1)}: ${m[0]}`);
      }
    };
    for (const top of ['app', 'components', 'lib']) walk(join(ROOT, top));
    expect(bad).toEqual([]);
  });
});
