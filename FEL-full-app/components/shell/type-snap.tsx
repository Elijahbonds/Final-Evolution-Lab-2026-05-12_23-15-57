'use client';
// TypeSnap — quality plan Q16 (ui.typeSnap, ships 0). Renders nothing. While the switch is on and the page is not a game, a
// 3D place or a tool (lib/ui/pageFrame.ts typeSnapPath), <html> carries data-fel-type-snap and app/theme.css draws the ten
// off-scale text sizes at the nearest size of the type scale. With the switch at 0 the attribute is never set, so no rule applies.
import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { subscribeFeel } from '@/lib/feel-panel/feel';
import { typeSnapOn, typeSnapPath } from '@/lib/ui/pageFrame';

export function TypeSnap() {
  const pathname = usePathname();
  const on = useSyncExternalStore(subscribeFeel, typeSnapOn, () => false);
  useEffect(() => {
    const root = document.documentElement;
    if (on && typeSnapPath(pathname)) root.dataset.felTypeSnap = '1'; else delete root.dataset.felTypeSnap;
    return () => { delete root.dataset.felTypeSnap; };
  }, [on, pathname]);
  return null;
}
