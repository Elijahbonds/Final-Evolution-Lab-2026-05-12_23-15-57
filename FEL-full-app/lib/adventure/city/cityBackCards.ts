/**
 * LANTERNSIDE — "Back to the city" on the arts', sports' and edges' pages (lane/city-finish, 2026-12-17; the "What is left" lines of
 * city-c4a and city-c6 in docs/FEEL-PANEL.md; docs/WORLD-LOCATIONS-SPEC.md §5.4 step 5).
 *
 * C3's chip (components/shell/city-back-chip.tsx) knew the services' and the house's cards only (cityServiceLinks.serviceCardById).
 * Here the arts', sports' and edges' cards join them, in the chip's own shape (a ServiceCard):
 *   pages  a card's buttons that open a real page (no `mode`: the party, the squads, the Creator hub, the Closet, Train, the ladder...)
 *          show the chip, as a service's do;
 *   games  a card's game buttons (`mode`) never show it: §5.4 step 4, the game's end screen brings you back beside the door. They
 *          are `keep`: the return mark is not spent there, so the end screen still finds it. (The racing grids and places open games
 *          only, so the chip never shows for them: their end screen comes back.)
 *
 * Pure data, lean: the three card modules have type imports only, so the chip loads this (by dynamic import, only on a page that
 * carries a city mark or `?from=city`) without the city's or Venice's world code.
 */

import { ARTS_CARDS } from './cityArtsLinks';
import { SPORTS_CARDS } from './citySportsLinks';
import { EDGES_CARDS } from './cityEdgesLinks';
import { STORE_CARD, STORE_SPOT } from './storeDoor';   // lane/homes-cities: the Build Store's door
import { serviceCardById, type ServiceCard } from './cityServiceLinks';

interface PlaceCard { id: string; name: string; district: string; line: string; note?: string; colors: ServiceCard['colors']; opens: ReadonlyArray<{ label: string; href: string; mode?: string }> }

const asBack = (c: PlaceCard): ServiceCard => ({
  id: c.id, name: c.name, district: c.district, look: 'door', line: c.line, ...(c.note ? { note: c.note } : {}), colors: c.colors,
  opens: c.opens.filter((o) => !o.mode).map((o) => ({ label: o.label, href: o.href })),
  keep: c.opens.filter((o) => !!o.mode).map((o) => o.href),
});

/** The arts', sports' and edges' cards in the chip's shape, by id. */
export const PLACE_BACK_CARDS: ReadonlyMap<string, ServiceCard> = new Map(
  [...ARTS_CARDS, ...SPORTS_CARDS, ...EDGES_CARDS].map((c) => [c.id, asBack(c as PlaceCard)] as const),
);

/** The chip's lookup with the places too: a service's or the house's card first (C3's, unchanged), then an arts, sports or edges card. */
export const backCardById = (id: string | null | undefined): ServiceCard | undefined => (id ? serviceCardById(id) ?? PLACE_BACK_CARDS.get(id) ?? (id === STORE_SPOT ? STORE_CARD : undefined) : undefined);
