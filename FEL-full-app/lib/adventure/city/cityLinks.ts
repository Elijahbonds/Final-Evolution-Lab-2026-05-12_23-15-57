/**
 * LANTERNSIDE: the city's ways back that other pages read (lane/city-c2, phase C2; owner card 2026-12-08). LEAN ON PURPOSE: no
 * import, so the party bar (the root layout's, on every page) and a page's first-paint way out (the Sanctuary's loader) can read it
 * without the city's or Venice's world code. cityReturn.ts takes its route, its `from` word and its return key from here.
 *
 *   back     a page with its own corner link (the Sanctuary) goes back to the city beside the door it was opened from
 *            (`?from=city&spot=<id>`), else its usual way (null here).
 *   party    "your party only walks your city" (pick 5): Venice's rule (hubReturn), the city's words. The host's ACTIVITY line names
 *            the court ("In Lanternside · The Commons Courts", at most 40 characters: netd's ACTIVITY_MAX) just before "Start
 *            together"; each member's countdown reads the HOST's line and comes back to the city, beside that court. The line is
 *            the page's own words, never typed, so it is the same for a teen.
 * Pure apart from the session storage it writes (in try/catch).
 */

export const CITY_ROUTE = '/play/city';
export const FROM_CITY = 'city';
export const CITY_RETURN_KEY = 'fel.city.return';
/** A spot id as the city writes them ('com.courts', 'court.run', 'xr.gate.stonerise'). */
const SPOT_RE = /^[a-z0-9.]{1,40}$/;

/** A page's way out when the city opened it: the city beside that door. Null when it was not opened from the city. */
export function cityBackFor(search: string | null | undefined): { href: string; label: string } | null {
  let q: URLSearchParams;
  try { q = new URLSearchParams(search ?? ''); } catch { return null; }
  const spot = q.get('spot');
  if (q.get('from') !== FROM_CITY || !spot || !SPOT_RE.test(spot)) return null;
  return { href: `${CITY_ROUTE}?${new URLSearchParams({ spot }).toString()}`, label: 'City' };
}

export const CITY_ACTIVITY_PREFIX = 'In Lanternside · ';
/** The city's party seats: Venice's two (hubReturn PARTY_MODE_FOR_SPOT: 1v1 and 3v3) and the city's courts that seat a party. */
export const CITY_PARTY_PLACES: Readonly<Record<string, { mode: string; words: string }>> = {
  'court.ones': { mode: 'onevone', words: 'Venice Court 1' },
  'court.run': { mode: 'threevthree', words: 'Venice Court 2' },
  'com.courts': { mode: 'threevthree', words: 'The Commons Courts' },
  'fh.lanterngym': { mode: 'threevthree', words: 'The Lantern Gym' },
};
export const cityPartyMode = (spot: string | null | undefined): string | undefined => (spot ? CITY_PARTY_PLACES[spot]?.mode : undefined);

/** The host's activity line at a city court, or null where there is no party seat. */
export function cityActivity(spot: string): string | null {
  const p = CITY_PARTY_PLACES[spot];
  return p ? `${CITY_ACTIVITY_PREFIX}${p.words}` : null;
}

/** For a member's countdown: the city court the HOST started the game from (their activity line names it), else null. */
export function partyCityReturn(members: readonly { host: boolean; activity: string | null }[]): string | null {
  const line = members.find((m) => m.host)?.activity ?? null;
  if (!line || !line.startsWith(CITY_ACTIVITY_PREFIX)) return null;
  const words = line.slice(CITY_ACTIVITY_PREFIX.length).trim();
  return Object.entries(CITY_PARTY_PLACES).find(([, p]) => p.words === words)?.[0] ?? null;
}

/** The return mark (cityReturn's `fel.city.return`), written by a member's countdown, so the end screen finds the court. */
export function writeCityPartyMark(spot: string, href: string, now: number): void {
  try { window.sessionStorage.setItem(CITY_RETURN_KEY, JSON.stringify({ spot, route: href.split('?')[0], at: now })); } catch { /* convenience only */ }
}
