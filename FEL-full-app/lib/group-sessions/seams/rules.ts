// lib/group-sessions/seams/rules.ts — GROUP-SESSIONS (2026-12-29): slice 7's decisions, pure.
//
// The owner's answers these are (docs/OWNER-DECISIONS.md, decision cards 2026-12-26; docs/GROUP-SESSIONS-PLAN.md 5, 13):
//   "Small group, 3-8"                         a session has eight places; a ninth person is not seated
//   "Both"                                     the standing crew has first claim; places still empty open for booking
//   "Included with premium coaching only"      the only way in is the premium coaching entitlement; no price here
//   invite-only at the door                    the coach's page seats only ids on the session's list
//   adults first; live video and voice are adults only; under 18 or age unknown: never video
//
// TEENS, said plainly. Today a crew is for verified adults only (TEEN_CREWS_ALLOWED = false): a person under 18, or
// whose age is not known, cannot be put on a crew's list and cannot book a place. Whether a teen crew exists at all,
// and the guardian consent it would need, is the owner's and a lawyer's call (plan section 15.3 item 8, slice 11).
// The rule the door would then follow is already here and fails closed: a non-adult is NEVER eligible for video or
// voice and can only ever be on a list the coach wrote (never a booked place). Nothing here widens that.
//
// Pure: no clock of its own (now is passed in), no store, no DOM.
import { MAX_ATHLETES } from '../template';
import type { AgeBand, CrewSeat, CrewSession } from './types';

/** Places in a session ("Small group, 3-8"). The engine's own number. */
export const SESSION_PLACES = MAX_ATHLETES;
/** assumption (plan section 5): places a crew member has not claimed open this long before the start. His call. */
export const OPEN_BEFORE_START_MS = 24 * 60 * 60 * 1000;
/** Teen crews do not exist yet: the owner's and a lawyer's call. While false, only verified adults can be on a crew. */
export const TEEN_CREWS_ALLOWED = false;

/** When a session's empty places open, by the default rule: OPEN_BEFORE_START_MS before it starts. */
export const defaultOpenAt = (startsAt: number): number => startsAt - OPEN_BEFORE_START_MS;

export type Refusal =
  | 'not_found' | 'not_the_coach' | 'adults_only_for_now' | 'no_premium_coaching' | 'not_on_the_list'
  | 'session_closed' | 'not_open_yet' | 'crew_only' | 'full' | 'already_seated' | 'bad_time' | 'too_late';

/** May this person be put on a crew's list? Today: a verified adult who is a premium coaching client of that coach. */
export function memberRefusal(p: { band: AgeBand; premium: boolean }): Refusal | null {
  if (p.band !== 'adult' && !TEEN_CREWS_ALLOWED) return 'adults_only_for_now';
  if (!p.premium) return 'no_premium_coaching';
  return null;
}

/** Can anyone still take a place in this session? */
export function sessionTakesSeats(s: Pick<CrewSession, 'status' | 'startsAt'>, now: number): Refusal | null {
  if (s.status !== 'scheduled') return 'session_closed';
  if (now >= s.startsAt) return 'too_late';
  return null;
}

/** A crew member claiming their place: theirs from the moment the session is scheduled, while a place is left. */
export function crewClaimRefusal(p: { session: Pick<CrewSession, 'status' | 'startsAt'>; onCrew: boolean; band: AgeBand; premium: boolean; seats: readonly CrewSeat[]; userId: string; now: number }): Refusal | null {
  const closed = sessionTakesSeats(p.session, p.now);
  if (closed) return closed;
  if (!p.onCrew) return 'not_on_the_list';
  const who = memberRefusal(p);
  if (who) return who;
  if (p.seats.some((s) => s.userId === p.userId)) return 'already_seated';
  if (p.seats.length >= SESSION_PLACES) return 'full';
  return null;
}

/**
 * Booking an open place ("Both": places still empty after the cut-off open to his other premium coaching clients).
 * A booked place is never for a non-adult, whatever TEEN_CREWS_ALLOWED becomes: under 18 or age unknown is invited
 * (the coach's own list) only.
 */
export function bookingRefusal(p: { session: Pick<CrewSession, 'status' | 'startsAt' | 'openAt'>; band: AgeBand; premium: boolean; seats: readonly CrewSeat[]; userId: string; now: number }): Refusal | null {
  const closed = sessionTakesSeats(p.session, p.now);
  if (closed) return closed;
  if (p.band !== 'adult') return 'adults_only_for_now';
  if (!p.premium) return 'no_premium_coaching';
  if (p.session.openAt === null) return 'crew_only';
  if (p.now < p.session.openAt) return 'not_open_yet';
  if (p.seats.some((s) => s.userId === p.userId)) return 'already_seated';
  if (p.seats.length >= SESSION_PLACES) return 'full';
  return null;
}

/** Places nobody holds. */
export const placesLeft = (seats: readonly CrewSeat[]): number => Math.max(0, SESSION_PLACES - seats.length);

/** A session's times make sense: it starts in the future, and it opens (if it opens) before it starts. */
export function scheduleRefusal(p: { startsAt: number; openAt: number | null; now: number }): Refusal | null {
  if (!Number.isFinite(p.startsAt) || p.startsAt <= p.now) return 'bad_time';
  if (p.openAt !== null && (!Number.isFinite(p.openAt) || p.openAt > p.startsAt)) return 'bad_time';
  return null;
}

/**
 * What the two live pages are handed (components/group-sessions/coach-live.tsx `invited` and `adults`;
 * athlete-live.tsx `adult`): the session's list, in seat order, and who on it is a verified adult.
 * `adults[id]` is true ONLY for a verified adult; under 18 and unknown age are false, and a false can be asked for
 * nothing: no video, no voice (lib/group-sessions/coach.ts videoEligible, liveStar.ts videoFor).
 */
export interface Door {
  sessionId: string;
  templateId: string;
  coachUserId: string;
  /** Who is asking: the coach of this session, or one of the athletes on its list. */
  role: 'coach' | 'athlete';
  /** athlete id → the name on the board. The coach is handed everyone holding a place; an athlete is handed
   *  themselves only (the others' names reach their phone from the coach's page, as the board's rows). */
  invited: Record<string, string>;
  /** athlete id → true for a verified adult. Exactly the people in `invited`: an athlete is never told another
   *  athlete's age band. */
  adults: Record<string, boolean>;
  /** Live voice may be offered in this session: only when EVERY person in it is a verified adult. */
  voiceAllowed: boolean;
}

export function buildDoor(p: { session: Pick<CrewSession, 'id' | 'templateId' | 'coachUserId'>; role: 'coach' | 'athlete'; /** who is asking */ by: string; seats: readonly CrewSeat[]; names: Readonly<Record<string, string | null>>; bands: Readonly<Record<string, AgeBand>>; coachBand: AgeBand }): Door {
  const ordered = [...p.seats].sort((a, b) => a.seat - b.seat).slice(0, SESSION_PLACES);
  const invited: Record<string, string> = {};
  const adults: Record<string, boolean> = {};
  for (const s of ordered) {
    if (p.role === 'athlete' && s.userId !== p.by) continue;
    invited[s.userId] = p.names[s.userId] ?? '';
    adults[s.userId] = p.bands[s.userId] === 'adult';
  }
  const everyoneAdult = p.coachBand === 'adult' && ordered.every((s) => p.bands[s.userId] === 'adult');
  return { sessionId: p.session.id, templateId: p.session.templateId, coachUserId: p.session.coachUserId, role: p.role, invited, adults, voiceAllowed: ordered.length > 0 && everyoneAdult };
}
