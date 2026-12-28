// quality wave 6 loose end (pass 9 noted it; `chars.builderTabs`, 0 = the Studio as before). With the tool row on, Undo and
// Redo were drawn twice on Face, Shape, Parts, Paint and Clothing: in the new row and in each tab's old one. With the switch
// on the old ones are not drawn; with it off (the prop unset) each tab's markup is the markup it had. No DOM in this runner,
// so as the other component tests here: a server render is the first paint, and the Closet's wiring is read from source.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShapeTab } from './shape-tab';
import { PartsTab } from './parts-tab';
import { PaintTab } from './paint-tab';
import { ClothesTab } from './clothes-tab';
import { TabTools } from './tab-tools';

const noop = () => {};
const hist = { canUndo: true, canRedo: true, onUndo: noop, onRedo: noop };
type Extra = { toolRowAbove?: boolean };
const TABS: Record<string, (x: Extra) => string> = {
  shape: (x) => renderToStaticMarkup(createElement(ShapeTab, { shape: { face: {}, body: {} }, presentation: null, onShape: noop, onPresentation: noop, locks: [], onLocks: noop, onRoll: noop, numbersSaved: true, ...hist, ...x })),
  parts: (x) => renderToStaticMarkup(createElement(PartsTab, { parts: [], onChange: noop, accent: '#00E5FF', ...hist, ...x })),
  paint: (x) => renderToStaticMarkup(createElement(PaintTab, { layers: [], suit: false, onChange: noop, onSuit: noop, accent: '#00E5FF', ...hist, ...x })),
  clothes: (x) => renderToStaticMarkup(createElement(ClothesTab, { clothes: [], onChange: noop, accent: '#00E5FF', locks: [], onLocks: noop, onRoll: noop, ...hist, ...x })),
};
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;
const UNDO = /aria-label="Undo"/g, REDO = /aria-label="Redo"/g;

describe('one Undo and one Redo a tab (chars.builderTabs)', () => {
  for (const [name, render] of Object.entries(TABS)) {
    it(`${name}: off (the prop unset, or false) the tab is drawn as before, with its own Undo and Redo`, () => {
      const before = render({});
      expect(count(before, UNDO)).toBe(1);
      expect(count(before, REDO)).toBe(1);
      expect(render({ toolRowAbove: false })).toBe(before);
    });
    it(`${name}: on, its own Undo and Redo are not drawn, and nothing else of the tab changes`, () => {
      const before = render({}), after = render({ toolRowAbove: true });
      expect(count(after, UNDO)).toBe(0);
      expect(count(after, REDO)).toBe(0);
      // the markup with the two buttons cut out of it IS the new markup: everything else (Randomise, the locks, the budget) stays
      const cut = before.replace(/<button[^>]*aria-label="(?:Undo|Redo)"[^>]*>.*?<\/button>/g, '');
      expect(count(before, /<button/g) - count(cut, /<button/g)).toBe(2);
      expect(after).toBe(cut);
    });
    it(`${name}: on, with the tool row above it, the page has exactly one Undo and one Redo for the tab`, () => {
      const row = renderToStaticMarkup(createElement(TabTools, { tab: name as never, canUndo: true, canRedo: true, onUndo: noop, onRedo: noop, atStart: true, onReset: noop }));
      const page = row + render({ toolRowAbove: true });
      expect(count(page, /aria-label="Undo the last change"/g) + count(page, UNDO)).toBe(1);
      expect(count(page, /aria-label="Redo the change you undid"/g) + count(page, REDO)).toBe(1);
    });
  }

  it('the Closet passes it only with the switch on, to all four tabs, and hides the Face tab\'s own pair the same way', () => {
    const src = readFileSync('components/closet-view.tsx', 'utf8');
    expect(count(src, /\{\.\.\.\(tabsOn \? \{ toolRowAbove: true \} : \{\}\)\}/g)).toBe(4);
    for (const t of ['ShapeTab', 'PartsTab', 'PaintTab', 'ClothesTab']) {
      expect(src, t).toMatch(new RegExp(`<${t} [^]*?toolRowAbove: true[^]*?/>`));
    }
    // Face: its old pair is inside `!tabsOn`, and is the only such pair in the file
    const face = /\{!tabsOn && \(<>\s*<button type="button" onClick=\{\(\) => setHist\(undo\)\}[^]*?aria-label="Undo"[^]*?<button type="button" onClick=\{\(\) => setHist\(redo\)\}[^]*?aria-label="Redo"[^]*?<\/>\)\}/;
    expect(src).toMatch(face);
    expect(count(src, /aria-label="Undo" title="Undo \(Ctrl\+Z\)"/g)).toBe(1);
    // the switch still starts off, so the first paint is the Studio as before
    expect(src).toContain('const [tabsOn, setTabsOn] = useState(false);');
  });
});
