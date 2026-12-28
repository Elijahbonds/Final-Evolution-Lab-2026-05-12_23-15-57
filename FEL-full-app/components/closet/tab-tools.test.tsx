// quality pass 9 (plan Phase 2, the builder tabs; `chars.builderTabs`). No DOM in this runner (node environment), so as the
// other component tests here: a server render is the real first paint, and the Closet's wiring is read from source.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TabTools } from './tab-tools';
import { BodyControls } from './character-controls';
import { TAB_GUIDE } from '@/lib/creator/look/studio/tabGuide';

const render = (o: Partial<Parameters<typeof TabTools>[0]> = {}) => renderToStaticMarkup(createElement(TabTools, {
  tab: 'paint', canUndo: true, canRedo: false, onUndo: () => {}, onRedo: () => {}, atStart: false, onReset: () => {}, ...o,
}));
const body = (o: { plainWords?: boolean; height?: number } = {}) => renderToStaticMarkup(createElement(BodyControls, {
  body: 'male', frame: o.height ? { heightScale: o.height, buildScale: 1 } : null, scanOwned: false, numbersSaved: true, onBody: () => {}, onFrame: () => {},
  ...(o.plainWords ? { plainWords: true } : {}),
}));

describe('the tab tool row', () => {
  it('every tab gets the same three tools and its own plain words', () => {
    for (const t of TAB_GUIDE) {
      const html = render({ tab: t.id });
      expect(html, t.id).toContain(t.help.replace(/'/g, '&#x27;'));
      expect(html).toContain('aria-label="Undo the last change"');
      expect(html).toContain('aria-label="Redo the change you undid"');
      expect(html).toContain(`aria-label="Reset the ${t.label} tab"`);
      expect(html).toContain(`data-tab-tools="${t.id}"`);
    }
  });

  it('each button is a 44 px touch target and is disabled when it would do nothing', () => {
    const html = render({ canUndo: false, canRedo: false, atStart: true });
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(3);
    for (const b of buttons) { expect(b).toContain('min-h-11'); expect(b).toContain('min-w-11'); expect(b).toContain(' disabled=""'); }
    expect(html).toContain('Nothing to reset here yet.');
    expect(html).toContain('aria-label="Nothing to reset on Paint"');
    const live = render();
    expect(live.match(/<button[^>]* disabled=""[^>]*>/g) ?? []).toHaveLength(1);   // only Redo
    expect(live).not.toContain('Nothing to reset here yet.');
  });

  it('the reset is asked twice: the first paint shows no confirm line', () => {
    const html = render();
    expect(html).not.toContain('Yes, reset');
    const src = readFileSync('components/closet/tab-tools.tsx', 'utf8');
    expect(src).toContain('onClick={() => setAsking(true)}');
    expect(src).toContain('onClick={() => { setAsking(false); p.onReset(); }}');
    expect(src).toContain("useEffect(() => { setAsking(false); }, [p.tab]);");   // a question does not follow to the next tab
  });
});

describe('the Closet draws it only with the switch on', () => {
  const src = readFileSync('components/closet-view.tsx', 'utf8');
  it('reads the switch after mount and starts off, so the first paint is the Studio as before', () => {
    expect(src).toContain('const [tabsOn, setTabsOn] = useState(false);');
    // `builderTabsOn` in this file is the owner's ten-tab builder (ui.closetBuilderTabs); this switch comes in under its own name
    expect(src).toContain('builderTabsOn as toolRowOn');
    expect(src).toContain('useEffect(() => { setTabsOn(toolRowOn()); }, []);');
  });
  it('the tool row, the sketch-only heading, the chip scroll and the height words all hang on it', () => {
    expect(src).toMatch(/\{tabsOn && \(!builderOn \|\| builderTab === null\) && \(\s*<TabTools tab=\{tab\}/);   // never over a panel of the ten-tab builder
    expect(src).toContain('const sketchEye = tabsOn && soonField(');
    expect(src).toContain('{!sketchEye && gEyeShape}');
    expect(src).toContain('{!sketchMouth && gMouth}');
    expect(src).toContain('{!sketchNose && gNose}');
    expect(src).toContain('{(sketchEye || sketchMouth || sketchNose) && (');
    expect(src).toMatch(/useEffect\(\(\) => \{\s*if \(!tabsOn\) return;/);
    expect(src).toContain('{...(tabsOn ? { plainWords: true } : {})}');
  });
  it('the reset is one undo step on the character, and the tools use the Studio history that was already there', () => {
    expect(src).toContain('setSlot((s) => resetTab(tab, s));');
    expect(src).toContain("if (tab === 'skins') { setSkinCardId(null); return; }");
    expect(src).toContain("onUndo={() => act('undo')} onRedo={() => act('redo')}");
    expect(src).toContain('atStart={tabIsAtStart(tab, slot, { skinCardId })} onReset={resetThisTab}');
  });
});

describe('height in words', () => {
  it('off: the Body controls render exactly as before', () => {
    const html = body({ height: 1.03 });
    expect(html).not.toContain('data-height-words');
    expect(html).not.toContain('taller than standard');
    expect(html).toContain('Looks only: ranked and fixed-frame modes play every body at 1.0.');
  });
  it('on: the height is said in words under its slider, with what height is not', () => {
    const html = body({ height: 1.03, plainWords: true });
    expect(html).toContain('3 percent taller than standard');
    expect(html).toContain('It never changes how far you reach or how you score.');
    expect(body({ plainWords: true })).toContain('Standard height');
    // the slider itself and its range did not move
    expect(html).toMatch(/<input type="range" min="0\.96" max="1\.04"[^>]*aria-label="Height"/);
  });
});
