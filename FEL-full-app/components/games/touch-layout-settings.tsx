'use client';

// TouchLayoutSettings — the hoops touch deck's two player settings on the CONTROLS card (lane/touch-2k; owner card v14 #4, 2026-12-03: "A
// stick-size slider and a left-handed mirror. Both go in the controls settings and persist per device."). Shown on the READY card's CONTROLS
// panel (components/games/controls-panel.tsx) when the touch list is open on 1v1 or 3v3, and the switch `touch.layoutSettingsOn` is on.
// Kept on this device only (lib/babylon/ui/touch2k.ts, localStorage `fel.touch.layout.v1`; never sent anywhere). The deck reads it live.
// SPANS ONLY around the controls (the panel is a span; an <input> and a <button> are phrasing content, valid inside it).

import { useSyncExternalStore } from 'react';
import {
  HOOPS_DECK_MODES, TOUCH_LAYOUT_DEFAULT, TOUCH_SIZE_MAX, TOUCH_SIZE_MIN, TOUCH_SIZE_STEP, layoutSettingsOn, readTouchLayout, subscribeTouchLayout, writeTouchLayout,
} from '@/lib/babylon/ui/touch2k';

/** Whether the settings belong on this card: a hoops deck, the touch list, the switch on. */
export function showTouchLayoutSettings(modeId: string, device: string): boolean {
  return device === 'touch' && HOOPS_DECK_MODES.has(modeId) && layoutSettingsOn();
}

export function TouchLayoutSettings() {
  const layout = useSyncExternalStore(subscribeTouchLayout, readTouchLayout, () => TOUCH_LAYOUT_DEFAULT);
  return (
    <span data-touch-layout className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-fel-wire-10 pt-1.5">
      <label className="flex min-h-11 flex-1 items-center gap-2 text-[14px] font-black tracking-wider text-fel-white-80">
        <span className="whitespace-nowrap">STICK SIZE</span>
        <input type="range" aria-label="Stick size" min={TOUCH_SIZE_MIN} max={TOUCH_SIZE_MAX} step={TOUCH_SIZE_STEP} value={layout.size}
          onChange={(e) => writeTouchLayout({ size: Number(e.currentTarget.value) })} className="min-w-[96px] flex-1 accent-[#22d3ee]" />
        <span className="w-12 text-right font-mono text-[14px] text-fel-white-70">{Math.round(layout.size * 100)}%</span>
      </label>
      <button type="button" aria-pressed={layout.mirror} onClick={(e) => { e.currentTarget.blur(); writeTouchLayout({ mirror: !layout.mirror }); }}
        className={`inline-flex min-h-11 items-center rounded-full border px-3 text-[12px] font-black tracking-wider transition ${layout.mirror ? 'border-white bg-white text-black' : 'border-fel-wire-25 text-fel-white-70 hover:bg-fel-wash-10'}`}>
        LEFT-HANDED
      </button>
    </span>
  );
}
