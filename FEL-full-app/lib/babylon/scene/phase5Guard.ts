/**
 * Shared guard for FEL Quality Phase 5 (#25–#30, #68).
 * Blocks Venice dunk, dunkduel, Karate Endless, frozen physics arenas,
 * unknown/preview scenes (null/empty mode id), ?look=legacy, and blocked /play/* routes.
 * Case-insensitive and fail-closed on route check errors (N-1).
 */
import { sceneModeId } from './lookPolicy';
import { isLegacyLook } from './graphicsSetting';

export const PHASE5_BLOCKED_MODES: ReadonlySet<string> = new Set([
  'dunk',
  'dunkduel',
  'karate',
  'karate_endless',
  'karate-endless',
  'karateendless',
  'karateendlessmode',
]);

const BLOCKED_ROUTE_RE = /^\/play\/(dunk|dunkduel|karate)(\/|$)/i;

export function phase5RouteBlocked(): boolean {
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

export function phase5Allowed(modeId: string | null | undefined): boolean {
  if (typeof modeId !== 'string') return false;
  const norm = modeId.trim().toLowerCase();
  if (!norm || isLegacyLook() || phase5RouteBlocked()) return false;
  if (PHASE5_BLOCKED_MODES.has(norm) || norm.startsWith('physics_arena')) return false;
  return true;
}

export const scenePhase5Allowed = (scene: { metadata?: unknown } | null | undefined): boolean =>
  !!scene && phase5Allowed(sceneModeId(scene as Parameters<typeof sceneModeId>[0]));
