// QUALITY-PLAN Q5 (owner, 2026-12-26): Play leads with one main button and four tiles that follow the player.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PLAY_LEAD_COUNT, PLAY_LEAD_DEFAULTS, PLAY_RECENT_MAX, isLeadPlace, leadTiles, parseRecent, withPlay } from './playLead';
import { leadPlaces } from './playLeadPlaces';
import { shelvedModes } from './families';
import { PlayLead } from '@/components/shell/play-lead';

const ROOT = join(__dirname, '..', '..');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const places = leadPlaces({ city: true, cityLabel: 'Lanternside' });

describe('the four tiles', () => {
  it('a new player gets the four defaults, in order', () => {
    expect(PLAY_LEAD_DEFAULTS).toEqual(['dunkContest', 'hoops1v1', 'story', 'city']);
    expect(leadTiles([], places).map((t) => t.id)).toEqual(['dunkContest', 'hoops1v1', 'story', 'city']);
    expect(leadTiles([], places).map((t) => t.label)).toEqual(['Flight Night', 'Ones', 'Story', 'Lanternside']);
  });
  it('they follow the player: the places opened last come first, the defaults fill the rest, never a repeat', () => {
    const t = leadTiles(['/play/velocity-kart', '/play/onevone'], places).map((x) => x.href);
    expect(t).toHaveLength(PLAY_LEAD_COUNT);
    expect(t.slice(0, 2)).toEqual(['/play/velocity-kart', '/play/onevone']);
    expect(new Set(t).size).toBe(4);
    expect(leadTiles(['/play/onevone?x=1', '/play/onevone/'], places)[0].id).toBe('hoops1v1');   // one place, however it was written
  });
  it('an address that is not a place today is skipped (a parked mode, a typo)', () => {
    expect(leadTiles(['/play/not-a-mode', '/admin'], places).map((x) => x.id)).toEqual(['dunkContest', 'hoops1v1', 'story', 'city']);
  });
  it('with the city switched off its tile is a spare, and there are still four', () => {
    const noCity = leadPlaces({ city: false, cityLabel: '' });
    const t = leadTiles([], noCity).map((x) => x.id);
    expect(t).toHaveLength(4);
    expect(t).not.toContain('city');
    expect(t[3]).toBe('hoops3v3');
  });
  it('every game on the shelf can be a tile, by the name the shelf uses', () => {
    for (const k of shelvedModes()) expect(places.some((p) => p.id === k), k).toBe(true);
  });
});

describe('the record on the device', () => {
  it('newest first, no repeats, capped', () => {
    expect(withPlay(['/a', '/b'], '/b')).toEqual(['/b', '/a']);
    let r: string[] = [];
    for (let i = 0; i < 30; i++) r = withPlay(r, `/play/m${i}`);
    expect(r).toHaveLength(PLAY_RECENT_MAX);
    expect(r[0]).toBe('/play/m29');
  });
  it('anything unreadable is a new player', () => {
    for (const raw of [null, '', 'nope', '{"a":1}', '[1,2]']) expect(parseRecent(raw as string | null)).toEqual([]);
    expect(parseRecent('["/play/dunk","x",3]')).toEqual(['/play/dunk']);
  });
  it('only a place a tile could show is recorded, and it holds addresses only', () => {
    expect(isLeadPlace('/play/dunk', places)).toBe(true);
    expect(isLeadPlace('/play', places)).toBe(false);
    expect(isLeadPlace('/play/shared/abc', places)).toBe(false);
    const src = read('lib/nav/playLead.ts');
    expect(src).not.toMatch(/prisma|fetch\(|\/api\//);          // no table, no server call
    expect(read('app/play/layout.tsx')).toContain('<PlayRecorder places={LEAD_PLACES} />');
  });
});

describe('the Play page', () => {
  const page = read('app/play/page.tsx');
  it('one main button, the four tiles in the hero, and the server draws the new-player four', () => {
    expect(page.match(/<PrimaryCta /g)).toHaveLength(1);
    expect(page).toContain("chips: <PlayLead places={leadPlaces({ city: cityPlayChipOn(), cityLabel: t('play.city') })} />,");
    const html = renderToStaticMarkup(h(PlayLead, { places }));
    expect(html.match(/data-play-tile=/g)).toHaveLength(4);
    expect(html).toContain('data-play-lead-follows="0"');
    for (const name of ['Flight Night', 'Ones', 'Story', 'Lanternside']) expect(html).toContain(name);
  });
  it('no door was removed: the eight that stood in the hero are all still on the page, below the shelf', () => {
    const more = page.slice(page.indexOf('<div data-play-more-doors'));
    for (const id of ['play-venice-entry', 'play-arena-entry', 'play-sanctuary-entry', 'play-city-entry', 'play-party-entry', 'play-vertical-entry', 'play-screen-entry']) expect(more, id).toContain(id);
    expect(more).toContain('href="/multiplayer"');
    expect(page.indexOf('<PlayShelf />')).toBeLessThan(page.indexOf('<div data-play-more-doors'));
  });
});

describe('"All modes" is grouped (it was nine phone screens)', () => {
  const src = read('app/modes/page.tsx');
  it('each family is a group that opens in place, the first one open, every mode still in the page', () => {
    expect(src).toContain('<details className="fel-surface group p-4 md:p-5" open={open} data-modes-group={title}>');
    expect(src).toContain('open={i === 0}');
    expect(src).toContain('{tiles.map((tile) => <ModeCard key={tile.key} tile={tile} guest={guest} />)}');   // no filter: none removed
    expect(src).toMatch(/<summary className="flex min-h-11 /);                                                  // a 44 px target
  });
});
