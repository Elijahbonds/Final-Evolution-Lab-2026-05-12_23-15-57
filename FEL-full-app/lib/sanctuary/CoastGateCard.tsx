'use client';

// lane/sanctuary-finish (docs/SANCTUARY-PLAN.md §3.7, sanctuary.coastDoorOn): the Sanctuary's gate on the Coast. Two parts, both over the
// page (the Coast's canvas draws nothing for it; coastGate.ts says why): the sign, a label pinned to the gate's spot by the Landing that
// coastGateView moves each frame (no React render; it lets touches through), and the card, which shows while you stand at the sign and
// opens the Sanctuary, whose corner link comes back to the Coast. The Coast's page draws both with one line, where its spot cards go.

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Sprout } from 'lucide-react';
import { coastGateUi, COAST_GATE_LABEL } from './coastGate';
import { SANCTUARY_DOOR_WORDS, sanctuaryHrefFrom } from './door';
import { sailTo } from '@/lib/adventure/world/sail';   // lane/travel (world.seams): there without a page, when the world can

function GateSign() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => coastGateUi.onPlace((p) => {
    const el = ref.current;
    if (!el) return;
    el.style.display = p.show ? 'flex' : 'none';
    if (p.show) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
  }), []);
  return (
    <div ref={ref} data-testid="coast-sanctuary-sign" aria-hidden style={{ display: 'none' }}
      className="pointer-events-none absolute left-0 top-0 flex-col items-center">
      <span className="flex items-center gap-1.5 rounded-lg border border-[#a3e635]/60 bg-black/75 px-2.5 py-1 text-sm font-bold text-[#d9f99d]">
        <Sprout aria-hidden className="h-4 w-4" /> {COAST_GATE_LABEL}
      </span>
      <span className="h-5 w-0.5 bg-[#a3e635]/80" />
    </div>
  );
}

export function CoastGateCard({ show }: { show: boolean }) {
  const near = useSyncExternalStore(coastGateUi.subscribe, coastGateUi.getSnapshot, coastGateUi.getSnapshot);
  if (!show) return null;
  return (
    <>
      <GateSign />
      {near && (
        <div data-testid="coast-sanctuary-gate" className="absolute inset-x-4 top-[7.25rem] mx-auto max-w-sm rounded-2xl border border-white/15 bg-black/75 p-3 backdrop-blur">
          <p className="text-base font-bold">{COAST_GATE_LABEL}</p>
          <p className="mt-1 text-base text-white/85">Your partner&apos;s home garden.</p>
          <a href={sanctuaryHrefFrom('coast')} data-testid="coast-to-sanctuary" onClick={(e) => { if (sailTo('sanctuary')) e.preventDefault(); }}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#a3e635] px-4 text-base font-bold text-black">
            <Sprout aria-hidden className="h-4 w-4" /> {SANCTUARY_DOOR_WORDS}
          </a>
        </div>
      )}
    </>
  );
}
