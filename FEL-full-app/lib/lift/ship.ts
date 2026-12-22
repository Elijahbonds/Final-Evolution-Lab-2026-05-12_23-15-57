/**
 * lib/lift/ship.ts — the ship's data slot (lane/rewards-b, bundle L6; rewards plan R25; STORY-PROPOSALS §4.2/§4.4, "The Rebound",
 * after Chapter 2). DATA ONLY: no flight reads it yet (R26 builds the ship). Three parts, three tiers each, all EARNED, never sold,
 * never in competitive play:
 *   hull    from story chapters finished           (3, 5, 6)
 *   engine  from training weeks                     (4, 12, 24)
 *   wings   from people you lifted (lib/lift/lift)  (1, 5, 15)
 * The tiers are written into the story save as three flags (ship.hull, ship.engine, ship.wings): the save's flags already hold
 * numbers, so the save's contract and version do not change. Pure.
 */

export const SHIP_HULL_CHAPTERS = [3, 5, 6] as const;
export const SHIP_ENGINE_WEEKS = [4, 12, 24] as const;
export const SHIP_WINGS_LIFTS = [1, 5, 15] as const;
export const SHIP_FLAGS = { hull: 'ship.hull', engine: 'ship.engine', wings: 'ship.wings' } as const;

export interface ShipTiers { hull: number; engine: number; wings: number }

/** How many of the steps `n` has reached (0 to 3). */
export const tierOf = (n: number, steps: readonly number[]): number => (Number.isFinite(n) ? steps.filter((s) => n >= s).length : 0);

export function shipTiers(p: { chapters: number; trainingWeeks: number; lifts: number }): ShipTiers {
  return { hull: tierOf(p.chapters, SHIP_HULL_CHAPTERS), engine: tierOf(p.trainingWeeks, SHIP_ENGINE_WEEKS), wings: tierOf(p.lifts, SHIP_WINGS_LIFTS) };
}

/** The chapters a save says are finished (its `chapter.<id>.done` flags). */
export function chaptersDone(flags: Readonly<Record<string, unknown>> | null | undefined): number {
  if (!flags) return 0;
  return Object.entries(flags).filter(([k, v]) => /^chapter\.[A-Za-z0-9_-]+\.done$/.test(k) && v === true).length;
}

/** Write the tiers into the save's flags. A tier never goes down here (a lift window or a read that came back short never takes a
 *  part away). Returns whether anything changed. */
export function writeShipSlot(flags: Record<string, boolean | number | string>, t: ShipTiers): boolean {
  let changed = false;
  for (const part of ['hull', 'engine', 'wings'] as const) {
    const key = SHIP_FLAGS[part];
    const was = typeof flags[key] === 'number' ? (flags[key] as number) : 0;
    const next = Math.max(was, Math.max(0, Math.min(3, Math.floor(t[part]))));
    if (next !== flags[key]) { flags[key] = next; changed = true; }
  }
  return changed;
}
