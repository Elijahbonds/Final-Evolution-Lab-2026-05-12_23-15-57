/**
 * THE PARTY'S ONE GROUND, switched on (lane/world-change, knob world.changeShared). The Coast's and the soft marks' mounts call it; at 0 it is null
 * and the party code is not even loaded.
 */
import { feel } from '@/lib/feel-panel/feel';
import type { GroundPlace } from '@/server/netd/src/groundRules';
import type { ChangeField } from '../state';

/** world.changeShared: 1 = your party sees and stands on the same changed ground. Ships 0: it needs a party server started with NETD_GROUND_ON=1. */
export const WORLD_CHANGE_SHARED = 0;
export const worldChangeSharedOn = (): boolean => feel('world.changeShared', WORLD_CHANGE_SHARED) >= 0.5;

export interface SharedMount { step(): void; dispose(): void }

export function mountShared(field: ChangeField, place: GroundPlace, soft: boolean): SharedMount | null {
  if (!worldChangeSharedOn() || typeof window === 'undefined') return null;
  let g: SharedMount | null = null, done = false;
  void Promise.all([import('./sharedGround'), import('@/lib/party/social/client')]).then(([s, c]) => { if (!done) g = new s.SharedGround(c.partyClient(), field, place, soft); }).catch(() => { /* alone, quietly */ });
  return { step() { g?.step(); }, dispose() { done = true; g?.dispose(); } };
}
