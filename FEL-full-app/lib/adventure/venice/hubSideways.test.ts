// lane/venice-arrival (owner 2026-12-01: Venice "loses the player on arrival"). On a sideways phone (844 x 390) the camera keeps the player
// at the screen's centre, and the first-visit hint (a fresh arrival) and the walk-up card (back from a court, the boat or the story: you
// land in the ring, so it is up at once) sat across that centre. Measured on a production build: the hint over the player on the cold
// arrival, the card over them back from Court 1. venue.veniceSidewaysPanels moves both to the top-left column on a short landscape screen.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SIDEWAYS_PANEL_CLASS, sidewaysPanelClass, VENICE_SIDEWAYS_PANELS } from './hubUi';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const read = (f: string) => readFileSync(join(__dirname, '../../../', f), 'utf8');

describe('venue.veniceSidewaysPanels: the hint and the card leave the middle of a sideways phone', () => {
  it('ships ON; 0 adds nothing (today\'s place exactly)', () => {
    expect(VENICE_SIDEWAYS_PANELS).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('venue.veniceSidewaysPanels')?.def).toBe(1);
    expect(sidewaysPanelClass(true)).toBe(SIDEWAYS_PANEL_CLASS);
    expect(sidewaysPanelClass(false)).toBe('');
  });
  it('only on the app\'s sideways rule (a short landscape screen): upright and desktop keep their place', () => {
    const parts = SIDEWAYS_PANEL_CLASS.split(' ');
    for (const p of parts) expect(p.startsWith('[@media(orientation:landscape)_and_(max-height:520px)]:')).toBe(true);
    // the top-left column: under the way back (top-3, 44 px), left of the mini-map, above the touch deck
    expect(parts.map((p) => p.split(']:')[1])).toEqual(['top-16', 'bottom-auto', 'right-auto', 'mx-0', 'w-[17.5rem]']);
  });
  it('the card and the hint both wear it', () => {
    expect(read('app/play/venice/stage.tsx')).toMatch(/data-testid="venice-walkup" className=\{`absolute inset-x-4 \$\{wayfinding \? 'top-\[9\.25rem\]' : 'top-\[4\.25rem\]'\} mx-auto max-w-sm \$\{sideways\}/);
    expect(read('app/play/venice/stage.tsx')).toMatch(/useEffect\(\(\) => \{ setSideways\(sidewaysPanelClass\(\)\); \}, \[\]\);/);
    expect(read('app/play/venice/wayfinding.tsx')).toMatch(/data-testid="venice-hint"[^\n]*\$\{sidewaysPanelClass\(\)\}/);
  });
});
