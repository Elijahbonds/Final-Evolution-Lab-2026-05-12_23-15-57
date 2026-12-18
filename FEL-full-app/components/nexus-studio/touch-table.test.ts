// finish-p9: no Studio command is keyboard-only. Every keyboard handler in components/nexus-studio is read from its source; each key
// it answers must have a row in STUDIO_TOUCH_TABLE for its area, and each row's touch control must really be in the file it names.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STUDIO_TOUCH_TABLE, type TouchArea } from './touch-table';

const dir = __dirname;
const src = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
const read = (f: string) => readFileSync(join(dir, f), 'utf8');
const keysOf = (area: TouchArea) => new Set(STUDIO_TOUCH_TABLE.filter((r) => r.area === area).map((r) => r.key));

/** The body of a handler: from `start` to the first line that closes it (`end`). */
function body(text: string, start: string, end: string): string {
  const i = text.indexOf(start);
  expect(i, start).toBeGreaterThanOrEqual(0);
  return text.slice(i, text.indexOf(end, i));
}

describe('every Studio command has a touch path (finish-p9)', () => {
  it('each row names a control that is really in its file', () => {
    expect(STUDIO_TOUCH_TABLE.length).toBeGreaterThan(40);
    for (const r of STUDIO_TOUCH_TABLE) expect(src(r.file), `${r.area} ${r.key}: ${r.find}`).toContain(r.find);
  });

  it('the shell: undo, redo, save and the key sheet (shortcuts.ts shellCommand)', () => {
    const s = readFileSync(join(process.cwd(), 'lib/nexus-studio/shortcuts.ts'), 'utf8');
    const b = body(s, 'export function shellCommand', '\n}\n');
    const keys = new Set<string>();
    for (const m of b.matchAll(/if \(mod && k === '(\w)'\) return e\.shiftKey/g)) { keys.add(`mod+${m[1]}`); keys.add(`mod+shift+${m[1]}`); }
    for (const m of b.matchAll(/if \(mod && k === '(\w)'\) return '/g)) keys.add(`mod+${m[1]}`);
    if (b.includes("e.key === '?'")) keys.add('?');
    expect([...keys].sort()).toEqual([...keysOf('everywhere')].sort());
  });

  it('the venue editor: every key its handler answers (the NEX-05 table, carried whole)', () => {
    const b = body(read('venue-editor.tsx'), 'const onKey = (e: KeyboardEvent) => {', "window.addEventListener('keydown', onKey)");
    const keys = new Set<string>();
    for (const m of b.matchAll(/if \(mod && k === '(\w)'\)/g)) keys.add(`mod+${m[1]}`);
    if (b.includes('if (e.shiftKey) studio.redo()')) keys.add('mod+shift+z');
    for (const m of b.matchAll(/case '([\w]+)':/g)) keys.add(m[1]);
    const rows = keysOf('venue');
    for (const k of keys) expect(rows.has(k), `venue key ${k}`).toBe(true);
  });

  it('the asset list, the script graph and the two sheets', () => {
    const grid = body(read('asset-browser.tsx'), 'export function gridMove', '\n}\n');
    for (const m of grid.matchAll(/key === '(\w+)'/g)) expect(keysOf('assets').has(m[1].toLowerCase()), `assets ${m[1]}`).toBe(true);
    const se = read('script-editor.tsx');
    const g = body(se, 'const onKey = (e: RKeyboardEvent) => {', '\n  };');
    for (const m of g.matchAll(/e\.key === '(\w+)'/g)) expect(keysOf('script').has(m[1].toLowerCase()), `script ${m[1]}`).toBe(true);
    const step = body(se, 'const KEY_STEP', '\n');
    for (const m of step.matchAll(/(Arrow\w+):/g)) expect(keysOf('script').has(m[1].toLowerCase()), `script ${m[1]}`).toBe(true);
    expect(read('help-sheet.tsx')).toContain("e.key === 'Escape'"); expect(keysOf('help').has('escape')).toBe(true);
    expect(read('projects-sheet.tsx')).toContain("e.key === 'Escape'"); expect(keysOf('projects').has('escape')).toBe(true);
  });

  it('no other Studio component listens to the keyboard (a new handler needs rows here first)', () => {
    const known = new Set(['venue-editor.tsx', 'studio-app.tsx', 'asset-browser.tsx', 'script-editor.tsx', 'help-sheet.tsx', 'projects-sheet.tsx',
      'made-game-play.tsx']);   // lane/made-mp: its rows are the 'play' rows naming made-game-play.tsx / made-game-board.tsx
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.tsx') && !x.includes('.test.'))) {
      const t = read(f);
      const listens = /addEventListener\('keydown'|onKeyDown=/.test(t);
      if (listens) expect(known.has(f), `${f} listens to keys but has no rows in STUDIO_TOUCH_TABLE`).toBe(true);
    }
  });

  it('lane/made-mp: a made game keys (player 1 and player 2 on one screen) each have a play row with a touch path', () => {
    expect(read('made-game-play.tsx')).toContain("window.addEventListener('keydown', down)");
    for (const k of ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd', 'space', 'i', 'j', 'k', 'l', 'enter']) expect(keysOf('play').has(k), k).toBe(true);
  });

  it('a selected script wire has its own Delete button (it was Delete / Backspace only), and the node delete is thumb-sized on a phone', () => {
    const se = read('script-editor.tsx');
    expect(se).toContain('data-testid="script-wire-delete" aria-label="Delete wire"');
    expect(se).toMatch(/aria-label="Delete node"[^\n]{0,240}?max-md:h-11 max-md:w-11/);   // the onClick arrow has a ">" in it
  });
});
