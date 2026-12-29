// field-perf (lane/field-perf, 2026-12-23): the live particles of golf, the tiebreak and Aero Aces held to their phone rows, a LOOK CUT the
// owner chooses. Golf's and Aero Aces' rows are 0: no ball trail (golf's drawn line stays), no hit sparks, no dust, no speed or boost streaks.
// The tiebreak's was 12 (it is tennis's 36 since play-fixes-b, 2026-12-24, and its 29 live fit): a shorter ball trail and about a third of the sparks off a strike. Kept apart from the modes so ParticleBudget can read it.
import type { Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
/** perf.golfPhoneFx: 1 = golf on a phone draws no particle (about 8 faint dots round the ball, and the sparks through a ring); 0 = as before. */
export const GOLF_PHONE_FX = 0;
/** perf.fieldPhoneFx: 1 = the tiebreak and Aero Aces on a phone hold their particles to their rows; 0 = as before. */
export const FIELD_PHONE_FX = 0;
export const fieldPhoneFxOn = (modeId: string): boolean => (modeId === 'golf' ? feel('perf.golfPhoneFx', GOLF_PHONE_FX) : feel('perf.fieldPhoneFx', FIELD_PHONE_FX)) >= 0.5;
/** Ceilings by the harness's modeId, each at its row's budget or under it (the tiebreak's 10 was cut for its old row of 12: two strikes at once keep a floor of 2 each). */
export const FIELD_PHONE_CEILING: Readonly<Record<string, number>> = { golf: 0, aeroaces: 0, tiebreak: 10 };

/** A row of 0 holds no steady stream either (a trail, the streaks, the caldera's embers): each one's rate is held at 0 while mounted. */
export function muteSteadyStreams(scene: Scene): { dispose(): void } {
  const obs = scene.onBeforeRenderObservable.add(() => { for (const ps of scene.particleSystems) if (ps.manualEmitCount < 0 && ps.emitRate > 0) ps.emitRate = 0; });
  return { dispose: () => { scene.onBeforeRenderObservable.remove(obs); } };
}
