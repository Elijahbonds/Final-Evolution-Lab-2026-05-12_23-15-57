/**
 * THE SANCTUARY'S DOORS, slice 7 (lane/sanctuary-calls; docs/SANCTUARY-PLAN.md §3.7; owner 2026-12-01, "Door / listing for
 * /play/sanctuary": "Add a door now"). One switch, sanctuary.doorsOn, ON: the Play screen's Sanctuary chip (beside Venice and the
 * Physics Arena, the other places with their own page) and the partner picker's "meet them at the Sanctuary". 0 hides both; the page
 * stays reachable by its URL, as before. Read on the server (Play) and the client (the picker): feel() gives the shipped value to
 * both, and an owner override on the device to the client.
 */
import { feel } from '@/lib/feel-panel/feel';

/** sanctuary.doorsOn: 1 = the doors to the Sanctuary show; 0 = none (the page stays reachable by its URL). ON since 2026-12-01. */
export const SANCTUARY_DOORS_ON = 1;
export const SANCTUARY_HREF = '/play/sanctuary';

export function sanctuaryDoorOn(): boolean { return feel('sanctuary.doorsOn', SANCTUARY_DOORS_ON) >= 0.5; }
