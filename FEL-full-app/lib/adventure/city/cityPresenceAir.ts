/**
 * FRIENDS IN THE AIR (lane/travel, slice 9; `travel.friendsAir`, 0): your party's figures fly, sit in a plane or ride their partner where they really
 * are, not as somebody running about under it. The rules, no Babylon; cityPresenceView.ts draws. Needs `city.presence` and `travel.flow`.
 *
 * Two small fields ride along with a place, `air` and `y` (server/netd/src/togetherRules.ts). A party server from before them drops both, and the
 * friend is shown running below, as today: nothing has to be asked of it first. Height is a place like the others: relayed, never kept.
 */
import { feel } from '@/lib/feel-panel/feel';
import { travelFlowOn } from '@/lib/adventure/travel/travelTune';
import type { Way } from '@/lib/adventure/travel/travel';
import type { AirWay } from '@/server/netd/src/togetherRules';

export const TRAVEL_FRIENDS_AIR = 0;
export const friendsAirOn = (): boolean => travelFlowOn() && feel('travel.friendsAir', TRAVEL_FRIENDS_AIR) >= 0.5;

/** What to say with your place: nothing on the ground, on a ride, or in a jump. `up` = off the ground. */
export function airOf(way: Way, up: boolean, y: number): { air: AirWay; y: number } | null {
  if (way === 'plane') return { air: 'plane', y };   // on the strip too: a friend sees the plane roll
  return up && (way === 'fly' || way === 'partner') ? { air: way, y } : null;
}

/** How far the body lies along the flight (rad): standing in the air at rest, an arrow at a cruise; in a seat, upright. [TUNE] */
export const LIE = { from: 8, to: 26, most: 1.25 } as const;
export const lieOf = (air: AirWay | undefined, mps: number): number => (air !== 'fly' ? 0 : LIE.most * Math.min(1, Math.max(0, (mps - LIE.from) / (LIE.to - LIE.from))));
/** The bank into a turn (rad), from how fast the facing turns (rad/s). [TUNE] */
export const bankOf = (turn: number): number => Math.max(-0.7, Math.min(0.7, turn * 0.45));

/** What carries them, as boxes round their feet (m): x0, x1, y0, y1, z0, z1, colour. First-cut toys, like the figures. [TUNE] */
export type CraftBox = readonly [readonly [number, number, number, number, number, number], string];
export const CRAFT: Record<'plane' | 'partner', readonly CraftBox[]> = {
  plane: [[[-0.42, 0.42, 0.1, 0.85, -1.5, 1.5], '#2E7D9A'], [[-2.8, 2.8, 0.42, 0.52, 0.1, 1.0], '#FACC15'], [[-0.9, 0.9, 0.7, 0.78, -1.6, -1.1], '#FACC15'], [[-0.05, 0.05, 0.8, 1.45, -1.6, -1.15], '#FACC15']],
  partner: [[[-0.32, 0.32, 0.05, 0.6, -1.0, 0.9], '#4FA35A'], [[-0.2, 0.2, 0.45, 0.95, 0.85, 1.4], '#4FA35A'], [[-2.0, -0.3, 0.42, 0.5, -0.4, 0.5], '#5EEAD4'], [[0.3, 2.0, 0.42, 0.5, -0.4, 0.5], '#5EEAD4'], [[-0.1, 0.1, 0.25, 0.4, -2.0, -1.0], '#4FA35A']],
};
/** The rider's feet over the craft's own (m): seated in it, on its back. */
export const SEAT_UP: Record<AirWay, number> = { fly: 0, plane: 0.1, partner: 0.35 };
export const CRAFT_BOXES = Math.max(CRAFT.plane.length, CRAFT.partner.length);
