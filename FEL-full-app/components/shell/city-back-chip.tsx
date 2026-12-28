'use client';

// CityBackChip — "Back to the city" (lane/city-c3, phase C3 of docs/WORLD-LOCATIONS-SPEC.md; §5.4 step 5: "a small 'Back to the city'
// chip in the app shell when the return mark is fresh"). Mounted once in the root layout; it renders NOTHING unless the page was
// opened by one of Lanternside's real-service doors (`?from=city&spot=<door>`, or the city's return mark naming that door while you
// are on one of its pages). Opened from a menu or a link, a page shows nothing new: the city is never a step in front of a page.
// It changes no page: a small fixed chip over the corner, a link back to the city beside the door. Behind `city.services`.
// Leaving the door's pages for another page spends the mark (only a service door's: a game's end screen still finds its own).
// LEAN: it reads lib/adventure/city/cityServiceLinks (no import of the city's or Venice's world code). The feel panel (its knob list
// is ~350 KB of source) is loaded only on a page where the chip would show, never in every page's bundle.
// lane/city-finish: the arts', sports' and edges' pages too (cityBackCards: their real pages, never their games), loaded the same way.

import Link from 'next/link';
import { t } from '@/lib/i18n';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { leavesServicePages, serviceBackFor, spendServiceMark, type MarkLike } from '@/lib/adventure/city/cityServiceLinks';

/** cityUi.CITY_SERVICES, repeated so this chip does not pull the city's UI module into every page (cityServices.test.ts holds it). */
const CITY_SERVICES_DEF = 1;
/** cityReturn's mark key (cityServiceLinks RETURN_KEY; cityServices.test.ts holds it equal). lane/city-finish */
const CITY_RETURN_KEY = 'fel.city.return';

const session = (): MarkLike | null => { try { return window.sessionStorage; } catch { return null; } };

export function CityBackChip() {
  const pathname = usePathname() || '/';
  const [back, setBack] = useState<{ href: string; name: string } | null>(null);
  useEffect(() => {
    let live = true;
    setBack(null);
    try {
      const store = session();
      if (leavesServicePages(pathname, store)) spendServiceMark(store);
      const show = (b: { href: string; name: string } | null) => {
        if (!b) return;
        // only now the knob: `city.services` 0 = no chip (C2's city)
        void import('@/lib/feel-panel/feel').then((m) => { if (live && m.feel('city.services', CITY_SERVICES_DEF) >= 0.5) setBack(b); }).catch(() => {});
      };
      const b = serviceBackFor(pathname, window.location.search, Date.now(), store);
      if (b) { show(b); return; }
      // lane/city-finish: the arts', sports' and edges' cards (cityBackCards), loaded only where the city left a mark or `?from=city`
      let marked = false;
      try { marked = !!store?.getItem(CITY_RETURN_KEY) || new URLSearchParams(window.location.search).get('from') === 'city'; } catch { marked = false; }
      if (!marked) return;
      const search = window.location.search;
      void import('@/lib/adventure/city/cityBackCards').then(({ backCardById }) => {
        if (!live) return;
        if (leavesServicePages(pathname, store, backCardById)) spendServiceMark(store, backCardById);
        show(serviceBackFor(pathname, search, Date.now(), store, backCardById));
      }).catch(() => {});
    } catch { setBack(null); }
    return () => { live = false; };
  }, [pathname]);
  if (!back) return null;
  return (
    <Link
      href={back.href}
      data-testid="city-back-chip"
      aria-label={t('shell.cityBack.aria', { name: back.name })}
      onClick={() => { spendServiceMark(session()); void import('@/lib/adventure/city/cityBackCards').then((m) => spendServiceMark(session(), m.backCardById)).catch(() => {}); }}
      // phone: the left edge above the tab bar (the soundtrack chip sits right, the party bar one row higher); desktop: top left,
      // under the rail, where the page's centred column leaves room
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+76px)] left-3 z-40 inline-flex min-h-[44px] items-center gap-1 rounded-full border border-fel-them/60 bg-fel-backdrop-80 px-3 text-sm font-bold text-white shadow-lg backdrop-blur md:bottom-auto md:top-[76px]"
    >
      <ChevronLeft aria-hidden className="h-4 w-4 text-fel-them" /> {t('shell.cityBack.label')}
    </Link>
  );
}
