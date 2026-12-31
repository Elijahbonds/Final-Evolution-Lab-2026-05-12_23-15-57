// lane/rich-look: the showcase court's extra level for computers, and the rule that takes it down on a weak one. No Babylon here.
/** 2 = everything, 1 = without the light shafts and with plainer sharpness, 0 = without the court's mirror too (the court before it has one, so 0 costs a
 *  computer less than that). A phone starts and stays at 0. */
export const HEAVY_LEVELS = [{ shafts: false, mirror: false, aniso: 4 }, { shafts: false, mirror: true, aniso: 8 }, { shafts: true, mirror: true, aniso: 12 }] as const;
/** Where a computer starts: a strong graphics card (the game's own `high` tier, scene/tierRule.ts) at everything; any other, a plain laptop too, at 0, the
 *  level that costs less than the court before it, so it is never the worse for the new one and nothing has to step down while they play. */
export const startLevel = (tier: string): number => tier === 'high' ? 2 : 0;
/** A frame longer than this is a slow one (45 a second); this many seconds of them, more slow than not, and one level goes. It never comes back in a match.
 *  The first WAIT_S seconds are the load's own hitches and do not count. */
export const SLOW_MS = 22, SLOW_S = 1.5, WAIT_S = 2;
export interface HeavyState { /** seconds of slow frames, less the good ones */ slow: number; /** seconds still to wait: the load's own hitches do not count */ wait: number }
/** Pure: one frame of `ms`. */
export function fpsLevel(s: HeavyState, level: number, ms: number): { state: HeavyState; level: number } {
  const dt = Math.min(ms, 250) / 1000;
  if (level <= 0 || !(ms > 0)) return { state: s, level };
  if (s.wait > 0) return { state: { slow: 0, wait: Math.max(0, s.wait - dt) }, level };
  const slow = ms > SLOW_MS ? s.slow + dt : Math.max(0, s.slow - dt);
  return slow >= SLOW_S ? { state: { slow: 0, wait: 1 }, level: level - 1 } : { state: { slow, wait: 0 }, level };
}
