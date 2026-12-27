'use client';
// Quality pass 18 (2026-12-23, advRoam.encounters and advRoam.challenges, both ship 0): the one line roaming and the
// challenges show. It reads lib/babylon/adventure/roam/uiBridge.ts, which holds nothing until a switch is on, so with the
// switches off this draws nothing and the page is the page it was. Words: noticed, restore, calm, clear. Not seen on a
// screen: where it sits and whether it reads at 390 px are unchecked.

import { useSyncExternalStore } from 'react';
import { roamUi, type RoamHud as RoamHudValue } from '@/lib/babylon/adventure/roam/uiBridge';

const TONE: Readonly<Record<RoamHudValue['tone'], string>> = { info: '#e6fbff', good: '#86efac', warn: '#fde68a' };

/** The line itself (a pure render of a value, for the tests). */
export function RoamLine({ hud }: { hud: RoamHudValue }) {
  if (!hud.line) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-24 z-10 w-[min(92vw,30rem)] -translate-x-1/2 rounded border border-white/20 bg-black/55 px-3 py-1.5 text-center"
      data-testid="roam-line" role="status" aria-live="polite">
      <p className="text-[13px] font-bold" style={{ color: TONE[hud.tone] }}>{hud.line}</p>
      {hud.bar01 !== null && (
        <div className="relative mt-1 h-1.5 overflow-hidden rounded bg-white/10">
          <div className="absolute inset-y-0 left-0" data-testid="roam-bar" style={{ width: `${Math.round(Math.max(0, Math.min(1, hud.bar01)) * 100)}%`, background: TONE[hud.tone] }} />
        </div>
      )}
      {hud.sub && <p className="mt-0.5 text-[12px] text-white/70">{hud.sub}</p>}
    </div>
  );
}

export function RoamHud() {
  const hud = useSyncExternalStore(roamUi.subscribe, roamUi.get, roamUi.get);
  return <RoamLine hud={hud} />;
}
