// THE STORE — one room with tabs (owner, 2026-12-26: "ONE Store with tabs instead of six shops").
// Layout only. Each tab is the shop page that already existed, at the address it already had; nothing about what a thing
// costs, which currency buys it, or how it is bought is here or changed by this. A tab whose room is not open
// (lib/nav/rooms.ts) is not shown, and comes back the day its room opens.
import { openOnly, roomOpen } from './rooms';

export interface StoreTab { href: string; label: string }

/** The tab names are the OWNER'S (decision card 2026-12-26, "Approve as listed"): Coins, Shards, Cards, Card shop, Books, Marketplace,
 *  Pro, Wallet. Shortened from each shop's own title; a change to one is a new question for the owner. */

export const STORE_TABS: readonly StoreTab[] = [
  { href: '/store', label: 'Coins' },            // Coin Store
  { href: '/shop/shards', label: 'Shards' },     // Shard Store
  { href: '/cards', label: 'Cards' },            // Creator Cards
  { href: '/shop', label: 'Card shop' },         // Creator Card Shop
  { href: '/press', label: 'Books' },            // FEL Press
  { href: '/market', label: 'Marketplace' },
  { href: '/pro', label: 'Pro' },                // FEL Pro
  { href: '/wallet', label: 'Wallet' },          // Your balances
];

/** The Store's front door: where "Store" on a menu goes. */
export const STORE_HOME = '/store';

/** The tabs to draw on a shop page: the open rooms, and the page you are on even if its room is closed (reached by link). */
export function storeTabsFor(current: string): StoreTab[] {
  const open = openOnly(STORE_TABS);
  return STORE_TABS.filter((t) => open.includes(t) || t.href === current);
}

/** Is this address one of the Store's pages? */
export const inStore = (path: string): boolean => STORE_TABS.some((t) => path === t.href || path.startsWith(`${t.href}/`));
export { roomOpen };
