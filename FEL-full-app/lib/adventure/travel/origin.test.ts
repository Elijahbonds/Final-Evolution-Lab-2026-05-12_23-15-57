// lane/travel: you always come back the way you came (docs/WORLD-SEAMS.md, the ways back that were lost).
import { describe, expect, it } from 'vitest';
import { ORIGIN_TTL_MS, withOrigin } from './origin';
import { leaveLabel, veniceReturnHref } from '@/lib/adventure/coast/door';
import { coastHrefFor, coastReturnHref, launchHref } from '@/lib/adventure/coast/spotReturn';
import { SPORT_SPOTS } from '@/lib/adventure/coast/zoneTown';
import { terrainY, walkable } from '@/lib/adventure/coast/zoneLayout';
import { storyExitFor } from '@/lib/adventure/venice/storyDoor';
import { sanctuaryBackFor } from '@/lib/sanctuary/door';
import { COAST_GATE_AT, coastGateSpawn, nearCoastGate } from '@/lib/sanctuary/coastGate';
import { CITY_HERE, cityCoastHref, cityReturnHref, cityStoryHref, writeCityReturn } from '@/lib/adventure/city/cityReturn';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
const search = (href: string): string => (href.includes('?') ? `?${href.split('?')[1]}` : '');
const boat = (href: string, now: number, s: ReturnType<typeof mem>): string => veniceReturnHref(withOrigin('coast', search(href), now, s));

describe('the way back is kept', () => {
  it('the city, the Coast, then a surf heat or the Sanctuary, the Coast again: the boat still goes to the city', () => {
    for (const back of [coastHrefFor(SPORT_SPOTS[0].id), sanctuaryBackFor('?from=coast')!.href]) {
      const s = mem();
      expect(boat(cityCoastHref(), 0, s)).toBe('/play/city?spot=pier.end');
      expect(boat(back, 1000, s)).toBe('/play/city?spot=pier.end');
      expect(boat(back, ORIGIN_TTL_MS + 1, s)).toContain('/play/venice');   // a day later it is a new visit
    }
  });
  it('from Venice it is Venice, and the Coast opened afresh forgets the last trip', () => {
    const s = mem();
    boat('/play/coast?from=venice&spot=pier.end', 0, s);
    expect(boat(coastHrefFor('volley.net'), 5, s)).toBe('/play/venice?spot=pier.end');
    boat(cityCoastHref(), 6, s); boat('/play/coast', 7, s);
    expect(boat(coastHrefFor('volley.net'), 8, s)).toContain('/play/venice');
  });
  it('the story remembers the city across the Sanctuary', () => {
    const s = mem(), exit = (href: string, now: number) => storyExitFor(withOrigin('story', search(href), now, s)).href;
    expect(exit(cityStoryHref('story.gate'), 0)).toBe('/play/city?spot=story.gate');
    expect(exit(sanctuaryBackFor('?from=story')!.href, 1)).toBe('/play/city?spot=story.gate');
    expect(exit('/play/adventure', 2)).toBe('/play');
    expect(exit(sanctuaryBackFor('?from=story')!.href, 3)).toBe('/play');
  });
  it('back from the Sanctuary you stand by its sign on the Coast, on ground, facing it, outside its ring', () => {
    const at = coastGateSpawn(search(sanctuaryBackFor('?from=coast')!.href), terrainY)!;
    expect(walkable(at.pos.x, at.pos.z)).toBe(true);
    expect(at.pos.y).toBeCloseTo(terrainY(at.pos.x, at.pos.z));
    expect(nearCoastGate(at.pos.x, at.pos.z)).toBe(false);
    expect(Math.hypot(at.pos.x + Math.sin(at.yaw) * 4.5 - COAST_GATE_AT[0], at.pos.z + Math.cos(at.yaw) * 4.5 - COAST_GATE_AT[1])).toBeLessThan(0.01);
    expect(coastGateSpawn('?spot=volley.net', terrainY)).toBeNull();
  });
  it('a Coast sport left mid-game goes to the Coast: the shell reads it, and its header says so', async () => {
    const net = SPORT_SPOTS[0], href = launchHref(net);
    expect(coastReturnHref(net.route, search(href), 0, mem())).toBe(coastHrefFor(net.id));
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('components/games/game-shell.tsx', 'utf8')).toMatch(/setLeaveHref\(cityReturnHref\([^;]+veniceReturnHref\([^;]+coastReturnHref\(/);
    expect(['/play/city?spot=a', '/play/coast', '/play/venice'].map(leaveLabel)).toEqual(['City', 'Coast', 'Venice']);
  });
  it('tiebreak comes back to its city door, and a game from the map to where you stood', () => {
    const s = mem();
    writeCityReturn('fh.clay', '/play/tiebreak?from=city&spot=fh.clay', 0, s);
    expect(cityReturnHref('/play/tennis', '?variant=tiebreak', 1, s)).toBe('/play/city?spot=fh.clay');
    writeCityReturn(CITY_HERE, '/play/golf', 2, s);
    expect(cityReturnHref('/play/golf', '', 3, s)).toBe('/play/city');
    expect(cityReturnHref('/play/surf', '', 3, s)).toBeNull();
  });
});
