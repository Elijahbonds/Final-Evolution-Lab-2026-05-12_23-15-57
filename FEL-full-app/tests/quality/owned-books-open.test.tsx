// "Your library" is open while the book shop is closed (owner, fitness service card 2026-12-26: "Yes, keep owned books
// reachable"). Both ways: the library and its city door work; the shop, its Store tab and every other door to it do not.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  session: { user: { id: 'buyer-1', email: 'buyer@fel.test' } } as { user: { id?: string; email?: string } } | null,
  isAdult: true,
  rows: [] as { bookSlug: string; format: string; status: string }[],
}));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ prisma: {} }));
vi.mock('@/lib/coach-store/adult', () => ({ isVerifiedAdult: async () => h.isAdult }));
vi.mock('@/components/public-chrome', () => ({ PublicTopBar: () => null }));
vi.mock('@/components/press/audio-player', () => ({ AudioPlayer: ({ bookSlug }: { bookSlug: string }) => <div data-player={bookSlug} /> }));
vi.mock('@/lib/books/bookStore', async (importActual) => {
  const actual = await importActual<typeof import('@/lib/books/bookStore')>();
  return { ...actual, prismaBookStore: () => ({ claimByEmail: async () => 0, listActive: async () => h.rows }) };
});

import LibraryPage from '@/app/press/library/page';
import { CLOSED_ROOMS, openOnly, roomFor, roomOpen } from '@/lib/nav/rooms';
import { STORE_TABS, storeTabsFor } from '@/lib/nav/store';
import { DOORS } from '@/lib/nav/doors';
import { cityOpensSplit, cityPageOpen } from '@/lib/adventure/city/cityClosedRooms';
import { SERVICE_CARDS } from '@/lib/adventure/city/cityServiceLinks';
import { SHOP_COPY } from '@/components/shop/shop-copy';

const render = async () => renderToStaticMarkup(await LibraryPage());
/** every address a rendered page links to */
const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

beforeEach(() => {
  h.session = { user: { id: 'buyer-1', email: 'buyer@fel.test' } };
  h.isAdult = true;
  h.rows = [];
});

describe('the one list: the library is open, the book shop is not', () => {
  it('/press/library is its own open room under the closed /press, the way /shop/shards sits under /shop', () => {
    expect(roomOpen('/press/library')).toBe(true);
    expect(roomFor('/press/library')?.href).toBe('/press/library');
    expect(roomOpen('/press/library?from=city')).toBe(true);
    expect(roomOpen('/shop/shards')).toBe(true);
  });
  it('the shop itself, a book page and the receipt stay closed', () => {
    for (const p of ['/press', '/press/blueprint', '/press/receipt', '/press/librarything']) expect(roomOpen(p), p).toBe(false);
    expect(CLOSED_ROOMS.map((r) => r.href)).toContain('/press');
    expect(CLOSED_ROOMS.map((r) => r.href)).not.toContain('/press/library');
  });
  it("the Store's Books tab stays off the tabs, and the Books door stays off the menus", () => {
    expect(STORE_TABS.find((t) => t.label === 'Books')?.href).toBe('/press');
    expect(storeTabsFor('/store').map((t) => t.label)).toEqual(['Coins', 'Shards', 'Cards', 'Wallet']);
    expect(openOnly(DOORS).some((d) => d.href === '/press' || d.href.startsWith('/press/'))).toBe(false);
  });
});

describe('the city: the Pressroom door', () => {
  const press = SERVICE_CARDS.find((p) => p.opens.some((o) => o.href === '/press/library'));
  it('"Your library" is a working door again, and "Books" beside it still says Opens soon', () => {
    expect(press).toBeTruthy();
    const { open, soon } = cityOpensSplit(press!.opens);
    expect(open.map((o) => o.label)).toEqual(['Your library']);
    expect(soon.map((o) => o.label)).toEqual(['Books']);
    expect(cityPageOpen('/press/library')).toBe(true);
    expect(cityPageOpen('/press')).toBe(false);
  });
});

describe('the library page links nowhere into the closed shop', () => {
  const intoShop = (html: string) => hrefs(html).filter((u) => u !== '/press/library' && !u.includes('next=') && (u === '/press' || u.startsWith('/press/')));

  it('an adult with zero books: the empty line, then "Books" and the one "Opens soon" line; no link to the shop, no test-mode bar', async () => {
    const html = await render();
    expect(html).toContain('No audiobooks on this account yet.');
    expect(html).toContain('data-closed-room="/press"');
    expect(html).toContain('data-opens-soon');
    expect(html).toContain(SHOP_COPY.opensSoon);
    expect(html).not.toContain('Browse the catalog');
    expect(intoShop(html)).toEqual([]);
    expect(html).not.toContain('data-owner-note');
    expect(html).not.toMatch(/test mode|EXAMPLE/i);
    expect(html).not.toContain('data-player');
  });

  it('signed out: Log in comes back to the library; the way to the shop is the Opens soon line, not a link', async () => {
    h.session = null;
    const html = await render();
    expect(html).toContain('Log in to listen to your books.');
    expect(hrefs(html)).toContain('/login?next=%2Fpress%2Flibrary');
    expect(html).not.toContain('Browse the books');
    expect(html).toContain('data-closed-room="/press"');
    expect(intoShop(html)).toEqual([]);
  });

  it('an owner: the player is there, and the title is words, not a link to the book page in the shop', async () => {
    h.rows = [{ bookSlug: 'blueprint', format: 'audiobook', status: 'ACTIVE' }];
    const html = await render();
    expect(html).toContain('data-player="blueprint"');
    expect(intoShop(html)).toEqual([]);
    expect(html).not.toContain('data-closed-room');   // an owner is not sent to the shop at all
  });

  it('under 18 or age unknown: the birth-year line, no player, nothing into the shop', async () => {
    h.isAdult = false;
    const html = await render();
    expect(html).toContain('confirm your birth year');
    expect(html).not.toContain('data-player');
    expect(intoShop(html)).toEqual([]);
  });
});
