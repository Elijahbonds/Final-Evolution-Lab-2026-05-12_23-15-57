// lane/rich-look: the showcase court's extra level for computers, and the rule that takes it down on a weak one. No Babylon here.
/** 2 = everything, 1 = without the light shafts and with plainer sharpness, 0 = without the court's mirror too. A phone starts and stays at 0. */
export const HEAVY_LEVELS = [{ shafts: false, mirror: false, aniso: 4 }, { shafts: false, mirror: true, aniso: 8 }, { shafts: true, mirror: true, aniso: 12 }] as const;
/** A frame longer than this is a slow one (45 a second); this many seconds of them, more slow than not, and one level goes. It never comes back in a match. */
export const SLOW_MS = 22, SLOW_S = 3;
export interface HeavyState { /** seconds of slow frames, less the good ones */ slow: number; /** seconds still to wait: the load's own hitches do not count */ wait: number }
/** Pure: one frame of `ms`. */
export function fpsLevel(s: HeavyState, level: number, ms: number): { state: HeavyState; level: number } {
  const dt = Math.min(ms, 250) / 1000;
  if (level <= 0 || !(ms > 0)) return { state: s, level };
  if (s.wait > 0) return { state: { slow: 0, wait: Math.max(0, s.wait - dt) }, level };
  const slow = ms > SLOW_MS ? s.slow + dt : Math.max(0, s.slow - dt);
  return slow >= SLOW_S ? { state: { slow: 0, wait: 2 }, level: level - 1 } : { state: { slow, wait: 0 }, level };
}
