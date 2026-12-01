// The Sanctuary's doors (slice 7; owner 2026-12-01, "Door / listing for /play/sanctuary": "Add a door now"): Play lists it beside
// the other places with their own page (Venice, the Physics Arena), the partner picker offers it, the page has its way back to Play,
// and it stays a place, not a game (in no mode picker, recording no session, not indexed).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PartnerPicker } from '@/components/adventure/PartnerPicker';
import { ENABLED_BABYLON_MODES, MODES } from '@/lib/babylon/modes/registry';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { lookup } from '@/lib/i18n';
import playMessages from '@/messages/en/play.json';
import { SANCTUARY_DOORS_ON, SANCTUARY_HREF, sanctuaryDoorOn } from './door';

const play = readFileSync('app/play/page.tsx', 'utf8');
const loader = readFileSync('app/play/sanctuary/loader.tsx', 'utf8');
const page = readFileSync('app/play/sanctuary/page.tsx', 'utf8');
const stage = readFileSync('app/play/sanctuary/stage.tsx', 'utf8');

describe('the Sanctuary\'s doors (ON since 2026-12-01)', () => {
  it('ships ON: the code constant, the feel knob and the read agree', () => {
    expect(SANCTUARY_DOORS_ON).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('sanctuary.doorsOn')!.def).toBe(1);
    expect(sanctuaryDoorOn()).toBe(true);
    expect(SANCTUARY_HREF).toBe('/play/sanctuary');
  });

  it('Play lists it as a chip beside Venice and the Physics Arena, behind the switch, with its own words', () => {
    const venice = play.indexOf('play-venice-entry'), arena = play.indexOf('play-arena-entry'), sanct = play.indexOf('play-sanctuary-entry');
    expect(venice).toBeGreaterThan(0);
    expect(sanct).toBeGreaterThan(arena);
    expect(play).toMatch(/\{sanctuaryDoorOn\(\) && <Chip href=\{SANCTUARY_HREF\} prefetch=\{false\} testId="play-sanctuary-entry"/);
    expect(lookup({ play: playMessages }, 'play.sanctuary')).toBe('The Sanctuary');
  });

  it('the partner picker offers it (saving the pick first), and the Sanctuary\'s own picker does not', () => {
    const on = renderToStaticMarkup(createElement(PartnerPicker, { slots: [], onPick: () => {}, sanctuaryDoor: true }));
    const off = renderToStaticMarkup(createElement(PartnerPicker, { slots: [], onPick: () => {}, sanctuaryDoor: false }));
    expect(on).toMatch(/<a href="\/play\/sanctuary"[^>]*data-testid="partner-sanctuary-door"/);
    expect(off).not.toContain('partner-sanctuary-door');
    expect(renderToStaticMarkup(createElement(PartnerPicker, { slots: [], onPick: () => {} }))).toContain('partner-sanctuary-door');   // the default is the switch
    expect(stage).toContain('<PartnerPicker slots={slots} onPick={pick} cards sanctuaryDoor={false} />');
  });

  it('the way back: a 44 px link to Play on screen from the first paint (the deep link is never a dead end)', () => {
    expect(loader).toMatch(/<Link href="\/play" data-testid="sanctuary-back"[^>]*\n?[^>]*min-h-\[44px\] min-w-\[44px\]/);
  });

  it('stays a place, not a game: registered, in no mode picker, not indexed', () => {
    expect(MODES.sanctuary).toBeDefined();
    expect(ENABLED_BABYLON_MODES.has('sanctuary')).toBe(false);
    expect(page).toContain('index: false');
    expect(stage).toContain('resultSink: async () => {}');
  });
});
