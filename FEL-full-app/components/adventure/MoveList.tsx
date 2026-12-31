'use client';

// The Adventure's move list (lane/open-fire): one device at a time, in plain words, on the controls and the pause screens. The rows are
// adventure/host/moveSheet, which a headless player proves on every device; nothing is typed here.

import { useEffect, useState } from 'react';
import { SHEET_DEVICES, sheetFor, type SheetDevice, type SheetGroup } from '@/lib/babylon/adventure/host/moveSheet';

/** The device in the player's hands now: a touch screen, else a connected pad, else the keyboard. */
function deviceNow(): SheetDevice {
  try {
    if (Array.from(navigator.getGamepads?.() ?? []).some((p) => p?.connected)) return 'pad';
    if (window.matchMedia('(pointer: coarse)').matches) return 'touch';
  } catch { /* the keyboard */ }
  return 'keys';
}

export function MoveList({ drive = false, first }: { drive?: boolean; first?: React.ReactNode | ((device: SheetDevice) => React.ReactNode) }) {
  const [device, setDevice] = useState<SheetDevice>('keys');
  useEffect(() => { setDevice(deviceNow()); }, []);
  const rows = sheetFor(device, drive);
  const groups = [...new Set(rows.map((r) => r.group))] as SheetGroup[];
  return (
    <div className="max-h-[60vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-fel-wire-10 bg-fel-backdrop-60 p-3 text-[12px]" data-testid="adventure-moves">
      <div className="mb-3 flex gap-2" role="group" aria-label="Your controls">
        {SHEET_DEVICES.map((d) => (
          <button key={d.id} type="button" aria-pressed={device === d.id} onClick={(e) => { e.currentTarget.blur(); setDevice(d.id); }}
            className={`min-h-[44px] min-w-[72px] rounded px-3 font-bold tracking-wide ${device === d.id ? 'bg-fel-cyan text-black' : 'bg-fel-wash-10 text-fel-white-80'}`}>{d.label}</button>
        ))}
      </div>
      {typeof first === 'function' ? first(device) : first}
      <div className="grid gap-x-6 sm:grid-cols-2">
        {groups.map((g) => (
          <section key={g} className="mb-3">
            <p className="mb-1 font-black tracking-[0.2em] text-fel-white-50">{g}</p>
            {rows.filter((r) => r.group === g).map((r) => (
              <p key={r.name} className="flex justify-between gap-3 border-t border-fel-wire-5 py-0.5">
                <span>{r.name}{r.opens ? <span className="block text-fel-white-50">{r.opens}</span> : null}</span>
                <span className="shrink-0 text-right font-bold">{r[device]}</span>
              </p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
