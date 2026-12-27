// Owner, decision card 2026-12-26: inside Adventure's city, doors to rooms that are closed everywhere else "Show 'Opens soon'".
// The door stays in the world; its prompt says the owner's phrase; it does not take you anywhere. The rule reads lib/nav/rooms.ts,
// so reopening a room reopens every door to it (shown here by opening the rooms inside the test).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sw = vi.hoisted(() => ({ allOpen: false }));
vi.mock('@/lib/nav/rooms', async (orig) => {
  const real = await orig<typeof import('@/lib/nav/rooms')>();
  return { ...real, roomOpen: (p: string) => sw.allOpen || real.roomOpen(p) };
});

import { CLOSED_ROOMS } from '@/lib/nav/rooms';
import { CITY_DOOR_SOON, cityOpensSplit, cityPageOpen, citySoonLine } from '@/lib/adventure/city/cityClosedRooms';
import { SHOP_COPY } from '@/components/shop/shop-copy';
import { HOUSE_CARDS, SERVICE_CARDS, houseCardById } from '@/lib/adventure/city/cityServiceLinks';
import { STORM_CARDS } from '@/lib/adventure/city/cityStormside';
import { SPORTS_CARDS } from '@/lib/adventure/city/citySportsLinks';
import { ARTS_CARDS } from '@/lib/adventure/city/cityArtsLinks';
import { EDGES_CARDS } from '@/lib/adventure/city/cityEdgesLinks';
import { ERRAND_PLACES } from '@/lib/adventure/city/cityErrands';
import { CITY_DOORS } from '@/lib/adventure/city/cityDoors';
import { ArtsCardBody, artsButtons, artsSoon } from '@/app/play/city/artsCard';
import { ErrandCardBody } from '@/app/play/city/lifeTwo';
import { SoonLines } from '@/app/play/city/soonLines';

afterEach(() => { sw.allOpen = false; });

const FLAGS_ON = { liveSchedule: true, coachStore: true };
const EVERY = [...SERVICE_CARDS, ...HOUSE_CARDS, ...SPORTS_CARDS, ...ARTS_CARDS, ...EDGES_CARDS, ...STORM_CARDS, ...ERRAND_PLACES, ...CITY_DOORS, houseCardById('xr.stoppanels.crossroads')!] as ReadonlyArray<{ id: string; opens: ReadonlyArray<{ label: string; href: string }> }>;
const banners = SPORTS_CARDS.find((c) => c.id === 'fh.banners')!;
const mailbox = ERRAND_PLACES.find((p) => p.id === 'sts.mailbox')!;
const arts = (door = banners) => renderToStaticMarkup(h(ArtsCardBody, { door: door as never, flags: FLAGS_ON, signedIn: true, canEnter: false, onOpen: () => {}, onEnter: () => {} }));
const errand = () => renderToStaticMarkup(h(ErrandCardBody, { place: mailbox, signedIn: false, party: { status: 'idle', members: [], notice: null } as never, onOpen: () => {} }));
const buttons = (html: string): string[] => [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
const soonLines = (html: string): string[] => [...html.matchAll(/<p data-testid="city-door-soon"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());

describe('the city: a door to a closed room says "Opens soon" and goes nowhere', () => {
  it('the phrase is the owner\'s, the one the closed rooms\' own pages use', () => {
    expect(CITY_DOOR_SOON).toBe('Opens soon');
    expect(CITY_DOOR_SOON).toBe(SHOP_COPY.opensSoon);
    expect(citySoonLine('Books')).toBe('Books: Opens soon');
  });

  it('driven by the one list: every closed room is closed in the city, pages under it and with a query too; an open room is not', () => {
    for (const r of CLOSED_ROOMS) {
      expect(cityPageOpen(r.href), r.href).toBe(false);
      expect(cityPageOpen(`${r.href}?from=city&spot=x`), r.href).toBe(false);
    }
    expect(cityPageOpen('/kitchens/fuel')).toBe(false);
    expect(cityPageOpen('/live/schedule')).toBe(false);
    // owner, fitness service card 2026-12-26 ("Yes, keep owned books reachable"): was toBe(false)
    expect(cityPageOpen('/press/library')).toBe(true);
    expect(cityPageOpen('/press/blueprint')).toBe(false);   // a book's own page is still the closed shop
    expect(cityPageOpen('/shop/shards')).toBe(true);    // open, though it sits under the closed /shop
    expect(cityPageOpen('/signature')).toBe(true);
    expect(cityPageOpen('/play/onevone?location=rooftop')).toBe(true);
    expect(cityPageOpen(undefined)).toBe(false);
  });

  it('the doors this closes today, by place (the list a reader can check against the city)', () => {
    const closed = EVERY.flatMap((c) => cityOpensSplit(c.opens).soon.map((o) => `${c.id} · ${o.label} · ${o.href}`));
    // the four rooms the owner named are all met in the city
    for (const room of ['/press', '/ladder', '/squads', '/kitchens']) expect(closed.some((l) => l.endsWith(room) || l.includes(`${room}/`)), room).toBe(true);
    // and every one of them is in a closed room, with nothing open swept in
    for (const l of closed) expect(CLOSED_ROOMS.some((r) => l.split(' · ')[2] === r.href || l.split(' · ')[2].startsWith(`${r.href}/`)), l).toBe(true);
    expect(closed).toMatchInlineSnapshot(`
      [
        "xr.inkstand · Books · /press",
        "xr.inkstand · On live tonight · /live/schedule",
        "mk.fuel · Today's meals · /kitchens/fuel",
        "mk.fuel · FEL Kitchens · /kitchens",
        "mk.hall · FEL Kitchens · /kitchens",
        "mk.latebowl · Recipes · /kitchens",
        "mk.bazaar · The Marketplace · /market",
        "mk.store · The shop · /shop",
        "mk.store · FEL Pro · /pro",
        "mk.press · Books · /press",
        "dl.library · Teach on FEL · /teach",
        "dl.coachhouse · Groups · /groups",
        "ev.walls · The ladder · /ladder",
        "ev.teachers · Teach on FEL · /teach",
        "nx.classroom · Teach on FEL · /teach",
        "bc.house · The Live page · /live",
        "bc.house · The schedule · /live/schedule",
        "bc.showboard · The Live page · /live",
        "bc.showboard · The schedule · /live/schedule",
        "xr.tallscreen · The Live page · /live",
        "fh.arena · The ladder · /ladder",
        "fh.banners · The ladder · /ladder",
        "fh.stadium · Live events · /live",
        "com.clubhouse · Squads · /squads",
        "sts.cornerstore · Your list and today's meals · /kitchens/fuel",
        "sts.mailbox · Your squads · /squads",
        "xr.stoppanels.crossroads · The Live page · /live",
      ]
    `);
  });

  it('a card with one closed page and one open page: the closed one is a line, not a button; the open one is still a button', () => {
    expect(banners.opens.map((o) => o.href)).toEqual(['/ladder', '/signature']);
    expect(artsButtons(banners as never, FLAGS_ON).map((b) => b.href)).toEqual(['/signature']);
    expect(artsSoon(banners as never, FLAGS_ON).map((b) => b.href)).toEqual(['/ladder']);
    const html = arts();
    expect(buttons(html)).toEqual(['Weekly challenges']);
    expect(soonLines(html)).toEqual(['The ladder: Opens soon']);
    expect(html).not.toMatch(/href=/);            // no link anywhere on the card
    expect(html).not.toContain('/ladder');        // and the closed page's address is not in the markup at all
  });

  it('opened in the test, the same door is a button again and its line is gone', () => {
    sw.allOpen = true;
    expect(artsButtons(banners as never, FLAGS_ON).map((b) => b.href)).toEqual(['/ladder', '/signature']);
    expect(artsSoon(banners as never, FLAGS_ON)).toEqual([]);
    const html = arts();
    expect(buttons(html)).toEqual(['The ladder', 'Weekly challenges']);
    expect(soonLines(html)).toEqual([]);
    expect(html).not.toContain('Opens soon');
  });

  it('an errand place (the Mailbox): Squads is a line, the party is a button; opened, both are buttons', () => {
    expect(buttons(errand())).toEqual(['Your party']);
    expect(soonLines(errand())).toEqual(['Your squads: Opens soon']);
    sw.allOpen = true;
    expect(buttons(errand())).toEqual(['Your squads', 'Your party']);
    expect(soonLines(errand())).toEqual([]);
  });

  it('a line is a line: a status paragraph with no button, no link and no click', () => {
    const html = renderToStaticMarkup(h(SoonLines, { soon: [{ label: 'Books' }, { label: 'FEL Kitchens' }] }));
    expect(soonLines(html)).toEqual(['Books: Opens soon', 'FEL Kitchens: Opens soon']);
    expect(html).not.toMatch(/<button|<a |href=|onclick/i);
    expect(renderToStaticMarkup(h(SoonLines, { soon: [] }))).toBe('');
  });

  it('the page (stage.tsx): every way a card navigates refuses a closed page, and the service, promo and door cards draw the lines', () => {
    const src = readFileSync(join(process.cwd(), 'app/play/city/stage.tsx'), 'utf8');
    // the six openers and Enter's default all check the page first
    for (const guard of [
      'if (!spot || !href || !cityPageOpen(href)) return;',              // play() and openService()
      'if (!errand || !href || !cityPageOpen(href)) return;',
      'if (!art || !o || !cityPageOpen(o.href)) return;',
      'if (!sport || !o || !cityPageOpen(o.href)) return;',
      'if (!edge || !o || !cityPageOpen(o.href)) return;',
      'if (!life || !cityPageOpen(href)) return;',
    ]) expect(src, guard).toContain(guard);
    expect(src.split('if (!spot || !href || !cityPageOpen(href)) return;').length - 1).toBe(2);
    // each opener that pushes a page is guarded: no router.push of a card's page sits in a function without the check
    expect(src).toContain('const svcSplit = cityOpensSplit(svc ? serviceOpens(svc, flags) : []);');
    expect(src).toContain('<SoonLines soon={svcSoon} />');
    expect(src).toContain('<SoonLines soon={doorSplit.soon} />');
    // the house promo for a closed room (the channel's /live) is not a button either
    expect(src).toContain('const promoOpen = !!promo && (!!promo.at || cityPageOpen(promo.path));');
    expect(src).toContain('promo && !promoOpen ? [{ label: promo.cta }]');
    // Enter on an errand card takes the first OPEN page
    expect(src).toContain('cityOpensSplit(errand.opens).open[0]?.href');
  });

  it('the service cards: a place whose every page is closed keeps its card and offers nothing to press', () => {
    const allClosed = [...SERVICE_CARDS, ...HOUSE_CARDS].filter((c) => c.opens.length && !cityOpensSplit(c.opens).open.length).map((c) => c.id);
    expect(allClosed.length).toBeGreaterThan(0);
    sw.allOpen = true;
    expect([...SERVICE_CARDS, ...HOUSE_CARDS].filter((c) => c.opens.length && !cityOpensSplit(c.opens).open.length)).toEqual([]);
  });
});
