/**
 * Visual Upgrade V2 P1 — Smoked-Glass UI Tokens & Switch-Gated Attribute Helpers.
 *
 * Switches (all default 0):
 * - `ui.v2MenuGlass`      — Home & Menus smoked-glass surface
 * - `ui.v2ArenaHubGlass`  — Arena Hub smoked-glass surface
 * - `hud.v2UnifiedType`   — Unified HUD typography & <=14.3% top-HUD safe zone
 *
 * With switches off, returns empty objects so DOM and CSS remain identical to main.
 */
import {
  v2ArenaHubGlassOn,
  v2MenuGlassOn,
  v2UnifiedHudOn,
} from '@/lib/babylon/scene/visualV2Switches';

export const V2_GLASS_TOKENS = {
  surfaceDark: '#070A10',
  surfaceElevated: '#0D1320',
  surfaceBorder: 'rgba(0, 229, 255, 0.22)',
  accentCyan: '#00E5FF',
  accentGold: '#FFD700',
  textPrimary: '#F1F5F9',
  textMuted: '#CBD5E1',
  minBodyPx: 15,
  minTapPx: 44,
  maxTransitionMs: 250,
  maxTopHudVh: 14.3,
} as const;

/** Needs the page's mode id (for example 'play'); without one, or in a blocked mode or route, nothing is added. */
export function v2MenuGlassProps(modeId: string | null | undefined, pathname?: string | null): Record<string, string> {
  if (!v2MenuGlassOn(modeId, pathname)) return {};
  return { 'data-fel-v2-menu-glass': '1' };
}

/** Needs the page's mode id (for example 'arena'); without one, or in a blocked mode or route, nothing is added. */
export function v2ArenaHubGlassProps(modeId: string | null | undefined, pathname?: string | null): Record<string, string> {
  if (!v2ArenaHubGlassOn(modeId, pathname)) return {};
  return { 'data-fel-v2-arena-glass': '1' };
}

/**
 * lane/switch-on-2 (2026-12-30, the owner: "Smoked glass, cyan and gold"): the attribute for a whole page's frame. The two above sit on one list;
 * a page with this one has every card on it in the same smoked glass (app/styles/visual-v2-glass.css). The switch off: nothing is added.
 */
export function v2GlassPageProps(page: 'menu' | 'arena', pathname?: string | null): Record<string, string> {
  if (!(page === 'arena' ? v2ArenaHubGlassOn('arena', pathname) : v2MenuGlassOn('menu', pathname))) return {};
  return { 'data-fel-v2-glass-page': page };
}

/**
 * lane/pause-glass (2026-12-30, the same pick): the paused game's card (the kit's sheet in PauseSheet, the controls card in PausedLayer).
 * Follows `ui.v2MenuGlass`. The locked modes (the dunk contest, the dunk duel, the endless karate run, the physics arenas) get nothing: their
 * pause is as it was. A frame around the card's look only: no size, place, word or button changes.
 */
export function v2PauseGlassProps(modeId: string | null | undefined, pathname?: string | null): Record<string, string> {
  if (!modeId || !v2MenuGlassOn(modeId, pathname)) return {};
  return { 'data-fel-v2-pause-glass': '1' };
}

/** Needs the running mode id; without one, or in a blocked mode or route, nothing is added. */
export function v2HudTypeProps(modeId: string | null | undefined, pathname?: string | null): Record<string, string> {
  if (!v2UnifiedHudOn(modeId, pathname)) return {};
  return { 'data-fel-v2-hud': '1' };
}
