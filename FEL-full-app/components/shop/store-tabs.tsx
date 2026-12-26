// THE STORE'S TABS (owner, 2026-12-26: one Store with tabs instead of six shops). The row every shop page carries at its
// top: the Store's name and one tab a shop. Links, not state: each tab is that shop's own page at its own address, so a
// bookmark, a receipt's return address and the back button all work as before. Layout only (lib/nav/store.ts).
import Link from 'next/link';
import { TYPE } from '@/lib/design/type';
import { storeTabsFor } from '@/lib/nav/store';

export function StoreTabs({ current }: { current: string }) {
  const tabs = storeTabsFor(current);
  return (
    <nav aria-label="Store" data-store-tabs className="mx-auto w-full max-w-3xl px-5 pt-6">
      <p className={`${TYPE.label} text-fel-cyan`}>Store</p>
      <ul className="-mx-1 mt-3 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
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
