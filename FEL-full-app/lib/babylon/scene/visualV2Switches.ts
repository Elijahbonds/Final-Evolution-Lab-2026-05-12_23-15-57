/**
 * Visual Upgrade V2 P1 — switches, exclusion guard, and automatic phone quality tier.
 *
 * Every switch defaults to 0 (off). With switches off, behaviour and visuals are
 * identical to main.
 *
 * Excluded modes & routes (never touched, even when switches are on):
 * - Venice dunk (/play/dunk, DunkMode, DunkContact, dunk contest)
 * - Dunk Duel (/play/dunkduel, DunkDuelMode)
 * - Karate Endless (/play/karate, KarateEndlessMode)
 * - Frozen physics arenas (physics_arena*)
 */
import { feel } from '@/lib/feel-panel/feel';
import { sceneModeId } from './lookPolicy';
import { isLegacyLook } from './graphicsSetting';

export const LOOK_V2_LIGHT_RIG = 0;
export const LOOK_V2_SKY_HAZE = 0;
export const LOOK_V2_PHONE_AUTO_TIER = 0;
export const COAST_V2_BOARDWALK_LOOK = 0;
export const COMBAT_V2_ARENA_LOOK = 0;
export const UI_V2_MENU_GLASS = 0;
export const UI_V2_ARENA_HUB_GLASS = 0;
export const HUD_V2_UNIFIED_TYPE = 0;

export const VISUAL_V2_P1_SWITCH_IDS = [
  'look.v2LightRig',
  'look.v2SkyHaze',
  'look.v2PhoneAutoTier',
  'coast.v2BoardwalkLook',
  'combat.v2ArenaLook',
  'ui.v2MenuGlass',
  'ui.v2ArenaHubGlass',
  'hud.v2UnifiedType',
] as const;

export type VisualV2P1SwitchId = (typeof VISUAL_V2_P1_SWITCH_IDS)[number];

export const VISUAL_V2_BLOCKED_MODES: ReadonlySet<string> = new Set([
  'dunk',
  'dunkmode',
  'dunk_mode',
  'dunk-mode',
  'dunkduel',
  'dunk_duel',
  'dunk-duel',
  'dunkcontest',
  'dunk_contest',
  'dunk-contest',
  'karate',
  'karate_endless',
  'karate-endless',
  'karateendless',
  'karateendlessmode',
]);

const BLOCKED_ROUTE_RE = /^\/play\/(dunk|dunkduel|dunkcontest|dunk-contest|karate)(\/|$)/i;

export function visualV2RouteBlocked(pathname?: string | null): boolean {
  try {
    const raw =
      typeof pathname === 'string'
        ? pathname
        : typeof window !== 'undefined' && window?.location?.pathname
          ? window.location.pathname
          : typeof location !== 'undefined' && typeof location?.pathname === 'string'
            ? location.pathname
            : '';
    if (!raw) return false;
    return BLOCKED_ROUTE_RE.test(raw.trim());
  } catch {
    return true; // fail closed
  }
}

export function visualV2Allowed(modeId: string | null | undefined, pathname?: string | null): boolean {
  if (typeof modeId !== 'string') return false;
  const norm = modeId.trim().toLowerCase();
  if (!norm || isLegacyLook() || visualV2RouteBlocked(pathname)) return false;
  if (VISUAL_V2_BLOCKED_MODES.has(norm) || norm.startsWith('physics_arena')) return false;
  return true;
}

export const sceneVisualV2Allowed = (scene: { metadata?: unknown } | null | undefined): boolean =>
  !!scene && visualV2Allowed(sceneModeId(scene as Parameters<typeof sceneModeId>[0]));

/**
 * Local-development only: a one-load URL value for a Visual V2 switch, `?<id>=1` or `?<id>=0`.
 * Ignored in production builds (NODE_ENV === 'production', which covers `next build` / `next start`), where only the
 * Feel panel override or the default (0) decides. Only the exact strings '1' and '0' count.
 */
export function v2UrlOverrideAllowed(): boolean {
  return typeof process !== 'undefined' && !!process.env && process.env.NODE_ENV !== 'production';
}

function urlSwitch(id: VisualV2P1SwitchId): boolean | null {
  if (!v2UrlOverrideAllowed()) return null;
  try {
    if (typeof window === 'undefined') return null;
    const q = new URLSearchParams(window.location.search).get(id);
    if (q === '1') return true;
    if (q === '0') return false;
    return null;
  } catch {
    return null;
  }
}

/** A switch is on only when its value is exactly 1. */
function safeFeel(read: () => number, def: number): boolean {
  try {
    return read() === 1;
  } catch {
    return def === 1;
  }
}

/** Scene-level check for the render helpers: the scene's own mode id must pass visualV2Allowed (fail closed without one). */
export function v2SceneAllowed(scene: { metadata?: unknown } | null | undefined): boolean {
  return sceneVisualV2Allowed(scene);
}

export function v2LightRigOn(modeId: string | null | undefined, pathname?: string | null): boolean {
  return visualV2Allowed(modeId, pathname) && (urlSwitch('look.v2LightRig') ?? safeFeel(() => feel('look.v2LightRig', LOOK_V2_LIGHT_RIG), LOOK_V2_LIGHT_RIG));
}

export function v2SkyHazeOn(modeId: string | null | undefined, pathname?: string | null): boolean {
  return visualV2Allowed(modeId, pathname) && (urlSwitch('look.v2SkyHaze') ?? safeFeel(() => feel('look.v2SkyHaze', LOOK_V2_SKY_HAZE), LOOK_V2_SKY_HAZE));
}

export function v2PhoneAutoTierOn(modeId: string | null | undefined, pathname?: string | null): boolean {
  return visualV2Allowed(modeId, pathname) && (urlSwitch('look.v2PhoneAutoTier') ?? safeFeel(() => feel('look.v2PhoneAutoTier', LOOK_V2_PHONE_AUTO_TIER), LOOK_V2_PHONE_AUTO_TIER));
}

export function v2BoardwalkLookOn(modeId: string | null | undefined, pathname?: string | null): boolean {
  return visualV2Allowed(modeId, pathname) && (urlSwitch('coast.v2BoardwalkLook') ?? safeFeel(() => feel('coast.v2BoardwalkLook', COAST_V2_BOARDWALK_LOOK), COAST_V2_BOARDWALK_LOOK));
}

export function v2ArenaLookOn(modeId: string | null | undefined, pathname?: string | null): boolean {
  return visualV2Allowed(modeId, pathname) && (urlSwitch('combat.v2ArenaLook') ?? safeFeel(() => feel('combat.v2ArenaLook', COMBAT_V2_ARENA_LOOK), COMBAT_V2_ARENA_LOOK));
}

export function v2MenuGlassOn(modeId: string | null | undefined, pathname?: string | null): boolean {
  if (!visualV2Allowed(modeId, pathname)) return false;
  return (urlSwitch('ui.v2MenuGlass') ?? safeFeel(() => feel('ui.v2MenuGlass', UI_V2_MENU_GLASS), UI_V2_MENU_GLASS));
}

export function v2ArenaHubGlassOn(modeId: string | null | undefined, pathname?: string | null): boolean {
  if (!visualV2Allowed(modeId, pathname)) return false;
  return (urlSwitch('ui.v2ArenaHubGlass') ?? safeFeel(() => feel('ui.v2ArenaHubGlass', UI_V2_ARENA_HUB_GLASS), UI_V2_ARENA_HUB_GLASS));
}

export function v2UnifiedHudOn(modeId: string | null | undefined, pathname?: string | null): boolean {
  if (!visualV2Allowed(modeId, pathname)) return false;
  return (urlSwitch('hud.v2UnifiedType') ?? safeFeel(() => feel('hud.v2UnifiedType', HUD_V2_UNIFIED_TYPE), HUD_V2_UNIFIED_TYPE));
}

// ── Automatic Phone Quality Tier (look.v2PhoneAutoTier) ──

export type V2QualityTier = 'low' | 'mid' | 'high' | 'desktop';

export interface V2TierProfile {
  tier: V2QualityTier;
  isPhone: boolean;
  envSize: 64 | 128;
  skyVariant: '512x256_phone' | '1024x512';
  contactShadowSize: 128 | 256;
  asphaltVariant: '256_phone' | '512' | '1024';
  dojoVariant: '512' | '1024';
  detailNormalPx: 256 | 512 | 1024;
  shadowMode: 'contact' | 'pcf' | 'pcss';
  bloomMode: 'glow-cards' | 'emissive-only';
  planarReflections: boolean;
  targetFps: 30 | 60;
}

export const V2_TIER_PROFILES: Record<V2QualityTier, V2TierProfile> = {
  low: {
    tier: 'low',
    isPhone: true,
    envSize: 64,
    skyVariant: '512x256_phone',
    contactShadowSize: 128,
    asphaltVariant: '256_phone',
    dojoVariant: '512',
    detailNormalPx: 256,
    shadowMode: 'contact',
    bloomMode: 'glow-cards',
    planarReflections: false,
    targetFps: 30,
  },
  mid: {
    tier: 'mid',
    isPhone: true,
    envSize: 64,
    skyVariant: '512x256_phone',
    contactShadowSize: 128,
    asphaltVariant: '256_phone',
    dojoVariant: '512',
    detailNormalPx: 256,
    shadowMode: 'pcf',
    bloomMode: 'emissive-only',
    planarReflections: false,
    targetFps: 60,
  },
  high: {
    tier: 'high',
    isPhone: true,
    envSize: 64,
    skyVariant: '512x256_phone',
    contactShadowSize: 128,
    asphaltVariant: '256_phone',
    dojoVariant: '512',
    detailNormalPx: 512,
    shadowMode: 'pcf',
    bloomMode: 'emissive-only',
    planarReflections: false,
    targetFps: 60,
  },
  desktop: {
    tier: 'desktop',
    isPhone: false,
    envSize: 128,
    skyVariant: '1024x512',
    contactShadowSize: 256,
    asphaltVariant: '1024',
    dojoVariant: '1024',
    detailNormalPx: 1024,
    shadowMode: 'pcss',
    bloomMode: 'emissive-only',
    planarReflections: true,
    targetFps: 60,
  },
};

export interface V2AutoTierInput {
  isMobile: boolean;
  gpuRenderer?: string | null;
  deviceMemoryGb?: number | null;
  hardwareConcurrency?: number | null;
  avgFrameMs?: number | null;
}

const LOW_GPU_RE = /(mali-g5|mali-t|adreno\s*[345]\d\d|powervr|swiftshader|llvmpipe|apple\s*a1[012]\b)/i;
const HIGH_PHONE_GPU_RE = /(apple\s*(gpu|a1[6-9]|m[1-9])|adreno\s*[78]\d\d|mali-g7[12]5|immortalis)/i;

/**
 * Selects Low / Mid / High on phones (or Desktop on desktop) from GPU tier and
 * rolling frame-time telemetry.
 */
export function resolveV2QualityTier(input: V2AutoTierInput): V2TierProfile {
  if (!input.isMobile) return V2_TIER_PROFILES.desktop;

  const gpu = (input.gpuRenderer ?? '').trim();
  const mem = input.deviceMemoryGb ?? null;
  const cores = input.hardwareConcurrency ?? null;
  const frameMs = input.avgFrameMs ?? null;

  let tier: 'low' | 'mid' | 'high' = 'mid';
  if (LOW_GPU_RE.test(gpu) || (mem !== null && mem <= 3) || (cores !== null && cores <= 4)) {
    tier = 'low';
  } else if (HIGH_PHONE_GPU_RE.test(gpu) && (mem === null || mem >= 6)) {
    tier = 'high';
  }

  // Telemetry step-down: keep phones at >=30 FPS floor (<=33.3 ms) / 60 FPS mid-high (<=22 ms)
  if (typeof frameMs === 'number' && Number.isFinite(frameMs)) {
    if (frameMs > 30) tier = 'low';
    else if (frameMs > 22 && tier === 'high') tier = 'mid';
  }

  return V2_TIER_PROFILES[tier];
}

export function v2TierProfileForScene(
  scene: { metadata?: unknown } | null | undefined,
  avgFrameMs?: number | null,
): V2TierProfile {
  const meta = (scene?.metadata ?? null) as { felTier?: string; felGpuRenderer?: string } | null;
  const isMobile = meta?.felTier === 'mobile';
  if (!isMobile) return V2_TIER_PROFILES.desktop;
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null;
  return resolveV2QualityTier({
    isMobile: true,
    gpuRenderer: meta?.felGpuRenderer ?? null,
    deviceMemoryGb: typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : null,
    hardwareConcurrency: typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    avgFrameMs: avgFrameMs ?? null,
  });
}
