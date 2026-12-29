// THE 12-COLUMN DESKTOP FRAME (docs/QUALITY-PLAN.md Q22; switch ui.deskGrid, ships 0).
//   0  the tab frame is the one 1080 px column it was: a page that passes its spans draws the same markup as one that does not;
//   1  from 1280 px up the frame is 1200 px (the top bar's width) and a 12-column grid, and each page's blocks take their spans.
// Every class the switch adds starts with `xl:` (1280 px), so a phone, a phone held sideways and a tablet cannot change.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TabPage } from '@/components/shell/tab-page';
import { HeroHeader } from '@/components/ui/fel/hero-header';
import { DESK_FRAME, DESK_GRID, DESK_HERO, DESK_SPANS, deskGridOn } from '@/lib/ui/pageFrame';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const ROOT = join(__dirname, '..', '..');
const on = (v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride('ui.deskGrid', v); };
afterEach(() => { setFeelOverride('ui.deskGrid', 0); setFeelUser(false); });
const page = (extra: Record<string, unknown>) => renderToStaticMarkup(createElement(TabPage, { eyebrow: 'Train', title: 'The work', children: createElement('section', { id: 'stats' }, 'x'), ...extra }));

describe('ui.deskGrid ships 0, and 0 is the frame as it was', () => {
  it('the switch is registered at 0 and reads 0', () => {
    expect(DESK_GRID).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.deskGrid')?.def).toBe(DESK_GRID);
    expect(deskGridOn()).toBe(false);
  });

  it('off: a page that passes its spans draws exactly what a page without them draws', () => {
    expect(page({ desk: DESK_SPANS.profile })).toBe(page({}));
    expect(page({ desk: DESK_SPANS.train })).not.toMatch(/xl:/);
    expect(page({})).toContain('max-w-[1080px]');
  });

  it('the hero without `wide` is 1080 px and has no 1280 px class', () => {
    const hero = renderToStaticMarkup(createElement(HeroHeader, { title: 'Athlete' }));
    expect(hero).toContain('max-w-[1080px]');
    expect(hero).not.toMatch(/xl:/);
  });
});

describe('ui.deskGrid 1: 1200 px and 12 columns from 1280 px up', () => {
  it('on: the frame carries the grid and the page\'s spans; a page that passes none stays one column', () => {
    on(1);
    const h = page({ desk: DESK_SPANS.profile });
    const esc = (c: string) => c.replace(/&/g, '&amp;').replace(/>/g, '&gt;');   // as the markup writes a class
    expect(h).toContain(esc(DESK_FRAME));
    expect(h).toContain(esc(DESK_SPANS.profile));
    expect(page({})).not.toMatch(/xl:/);   // the 20-odd sub-pages on this frame did not ask for the grid
  });

  it('on: the hero\'s headline column is as wide as the frame', () => {
    on(1);
    const h = renderToStaticMarkup(createElement(TabPage, { eyebrow: 'Train', title: 'The work', hero: {}, desk: '', children: null }));
    expect(h).toContain(`max-w-[1080px] ${DESK_HERO}`);
  });

  it('every class the switch adds is for 1280 px and wider only', () => {
    for (const cls of [DESK_FRAME, DESK_HERO, ...Object.values(DESK_SPANS)].join(' ').split(/\s+/).filter(Boolean)) expect(cls, cls).toMatch(/^xl:/);
  });

  it('the frame is the top bar\'s width, and a full row is 12 columns', () => {
    expect(readFileSync(join(ROOT, 'components/shell/status-rail.tsx'), 'utf8')).toContain('max-w-[1200px]');
    expect(DESK_FRAME).toContain('xl:max-w-[1200px]');
    expect(DESK_FRAME).toContain('xl:grid-cols-12');
    expect(DESK_FRAME).toContain('xl:[&>*]:col-span-12');
    // the spans of blocks that share a row add up to 12
    expect(DESK_SPANS.profile.match(/col-span-6/g)?.length).toBe(4);
    expect(DESK_SPANS.train.match(/col-span-6/g)?.length).toBe(2);
  });

  it('the three tab pages pass their spans', () => {
    for (const [f, key] of [['app/train/page.tsx', 'train'], ['app/profile/page.tsx', 'profile'], ['app/play/page.tsx', 'play']] as const) {
      expect(readFileSync(join(ROOT, f), 'utf8'), f).toContain(`desk={DESK_SPANS.${key}}`);
    }
  });
});
