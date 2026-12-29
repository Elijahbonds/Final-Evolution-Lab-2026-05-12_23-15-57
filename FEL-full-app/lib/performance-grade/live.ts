/**
 * lib/performance-grade/live.ts — THE LIVE TALLY (lane/perf-grade): what a mode is doing right now, for the HUD's grade chip and for
 * the few parts its end stats never carried.
 *
 * A mode registers ONE getter at load (`perfLiveSource('hoops1v1', () => ({ ...box, perfTimed, … }))`) and drops it on dispose. Nothing
 * is pushed per frame: the chip reads the getter about once a second while it is on screen, and GameShell reads it once when the run
 * ends (perfLiveSnapshot), before the mode is disposed. The tallies stay on this page: they are never put in the stats the server
 * receives.
 *
 * Keys a mode adds for the grade only start with `perf` (perfTimed, perfGreens, perfPasses, perfMateFga, perfLanded, perfTaken, …).
 */
import type { StatBag } from './types';

type Getter = () => StatBag;

let current: { mode: string; get: Getter } | null = null;
const listeners = new Set<() => void>();
let version = 0;

function changed(): void { version++; for (const l of listeners) l(); }

/** A mode's tally for the grade. Returns the function that drops it (call it in dispose). The last registration wins. */
export function perfLiveSource(mode: string, get: Getter): () => void {
  const mine = { mode, get };
  current = mine;
  changed();
  return () => { if (current === mine) { current = null; changed(); } };
}

/** What the live tally says now for `mode` (a copy), or null when no mode of that key is registered or its getter throws. */
export function perfLiveSnapshot(mode: string): StatBag | null {
  if (!current || current.mode !== mode) return null;
  try { return { ...current.get() }; } catch { return null; }
}

/** For the chip (useSyncExternalStore): a number that changes when a source comes or goes. */
export function perfLiveVersion(): number { return version; }
export function subscribePerfLive(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** The end stats with the live tally's `perf…` keys added (the mode's own stats win on any shared key). */
export function withLiveTally(stats: StatBag | undefined, live: StatBag | null): StatBag {
  const out: StatBag = { ...(stats ?? {}) };
  if (live) for (const [k, v] of Object.entries(live)) if (k.startsWith('perf') && out[k] === undefined) out[k] = v;
  return out;
}

/** Tests only. */
export function resetPerfLiveForTests(): void { current = null; version = 0; listeners.clear(); }
