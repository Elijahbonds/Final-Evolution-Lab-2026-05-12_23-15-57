/**
 * Shared guard for FEL Quality Phase 6 Audio (#31–#36).
 * Strictly blocks Venice dunk, dunkduel, Karate Endless, frozen physics arenas,
 * unknown/empty mode ids, and blocked /play/* routes. Fail-closed on errors.
 */
export const PHASE6_BLOCKED_MODES: ReadonlySet<string> = new Set([
  'dunk',
  'dunkduel',
  'karate',
  'karate_endless',
  'karate-endless',
  'karateendless',
  'karateendlessmode',
]);

const BLOCKED_ROUTE_RE = /^\/play\/(dunk|dunkduel|karate)(\/|$)/i;

export function isBlockedAudioRoute(): boolean {
  try {
    const loc =
      typeof window !== 'undefined' && window?.location
        ? window.location
        : typeof location !== 'undefined'
          ? location
          : null;
    if (!loc || typeof loc.pathname !== 'string') return false;
    return BLOCKED_ROUTE_RE.test(loc.pathname.trim());
  } catch {
    return true; // fail closed
  }
}

/** True only for non-dunk, non-Karate-Endless modes (and never on blocked routes). */
export function phase6AudioAllowed(modeId: string | null | undefined): boolean {
  if (isBlockedAudioRoute()) return false;
  if (typeof modeId !== 'string') return false;
  const norm = modeId.trim().toLowerCase();
  if (!norm) return false;
  if (PHASE6_BLOCKED_MODES.has(norm) || norm.startsWith('physics_arena')) return false;
  return true;
}
