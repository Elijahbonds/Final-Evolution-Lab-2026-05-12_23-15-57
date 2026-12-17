/**
 * LANTERNSIDE, PHASE 10 "TOGETHER" — the page's one Together (lane/city-c10): the party connection's city presence, Watch and made
 * rooms (lib/party/social/together.ts) on the party client every page already holds. Made only while `city.presence` is on (0 =
 * null: nothing is constructed, nothing is sent). Browser only.
 */
import { partyClient } from '@/lib/party/social/client';
import { Together } from '@/lib/party/social/together';
import { cityPresenceOn } from './cityPresence';

let one: Together | null = null;
/** The page's Together, or null while the knob is off (or outside a browser). */
export function cityTogether(): Together | null {
  if (typeof window === 'undefined' || !cityPresenceOn()) return null;
  if (!one) one = new Together(partyClient());
  return one;
}
/** Tests only: drop the page's Together. */
export function __resetCityTogether(): void { one?.dispose(); one = null; }
