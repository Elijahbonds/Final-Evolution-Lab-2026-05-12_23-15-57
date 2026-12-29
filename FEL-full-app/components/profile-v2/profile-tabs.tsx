'use client';
// THE PROFILE'S TABS (docs/QUALITY-PLAN.md Q21; ui.profileFirst, ships 0). The four long blocks under the first screen (stats,
// badges, squad, highlights), one shown at a time, on the kit's segmented tabs. Every block is rendered by the server and stays
// in the page; the ones not picked are `hidden`, so nothing is fetched on a tap and a link to /profile#badges still lands on
// its block (the address's #block picks the tab when the page opens and whenever it changes).
import { useEffect, useState, type ReactNode } from 'react';
import { SegmentedTabs, type Segment } from '@/components/ui/fel/segmented-tabs';

export interface ProfileTab extends Segment { panel: ReactNode }

/** The tab an address fragment names ('#badges' → 'badges'), or null. Pure. */
export function tabFromHash(hash: string, ids: readonly string[]): string | null {
  const id = hash.replace(/^#/, '');
  return ids.includes(id) ? id : null;
}

export function ProfileTabs({ tabs, label }: { tabs: readonly ProfileTab[]; label: string }) {
  const ids = tabs.map((t) => t.id);
  const [tab, setTab] = useState(ids[0]);
  useEffect(() => {
    // a block that was hidden when the browser looked for the fragment is brought into view once its tab is shown
    const read = () => {
      const t = tabFromHash(window.location.hash, ids);
      if (!t) return;
      setTab(t);
      requestAnimationFrame(() => document.getElementById(t)?.scrollIntoView({ block: 'start' }));
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
    // the tab ids are fixed for the life of the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div data-profile-tabs className="mt-9">
      {/* the row scrolls sideways by itself on a narrow phone, so the page never does */}
      <div className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none] [&_[role=tab]]:px-3 sm:[&_[role=tab]]:px-4">
        <SegmentedTabs items={tabs} value={tab} onChange={setTab} label={label} idBase="profile-tab" />
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" data-profile-panel={t.id} aria-labelledby={`profile-tab-${t.id}`} hidden={t.id !== tab} className="[&>section]:mt-5">
          {t.panel}
        </div>
      ))}
    </div>
  );
}
