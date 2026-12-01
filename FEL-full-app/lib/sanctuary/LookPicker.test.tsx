// The look picker on the partner card (owner 2026-12-01, "Colours and accessories": "Turn them on"): every option is opened by hearts and
// nothing else, a locked one cannot be pressed and says what it needs, the worn one is marked, every target is phone sized, and with
// both switches off nothing is drawn.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LookPicker } from './LookPicker';
import { ACCESSORIES, SANCTUARY_ACCESSORIES_ON, SANCTUARY_TINT_ON, TINTS, lookOptions } from './custom';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const html = (hearts: number, o: { tintOn?: boolean; accessoriesOn?: boolean; tint?: string; accessory?: string } = {}) =>
  renderToStaticMarkup(createElement(LookPicker, {
    hearts, look: { tint: o.tint ?? 'element', accessory: o.accessory ?? 'none' }, tintOn: o.tintOn ?? true, accessoriesOn: o.accessoriesOn ?? true, onPick: () => {},
  }));
const button = (h: string, testId: string): string => h.match(new RegExp(`<button[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? '';

describe('the look picker (slice 4, ON since 2026-12-01)', () => {
  it('ships ON: the code constants and the feel knobs agree', () => {
    expect(SANCTUARY_TINT_ON).toBe(1);
    expect(SANCTUARY_ACCESSORIES_ON).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('sanctuary.tintOn')!.def).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('sanctuary.accessoriesOn')!.def).toBe(1);
  });

  it('opens options by hearts only: at two hearts, the first three of each row', () => {
    const o = lookOptions(2, { tint: 'moss', accessory: 'scarf' });
    expect(o.tints.map((t) => t.open)).toEqual([true, true, true, false, false]);
    expect(o.accessories.map((a) => a.open)).toEqual([true, true, true, false, false]);
    expect(o.tints.find((t) => t.selected)!.id).toBe('moss');
    expect(o.accessories.find((a) => a.selected)!.id).toBe('scarf');
    expect(lookOptions(5, { tint: 'element', accessory: 'none' }).tints.every((t) => t.open)).toBe(true);
    expect(lookOptions(0, { tint: 'element', accessory: 'none' }).tints.filter((t) => t.open).map((t) => t.id)).toEqual(['element']);
  });

  it('draws a locked option disabled, with the hearts it needs; an open one pressable; the worn one checked', () => {
    const h = html(1, { tint: 'cream' });
    expect(button(h, 'sanctuary-tint-coral')).toContain('disabled=""');
    expect(button(h, 'sanctuary-tint-coral')).toContain('Opens at 4 hearts');
    expect(button(h, 'sanctuary-acc-scarf')).not.toContain('disabled=""');
    expect(button(h, 'sanctuary-tint-cream')).toContain('aria-checked="true"');
    expect(button(h, 'sanctuary-tint-element')).toContain('aria-checked="false"');
    for (const x of [...TINTS.map((t) => `sanctuary-tint-${t.id}`), ...ACCESSORIES.map((a) => `sanctuary-acc-${a.id}`)]) {
      expect(button(h, x), x).toMatch(/min-h-\[44px\]/);
      expect(button(h, x), x).toMatch(/min-w-\[44px\]/);
    }
    expect(h).toContain('Nothing here is bought.');
  });

  it('each row follows its own switch; both off draws nothing', () => {
    expect(html(5, { tintOn: false })).not.toContain('sanctuary-tint-');
    expect(html(5, { accessoriesOn: false })).not.toContain('sanctuary-acc-');
    expect(html(5, { tintOn: false, accessoriesOn: false })).toBe('');
  });

  it('five a row: two rows fit a phone card (390 px wide, the card 358 px less its padding)', () => {
    const src = readFileSync('lib/sanctuary/LookPicker.tsx', 'utf8');
    expect(src.match(/grid-cols-5/g)?.length).toBe(2);
    expect(TINTS.length).toBe(5);
    expect(ACCESSORIES.length).toBe(5);
    // 5 × 44 px + 4 gaps of 6 px = 244 px, inside the card's 334 px
    expect(5 * 44 + 4 * 6).toBeLessThan(334);
  });
});
