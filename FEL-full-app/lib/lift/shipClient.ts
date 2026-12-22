/**
 * lib/lift/shipClient.ts — the story's one call for the ship's data slot (lane/rewards-b, R25). Fire and forget: reads the player's
 * own training weeks and lifts (GET /api/lift) and writes the tiers into the save's flags, which the story saves with its next
 * checkpoint. Nothing is sent while rewards.shipSlot is 0 (it ships 0: nothing reads the slot until the ship is built).
 */
import { shipSlotOn } from '@/lib/rewards/switches';
import { chaptersDone, shipTiers, writeShipSlot } from './ship';

export function syncShipSlot(flags: Record<string, boolean | number | string> | null | undefined, on: () => boolean = shipSlotOn): void {
  if (!flags || !on() || typeof fetch !== 'function') return;
  fetch('/api/lift', { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { lifts?: { total?: unknown }; trainingWeeks?: unknown } | null) => {
      if (!j) return;
      const lifts = Number(j.lifts?.total ?? 0), weeks = Number(j.trainingWeeks ?? 0);
      writeShipSlot(flags, shipTiers({ chapters: chaptersDone(flags), trainingWeeks: Number.isFinite(weeks) ? weeks : 0, lifts: Number.isFinite(lifts) ? lifts : 0 }));
    })
    .catch(() => {});
}
