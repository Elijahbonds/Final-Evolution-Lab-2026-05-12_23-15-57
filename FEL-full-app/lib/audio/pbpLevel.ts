// lib/audio/pbpLevel.ts — the PLAY-BY-PLAY level (lane/hoops-sound, 2026-12-08): the booth's own volume, beside the MUSIC / SFX /
// VOICE sliders (lib/audio/volumes.ts) in the hoops MIX panel.
//
// The booth plays on the voice bus like every voice, so the VOICE slider moves it too; this is its share on top (0 silent: its lines
// are then captions only, 1 its tuned level). Kept on this device like the other levels; it never leaves it. Pure, apart from a
// guarded localStorage read and write.

export const PBP_LEVEL_KEY = 'fel-pbp-level';
export const DEFAULT_PBP_LEVEL = 1;

const clamp = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : DEFAULT_PBP_LEVEL);

let cached: number | null = null;

/** The saved level (0..1), the default when there is none or it will not parse. */
export function pbpLevel(): number {
  if (cached !== null) return cached;
  try { cached = clamp(typeof localStorage === 'undefined' ? DEFAULT_PBP_LEVEL : JSON.parse(localStorage.getItem(PBP_LEVEL_KEY) ?? 'null') ?? DEFAULT_PBP_LEVEL); }
  catch { cached = DEFAULT_PBP_LEVEL; }
  return cached;
}

/** Move it (the next booth line plays at it) and keep it. Returns the clamped level. */
export function setPbpLevel(v: number): number {
  cached = clamp(v);
  try { localStorage.setItem(PBP_LEVEL_KEY, JSON.stringify(cached)); } catch { /* private window: this session only */ }
  return cached;
}

/** Tests: forget the cached read. */
export function resetPbpLevelCache(): void { cached = null; }

// ── what the hoops MIX panel offers: the MUSIC and PLAY-BY-PLAY rows show only while a court show runs (a 1v1, a 3v3, 3-Point) ──
export interface CourtShowLive { music: boolean; pbp: boolean }
let live: CourtShowLive = { music: false, pbp: false };
const liveListeners = new Set<() => void>();
/** CourtShow sets it on its way in and clears it on its way out. */
export function setCourtShowLive(next: CourtShowLive): void {
  if (next.music === live.music && next.pbp === live.pbp) return;
  live = next;
  for (const l of [...liveListeners]) { try { l(); } catch { /* one bad listener never blocks the rest */ } }
}
export function courtShowLive(): CourtShowLive { return live; }
export function subscribeCourtShowLive(l: () => void): () => void { liveListeners.add(l); return () => { liveListeners.delete(l); }; }
