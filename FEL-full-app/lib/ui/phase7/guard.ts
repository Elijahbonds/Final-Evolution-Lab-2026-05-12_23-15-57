export const PHASE7_BLOCKED_MODES: ReadonlySet<string> = new Set([
  'dunk',
  'dunkcontest',
  'dunkduel',
  'karate',
  'karateendless',
  'karate_endless',
  'karate-endless',
]);

const BLOCKED_ROUTE_RE = /^\/play\/(dunk|dunkduel|karate|arena)(\/|$)/i;

export function phase7ModeAllowed(mode?: string | null, pathname?: string | null): boolean {
  const normMode = typeof mode === 'string' ? mode.trim().toLowerCase() : '';
  const normPath = typeof pathname === 'string' ? pathname.trim() : '';
  if (!normMode && !normPath) return false;
  // lane/switch-on-2 (2026-12-30): Physics Arena is locked too (one id per arena: physics_arena, physics_arena_…)
  if (normMode && (PHASE7_BLOCKED_MODES.has(normMode) || /^physics[_-]?arena/.test(normMode))) return false;
  if (normPath && BLOCKED_ROUTE_RE.test(normPath)) return false;
  return true;
}
