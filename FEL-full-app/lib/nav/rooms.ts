// ROOMS — which rooms are open (owner, 2026-12-26; docs/OWNER-DECISIONS.md "Quality: closed rooms ...").
//
// "Rooms that are not open come OFF the menus and stay reachable by direct link; nothing is deleted; they return to the
// menus the day they open." A new player met seven books that all said "Opens soon", a card shop where every card was
// "NOT ON SALE YET", a Marketplace "PREVIEW", Kitchens "NOT LIVE YET", squads "coming soon" and a ladder with "Prizes
// paused". Each line was honest; together they said "under construction".
//
// THIS IS THE ONE LIST. A room listed here as closed is left out of every menu that asks (the doors under each tab, the
// Train cards, the Learn list, the Store's tabs). Its page is untouched and still opens by its address.
// TO REOPEN A ROOM: delete its line (or set `open: true`). Nothing else changes.
// lib/nav/rooms.test.ts holds the menus to this list.
//
// NO EXCEPTIONS (owner, decision card 2026-12-26: "Yes, take all four off"). Four entries had stayed on the menus only because
// older tests required them: the Books door (Profile), the Ladder door (Play), the Squads card and the Fuel card (Train). Those
// tests now say what the owner chose, and the pin fields that kept the four are gone.

export interface Room {
  /** the room's address; everything under it is the same room unless a longer address is listed */
  href: string;
  open: boolean;
  /** what the room says today that makes it closed (the words a player would meet) */
  says: string;
  /** what opens it: the switch, the table or the owner's call it waits on */
  waitsOn: string;
}

export const ROOMS: readonly Room[] = [
  { href: '/press', open: false, says: 'every book: "Opens soon"', waitsOn: 'BOOK_STORE_ENABLED and the books allow-list (payments going live: the owner)' },
  // "Your library" lives under /press and is open (owner, fitness service card 2026-12-26: "Yes, keep owned books reachable"):
  // a player who owns a book listens there today, with the book shop closed. The Store's Books tab is /press and stays closed.
  { href: '/press/library', open: true, says: '', waitsOn: '' },
  { href: '/shop', open: false, says: 'every card: "NOT ON SALE YET"', waitsOn: 'cards that unlock something in the game' },
  // the Shard Store lives under /shop and is open: earned shards are spent there today
  { href: '/shop/shards', open: true, says: '', waitsOn: '' },
  { href: '/market', open: false, says: '"PREVIEW — listings stay in this browser"', waitsOn: 'wallet sync and a server-owned market buy route' },
  { href: '/kitchens', open: false, says: '"NOT LIVE YET — checkout isn\'t connected"', waitsOn: 'the Kitchens checkout' },
  { href: '/squads', open: false, says: '"Squads and teams are coming soon."', waitsOn: 'the squads tables (pending SQL: the owner)' },
  { href: '/groups', open: false, says: '"Opens soon"', waitsOn: 'the group-booking tables and the coach store (the owner)' },
  { href: '/ladder', open: false, says: '"Prizes paused"', waitsOn: 'the ladder payouts decision (the owner)' },
  { href: '/live', open: false, says: '"Not on sale yet", "LIVE CLASS · NOT ON AIR YET"', waitsOn: 'class passes on sale (off the menus since 2026-10-27)' },
  { href: '/pro', open: false, says: '"Opens soon"', waitsOn: 'FEL Pro on the purchases allow-list (the owner)' },
  { href: '/teach', open: false, says: '"Teaching on FEL opens soon."', waitsOn: 'the teacher tables (pending SQL: the owner)' },
];

const under = (path: string, href: string): boolean => path === href || path.startsWith(`${href}/`);

/** The room an address belongs to: the longest listed address it sits under. */
export function roomFor(path: string): Room | null {
  const clean = path.split(/[?#]/)[0];
  let best: Room | null = null;
  for (const r of ROOMS) if (under(clean, r.href) && (!best || r.href.length > best.href.length)) best = r;
  return best;
}

/** Is this address in a room that is open? An address in no listed room is open. */
export const roomOpen = (path: string): boolean => roomFor(path)?.open ?? true;

/** The closed rooms, for the tests and for anyone who wants the list. */
export const CLOSED_ROOMS: readonly Room[] = ROOMS.filter((r) => !r.open);

/** Keep only the entries whose `href` is in an open room. The one filter every menu uses. */
export function openOnly<T extends { href: string }>(items: readonly T[]): T[] {
  return items.filter((i) => roomOpen(i.href));
}
