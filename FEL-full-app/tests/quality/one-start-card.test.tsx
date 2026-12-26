// QUALITY-PLAN Q6: one start card, behind ui.oneStartCard. It ships 0 (the owner has not answered decision 7), and at 0
// the card is exactly what it was.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SplashCard } from '@/components/games/boot-splash';
import { ONE_START_CARD, START_CARD_OPTIONS_LABEL, oneStartCard } from '@/lib/ui/firstRun';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { COLOR } from '@/lib/design/tokens';

const card = (modeId: string) => renderToStaticMarkup(h(SplashCard, { modeId, title: 'T', goal: 'G', phase: 'ready', onStart: () => {}, onRetry: () => {} }));
const on = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('ui.oneStartCard', 1); };

beforeEach(() => { resetFeelForTests(); });
afterEach(() => { resetFeelForTests(); });

describe('ui.oneStartCard', () => {
  it('ships 0, and its catalogue row says so', () => {
    expect(ONE_START_CARD).toBe(0);
    expect(oneStartCard()).toBe(false);
    const k = FEEL_KNOB_BY_ID.get('ui.oneStartCard')!;
    expect([k.def, k.min, k.max, k.step]).toEqual([0, 0, 1, 1]);
  });
  for (const mode of ['dunk', 'onevone', 'karate', 'velocitykart', 'golf', 'skateboard']) {
    it(`${mode}: at 0 the card is as before (controls and pickers drawn, no Options button, the mode's own start colour)`, () => {
      const html = card(mode);
      expect(html).not.toContain('data-splash-options');
      expect(html).toContain('CONTROLS');
      expect(html).toMatch(/<div data-splash-pickers="true" class="contents">/);
    });
    it(`${mode}: at 1 it is the title, one start button in the one colour, and Options (closed)`, () => {
      on();
      expect(oneStartCard()).toBe(true);
      const html = card(mode);
      expect(html).toContain('data-splash-options');
      expect(html).toContain(`aria-expanded="false"`);
      expect(html).toContain(START_CARD_OPTIONS_LABEL);
      expect(html).not.toContain('CONTROLS');                                   // the controls table is under Options
      expect(html).toMatch(/data-splash-pickers="true" class="contents" style="display:none"/);   // and so is every picker
      expect(html.match(/TAP TO START/g)).toHaveLength(1);
      expect(html.toLowerCase()).toContain(`background:${COLOR.cyan.toLowerCase()}`);
    });
  }
});
