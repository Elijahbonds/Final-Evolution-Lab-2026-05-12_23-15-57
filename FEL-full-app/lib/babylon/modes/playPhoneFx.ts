// playPhoneFx (lane/play-fixes, 2026-12-23): skateboarding, Velocity Kart and the carnival hold no live particle on a phone, as their rows say
// (0 each), a LOOK CUT the owner chooses: no grind sparks, no speed or boost streaks, no exhaust, no confetti. Measured without it over a whole
// game: up to 429, 330 and 1524 live. Kept apart from the modes so ParticleBudget can read it.
import type { Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
/** perf.playPhoneFx: 1 = these three modes draw no particle on a phone; 0 = as before (the owner chooses). */
export const PLAY_PHONE_FX = 0;
/** By the harness's modeId, each at its row's budget. */
export const PLAY_PHONE_CEILING: Readonly<Record<string, number>> = { skateboard: 0, velocitykart: 0, carnival: 0 };
/** The ceiling this mode plays under, or undefined (another mode, or the knob at 0). */
export const playPhoneCeiling = (modeId: string): number | undefined =>
  PLAY_PHONE_CEILING[modeId] !== undefined && feel('perf.playPhoneFx', PLAY_PHONE_FX) >= 0.5 ? PLAY_PHONE_CEILING[modeId] : undefined;

/** A row of 0 holds no steady stream either (the streaks, the exhaust): each one's rate is held at 0 while mounted. Null when off. */
export function mountPlayPhoneFx(scene: Scene, modeId: string): { dispose(): void } | null {
  if ((scene.metadata as { felTier?: string } | null)?.felTier !== 'mobile' || playPhoneCeiling(modeId) !== 0) return null;
  const obs = scene.onBeforeRenderObservable.add(() => { for (const ps of scene.particleSystems) if (ps.manualEmitCount < 0 && ps.emitRate > 0) ps.emitRate = 0; });
  return { dispose: () => { scene.onBeforeRenderObservable.remove(obs); } };
}
