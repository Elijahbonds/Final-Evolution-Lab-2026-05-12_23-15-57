'use client';

// MenuBackdrop — the tab's hero picture carried on behind the list (depth-screens phase 9, ui.menuDepthV1 = 2; lib/ui/depthScreens.ts).
//
// The same file the hero already loaded (no new request), dimmed and blurred, from the hero's foot down about a screen and a half,
// fading back to the ink at both ends. It drifts down at a fraction of the scroll (a CSS scroll timeline: no script per frame; a
// browser without scroll timelines draws it still), so the list reads as a layer above a far-off place.
// Never drawn: before the page has mounted (so the first paint and the layout are the page's own: the layer is absolute, it takes
// no room), on the Performance graphics choice, or under reduced transparency (app/theme.css). Still under reduced motion.
import { useEffect, useState } from 'react';
import { readGraphicsChoice } from '@/lib/babylon/scene/graphicsSetting';

/** The layer's own look (the numbers in one place, for the test and the owner): how dark, how soft, which band of the picture. */
export const MENU_BACKDROP = {
  /** CSS filter on the picture: blurred far past recognition of any edge, then dimmed so every text step keeps its contrast */
  filter: 'blur(28px) brightness(0.42) saturate(1.15)',
  /** the band of the hero picture behind the list: its foot (the court, on /play), which is where the hero leaves off */
  position: '50% 88%',
  /** the ink over it: solid at the hero's foot (the hero's own scrim ends there), lightest a little way down, solid again below */
  veil: 'linear-gradient(180deg, #050505 0%, rgba(5,5,5,0.3) 16%, rgba(5,5,5,0.5) 55%, #050505 100%)',
  /** how far down the page it reaches */
  height: 'min(160svh, 1500px)',
} as const;

export function MenuBackdrop({ image }: { image: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(readGraphicsChoice() !== 'performance'); }, []);
  if (!on) return null;
  return (
    <div aria-hidden data-menu-backdrop className="fel-menu-backdrop pointer-events-none absolute inset-x-0 top-0 overflow-hidden" style={{ height: MENU_BACKDROP.height }}>
      <div className="fel-menu-drift absolute -inset-x-[8%] -top-[6%] h-[112%]">
        <div className="absolute inset-0" style={{ backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: MENU_BACKDROP.position, filter: MENU_BACKDROP.filter }} />
      </div>
      <div className="absolute inset-0" style={{ background: MENU_BACKDROP.veil }} />
    </div>
  );
}
