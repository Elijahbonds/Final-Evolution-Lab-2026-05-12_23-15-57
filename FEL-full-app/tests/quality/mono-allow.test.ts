// THE TYPEWRITER FACE ONLY WHERE FIGURES LINE UP (docs/QUALITY-PLAN.md Q16 and section 8, "Type roles"; switch ui.monoWords, ships 0).
// lib/design/mono-allow.json sorts every `font-mono` on the pages outside games and tools, file by file:
//   figures   the allow-list: a number, a time, a code, a field, a table. They keep the typewriter face.
//   words     literal words only. Each carries the marker `fel-face-app`, which ui.monoWords 1 draws in the app's text face.
//   unsorted  not yet sorted (a value from a variable that reads as words, a class the file does not spell out, a held file).
// What this holds:
//   - a page file may not hold MORE typewriter uses than the list gives it, and a new page file starts at none: a new use is
//     either a figure someone adds to the list on purpose, or it is not written in the typewriter face;
//   - the marker sits on exactly the "words" uses, always beside `font-mono`, and nowhere in a game or a tool;
//   - the switch ships 0, and at 0 nothing reads the marker.
// The list is rewritten by: npx tsx scripts/probes/quality-p6/mono-read.mts --json=lib/design/mono-allow.json
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import allow from '@/lib/design/mono-allow.json';
import { MONO_HELD, monoHeld, monoScope } from '@/lib/design/monoScope';
import { MONO_WORDS, MONO_WORDS_MARK, monoWordsOn, typeSnapPath } from '@/lib/ui/pageFrame';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const ROOT = join(__dirname, '..', '..');
const list = allow as { measured: string; figures: Record<string, number>; words: Record<string, number>; unsorted: Record<string, number> };

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) { if (e !== 'node_modules' && e !== 'api') walk(p, out); } else if (/\.tsx$/.test(e) && !/\.test\.tsx$/.test(e)) out.push(p);
  }
  return out;
}
/** `font-mono` as a class inside a quoted string (not `font-mono-x`, not a variant's tail). Comments are not classes. */
const monoUses = (src: string): number => (src.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').match(/(?<![\w:-])font-mono\b(?!-)/g) ?? []).length;
const marks = (src: string): number => (src.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').match(/\bfel-face-app\b/g) ?? []).length;
const files = ['app', 'components'].flatMap((d) => walk(join(ROOT, d))).map((f) => ({ rel: relative(ROOT, f), src: readFileSync(f, 'utf8') }));
const listed = (rel: string): number => (list.figures[rel] ?? 0) + (list.words[rel] ?? 0) + (list.unsorted[rel] ?? 0);

describe('ui.monoWords ships 0, and 0 moves nothing', () => {
  it('the switch is registered at 0 and reads 0', () => {
    expect(MONO_WORDS).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.monoWords')?.def).toBe(MONO_WORDS);
    expect(monoWordsOn()).toBe(false);
  });

  it('the marker has ONE rule, written under the attribute only the layout\'s MonoWords sets', () => {
    const css = ['app/theme.css', 'app/globals.css'].map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n');
    const rules = css.split('\n').filter((l) => l.includes(`.${MONO_WORDS_MARK}`));
    expect(rules).toEqual(['html[data-fel-mono-words] .fel-face-app { font-family: var(--font-sans, ui-sans-serif), system-ui, sans-serif; }']);
    const src = readFileSync(join(ROOT, 'components/shell/mono-words.tsx'), 'utf8');
    expect(src).toContain('if (on && typeSnapPath(pathname)) root.dataset.felMonoWords');
    expect(src).toContain('return null;');
    expect(readFileSync(join(ROOT, 'app/layout.tsx'), 'utf8')).toContain('<MonoWords />');
    const setters = files.filter((f) => /felMonoWords|data-fel-mono-words/.test(f.src)).map((f) => f.rel);
    expect(setters).toEqual(['components/shell/mono-words.tsx']);
  });

  it('the face it draws is the app\'s text face, the one Tailwind\'s font-sans names', () => {
    const tw = readFileSync(join(ROOT, 'tailwind.config.ts'), 'utf8');
    expect(tw).toContain("sans: ['var(--font-sans, ui-sans-serif)', 'system-ui', 'sans-serif']");
  });

  it('never in a game, a 3D place, a developer page or a tool (the gate of the sizes)', () => {
    for (const p of ['/play/onevone', '/play/mirror/assess', '/dev/rig', '/studio', '/screen', '/controller/abc']) expect(typeSnapPath(p), p).toBe(false);
    for (const p of ['/', '/play', '/train', '/profile', '/modes', '/party']) expect(typeSnapPath(p), p).toBe(true);
  });
});

describe('the typewriter face on pages: the list, and nothing over it', () => {
  it('the counters tell a class from a look-alike and from a comment (controls)', () => {
    expect(monoUses('<p className="font-mono text-[12px]">A</p><b className="sm:font-mono-x font-monospace">')).toBe(1);
    expect(monoUses('// font-mono in a comment\n<p className="font-mono fel-face-app">')).toBe(1);
    expect(marks('<p className="font-mono fel-face-app">A</p> {/* fel-face-app */}')).toBe(1);
    expect(monoScope('components/games/boot-splash.tsx')).toBe('game');
    expect(monoScope('components/studio/studio-shell.tsx')).toBe('tool');
    expect(monoScope('components/party/party-room.tsx')).toBe('page');
  });

  it('no page file holds more typewriter uses than the list gives it; a new page file starts at none', () => {
    const over: string[] = [];
    for (const f of files) {
      if (monoScope(f.rel) !== 'page') continue;
      const n = monoUses(f.src);
      if (n > listed(f.rel)) over.push(`${f.rel}: ${listed(f.rel)} listed, ${n} written`);
    }
    expect(over).toEqual([]);
  });

  it('the list holds no more than the 2026-12-29 reading: 513 uses, 249 figures', () => {
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(sum(list.figures) + sum(list.words) + sum(list.unsorted)).toBeLessThanOrEqual(513);
    expect(sum(list.figures)).toBeLessThanOrEqual(249);
    for (const rel of [...Object.keys(list.figures), ...Object.keys(list.words), ...Object.keys(list.unsorted)]) expect(monoScope(rel), rel).toBe('page');
  });

  it('the marker sits on exactly the "words" uses, always beside font-mono, and never in a game, a tool or a held file', () => {
    const wrong: string[] = [];
    for (const f of files) {
      const m = marks(f.src);
      if (f.rel === 'components/shell/mono-words.tsx') continue;
      if (m !== (list.words[f.rel] ?? 0)) wrong.push(`${f.rel}: ${list.words[f.rel] ?? 0} listed as words, ${m} marked`);
      if (m && (monoScope(f.rel) !== 'page' || monoHeld(f.rel))) wrong.push(`${f.rel}: marked, but it is a game, a tool or a held file`);
      if (m !== (f.src.match(/\bfont-mono fel-face-app\b/g) ?? []).length) wrong.push(`${f.rel}: a marker that is not beside font-mono`);
    }
    expect(wrong).toEqual([]);
  });

  it('a held file gives its reason, and money, consent and tool pages are held', () => {
    for (const why of Object.values(MONO_HELD)) expect(why.length).toBeGreaterThan(8);
    for (const rel of ['components/arena-view.tsx', 'components/wallet/coin-store.tsx', 'app/consent/guardian/[token]/page.tsx', 'app/admin/funnel/page.tsx', 'app/play/mirror/_components/mirror-harness.tsx', 'components/coach-store/offer-card.tsx']) expect(monoHeld(rel), rel).not.toBeNull();
    expect(monoHeld('components/party/party-room.tsx')).toBeNull();
  });
});
