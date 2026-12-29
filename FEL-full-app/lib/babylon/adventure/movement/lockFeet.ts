/**
 * lane/lock-swarm (combat.lockFeet, ships 0): the pace of a body that faces its enemy while it goes somewhere else. Pure.
 * Which way the legs run, and the chest that stays on the enemy, is the fight body's (combat/fightLook.ts, lane/fight-moves): the two lanes agreed on it.
 */
import type { Wish } from './input';

/** The locked pace sideways and backwards, as a share of the forward 6 m/s: 1 before; 0.75 and 0.65 are what the feet can carry. [TUNE] */
export const LOCK_FEET = { sidePace: 0.75, backPace: 0.65 } as const;

const wrap = (a: number): number => { let d = a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const smooth = (x: number): number => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** The share of the locked pace for a stick pushed `w` while facing `yaw`: 1 ahead, easing to the side and back paces. */
export function lockedPace(w: Pick<Wish, 'x' | 'z' | 'mag'>, yaw: number): number {
  if (!(w.mag > 0)) return 1;
  const off = Math.abs(wrap(Math.atan2(w.x, w.z) - yaw)), F = LOCK_FEET;
  return off < Math.PI / 2 ? 1 + (F.sidePace - 1) * smooth((off - 0.5) / 0.9) : F.sidePace + (F.backPace - F.sidePace) * smooth((off - 1.7) / 0.9);
}
