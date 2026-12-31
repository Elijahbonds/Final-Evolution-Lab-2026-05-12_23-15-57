'use client';
// ui.oneFace, read without putting the feel panel (its knob list is ~350 KB of source) into every page: the shipped value is the
// first answer, and the panel is asked only after the page is up (as components/shell/city-back-chip.tsx does).
import { useEffect, useState } from 'react';
import { UI_ONE_FACE } from './face';

export function useOneFace(): boolean {
  const [on, setOn] = useState(UI_ONE_FACE >= 0.5);
  useEffect(() => { let live = true; void import('@/lib/feel-panel/feel').then((m) => { if (live) setOn(m.feel('ui.oneFace', UI_ONE_FACE) >= 0.5); }).catch(() => {}); return () => { live = false; }; }, []);
  return on;
}
