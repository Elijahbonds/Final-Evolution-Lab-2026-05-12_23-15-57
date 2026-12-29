// lib/coach-store/call/linkFlag.ts — (2026-12-29) the switch that moves the booked call room onto the live link.
// Ships OFF.
//
// One public variable, NEXT_PUBLIC_COACH_CALL_LINK_ENABLED ("1" / "true" / "on" / "yes"), read as a literal so Next
// inlines it into the browser bundle. Unset (today, and every environment there is): the session page mounts the booked
// call room exactly as before (components/coach-store/call/room.tsx, untouched). Set: it mounts ./room-link.tsx, the
// same call on lib/coach/live/link.ts LiveLink.
//
// It is build-time, so both people in a call are always on the same flow. The two flows do not understand each other's
// signals; never serve a mix.
//
// WHAT TURNING IT ON CHANGES FOR A PLAYER (the owner's call before it is turned on; docs/COACH-LIVE.md):
//   - the client's camera is seen by the coach when both agree, as now; the COACH'S camera is no longer sent (the live
//     link carries the client's picture only);
//   - there is no "Share screen";
//   - a call that drops is put back by the link (ICE restarts) instead of staying down.
import { liveFlagOn } from '@/lib/coach/live/flag';

export function callOnLinkEnabled(): boolean {
  return liveFlagOn(process.env.NEXT_PUBLIC_COACH_CALL_LINK_ENABLED);
}
