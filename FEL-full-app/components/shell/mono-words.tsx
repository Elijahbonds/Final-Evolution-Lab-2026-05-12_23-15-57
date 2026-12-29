'use client';
// MonoWords — quality plan Q16 (ui.monoWords, ships 0). Renders nothing. While the switch is on and the page is not a game, a
// 3D place or a tool (lib/ui/pageFrame.ts typeSnapPath), <html> carries data-fel-mono-words and app/theme.css draws every
// text marked `fel-face-app` (label words set in the typewriter face) in the app's text face. With the switch at 0 the
// attribute is never set, so the marker means nothing.
import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { subscribeFeel } from '@/lib/feel-panel/feel';
import { monoWordsOn, typeSnapPath } from '@/lib/ui/pageFrame';

export function MonoWords() {
  const pathname = usePathname();
  const on = useSyncExternalStore(subscribeFeel, monoWordsOn, () => false);
  useEffect(() => {
    const root = document.documentElement;
    if (on && typeSnapPath(pathname)) root.dataset.felMonoWords = '1'; else delete root.dataset.felMonoWords;
    return () => { delete root.dataset.felMonoWords; };
  }, [on, pathname]);
  return null;
}
