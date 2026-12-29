// THE STORE'S TABS (owner, 2026-12-26: one Store with tabs instead of six shops). The row every shop page carries at its
// top: the Store's name and one tab a shop. Links, not state: each tab is that shop's own page at its own address, so a
// bookmark, a receipt's return address and the back button all work as before. Layout only (lib/nav/store.ts).
import Link from 'next/link';
import { TYPE } from '@/lib/design/type';
import { storeTabsFor } from '@/lib/nav/store';

// Each shop keeps the column it had; the tabs take the same one, so the row lines up with the page under it.
const COLUMN: Record<string, string> = {
  '/store': 'max-w-4xl px-4',
  '/shop/shards': 'max-w-3xl px-4',
  '/cards': 'max-w-[1100px] px-4',
  '/shop': 'max-w-[1100px] px-4',
  '/press': 'max-w-5xl px-4',
  '/market': 'max-w-[1080px] px-5',
  '/pro': 'max-w-3xl px-5',
  '/wallet': 'max-w-3xl px-5',
};

export function StoreTabs({ current }: { current: string }) {
  const tabs = storeTabsFor(current);
  // picked out here, not inside the className: an address there reads as a class to tests/tailwind/dead-classes.test.ts
  const column = COLUMN[current] ?? COLUMN['/wallet'];
  return (
    <nav aria-label="Store" data-store-tabs className={`mx-auto w-full pt-6 ${column}`}>
      <p className={`${TYPE.label} text-fel-cyan`}>Store</p>
      <ul className="mt-3 flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {tabs.map((t) => (
          <li key={t.href} className="shrink-0">
            <Link href={t.href} aria-current={t.href === current ? 'page' : undefined} data-store-tab={t.href}
              className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-4 ${TYPE.label} ${t.href === current ? 'border-fel-line bg-fel-surface-2 text-fel-text' : 'border-transparent text-fel-dim hover:text-fel-text'}`}>{t.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
