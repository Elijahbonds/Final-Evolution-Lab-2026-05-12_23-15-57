'use client';

// CardSlot — the start screen's CREATOR CARD slot and the equipped card's button map (FINISH-RELEASE, 2026-09-15).
// Sits in BootSplash beside the setting and item pickers, on every mode. See lib/creator/cardSlot.ts for the decisions.
//
// The card row appears only for a signed-in player with at least one card (a slot with nothing to pick is a hollow
// picker). Equipping reloads the route, like a venue pick: the hero's look is applied when the rig spawns, and a card
// equipped under a spawned hero would change nothing you can see until the next load.
// CONTROLS SCREEN (console-view lane, 2026-10-06): the collapsed BUTTONS map that lived here is now the READY card's
// CONTROLS panel (controls-panel.tsx) — open, per device, and on the pause too — so this is the card row alone.

import { useContext, useEffect, useState } from 'react';
import { SessionContext } from 'next-auth/react';
import type { SlotCard } from '@/lib/creator/cardSlot';

export function CardSlot({ modeId }: { modeId: string }) {   // modeId: the slot is per mode (the card row is shared today)
  const [cards, setCards] = useState<SlotCard[]>([]);
  const [equipped, setEquipped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // FIRST-DUNK-BUDGET (2026-10-17): asked only for a signed-in player. A guest's read was a 401 on every /try run (the card row is
  // signed-in only anyway). The context, not useSession(), as PartyInvite reads it: a splash with no provider is a guest.
  const signedIn = useContext(SessionContext)?.status === 'authenticated';

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    fetch('/api/v1/card-slot').then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!live || !j) return;
      setCards(Array.isArray(j.cards) ? j.cards : []);
      setEquipped(typeof j.equipped === 'string' ? j.equipped : null);
    }).catch(() => {});
    return () => { live = false; };
  }, [signedIn]);

  const equip = async (id: string | null) => {
    if (busy || id === equipped) return;
    setBusy(true);
    const ok = await fetch('/api/v1/card-slot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) })
      .then((r) => r.ok).catch(() => false);
    if (!ok) { setBusy(false); return; }
    setEquipped(id);
    window.location.reload();
  };

  const on = cards.find((c) => c.id === equipped) ?? null;
  if (!cards.length) return null;

  return (
    <div className="mt-3 flex flex-col items-center gap-1.5" data-testid="card-slot" data-mode={modeId}>
      {cards.length > 0 && (
        <>
          <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">CREATOR CARD</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={() => equip(null)} aria-pressed={equipped === null} disabled={busy}
              className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${equipped === null ? 'bg-white text-black' : 'border-fel-wire-30 text-fel-white-80 hover:bg-fel-wash-10'}`}>
              BASE
            </button>
            {cards.map((c) => (
              <button key={c.id} type="button" onClick={() => equip(c.id)} aria-pressed={c.id === equipped} disabled={busy}
                title={`${c.rarity.toUpperCase()}${c.signatureMove ? ` · ${c.signatureMove}` : ''}`}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${c.id === equipped ? 'text-black' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                style={c.id === equipped ? { background: c.accent, borderColor: c.accent } : { borderColor: `${c.accent}88` }}>
                <span aria-hidden className="inline-block h-2.5 w-2 rounded-[2px]" style={{ background: c.accent, boxShadow: `0 0 6px ${c.accent}aa` }} />
                {c.name.toUpperCase()}
              </button>
            ))}
          </div>
          <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">
            {on ? `${on.rarity.toUpperCase()} · your look${on.signatureMove ? ` · signature ${on.signatureMove}` : ''}` : 'no card — the base athlete'}
          </p>
        </>
      )}

    </div>
  );
}
