// lib/group-sessions/seams/types.ts — GROUP-SESSIONS (2026-12-29): the seams for plan slice 7, AS INTERFACES ONLY.
//
// Slice 7 is the crew, the schedule, booking and the entitlement. All four need the database, and the database change
// is the owner's (docs/GROUP-SESSIONS-PLAN.md section 14: a proposal, nothing applied). So this folder holds:
//   types.ts    what each store must answer (this file). The shapes follow section 14's proposed tables one to one, so
//               the database step is a second implementation of these interfaces and nothing above them changes.
//   rules.ts    the decisions, pure: who may be in a crew, who holds a place, when an empty place opens, who may book
//               it, who is at the door, who may be asked for video.
//   memory.ts   implementations that keep everything in memory, for the tests and the dev harness.
//   service.ts  the calls a page would make, written against the interfaces and never against memory.ts.
//
// NOT HERE, on purpose: no prisma schema, no migration, no SQL file, no API route, no fetch, nothing that writes
// anywhere but memory. Nothing in the app imports this folder yet, and group sessions ship off (train.groupSessions 0).
//
// Client-safe types. Every time is epoch milliseconds (a database row's TIMESTAMP maps to it at the adapter).

/** A standing list the coach invites (section 5). Table "Crew". */
export interface Crew { id: string; coachUserId: string; name: string; createdAt: number }
/** One person on a crew's list. Table "CrewMember". */
export interface CrewMember { crewId: string; userId: string; joinedAt: number }

export type CrewSessionStatus = 'scheduled' | 'live' | 'ended' | 'cancelled';
/** A time, a template and up to eight places. Table "CrewSession". */
export interface CrewSession {
  id: string;
  crewId: string;
  coachUserId: string;
  templateId: string;
  startsAt: number;
  /** When places still empty open for booking; null = crew only, never opens. */
  openAt: number | null;
  status: CrewSessionStatus;
  createdAt: number;
}

export type SeatSource = 'crew' | 'booked';
/** Attendance as the session engine reports it (recap.ts): whole, late, leftEarly, part. null = did not come. */
export type SeatAttendance = 'whole' | 'late' | 'leftEarly' | 'part';
/** One person's place in one session. Table "CrewSeat": seat is 1..8 and unique in its session. */
export interface CrewSeat {
  sessionId: string;
  userId: string;
  seat: number;
  source: SeatSource;
  attended: SeatAttendance | null;
  visits: number | null;
}

export interface CrewStore {
  createCrew(c: { coachUserId: string; name: string }): Promise<Crew>;
  getCrew(crewId: string): Promise<Crew | null>;
  crewsOfCoach(coachUserId: string): Promise<Crew[]>;
  crewsOfMember(userId: string): Promise<Crew[]>;
  members(crewId: string): Promise<CrewMember[]>;
  /** Idempotent: adding someone already on the list changes nothing. */
  addMember(crewId: string, userId: string): Promise<CrewMember>;
  removeMember(crewId: string, userId: string): Promise<void>;
}

export interface ScheduleStore {
  createSession(s: { crewId: string; coachUserId: string; templateId: string; startsAt: number; openAt: number | null }): Promise<CrewSession>;
  getSession(sessionId: string): Promise<CrewSession | null>;
  sessionsOfCrew(crewId: string): Promise<CrewSession[]>;
  setStatus(sessionId: string, status: CrewSessionStatus): Promise<CrewSession | null>;
}

export type TakeSeatResult = { ok: true; seat: CrewSeat } | { ok: false; reason: 'full' | 'taken' };
export interface SeatStore {
  seats(sessionId: string): Promise<CrewSeat[]>;
  seatsOfUser(userId: string): Promise<CrewSeat[]>;
  /**
   * Give this person the lowest free seat, as ONE step: two people after the last place can never both get it, and a
   * person already seated gets the seat they have ("taken"). The database's unique (sessionId, seat) is this rule.
   */
  takeSeat(sessionId: string, userId: string, source: SeatSource, maxSeats: number): Promise<TakeSeatResult>;
  /** Give the place back. True if there was one. */
  releaseSeat(sessionId: string, userId: string): Promise<boolean>;
  setAttendance(sessionId: string, userId: string, attended: SeatAttendance | null, visits: number | null): Promise<void>;
}

/** What the door knows about one person's age. Only 'adult' is a verified adult; everything else is treated alike. */
export type AgeBand = 'adult' | 'minor' | 'unknown';

/** Who a person is, as far as a session needs: the answers come from the server, never from the person's own page. */
export interface People {
  /** The name on the board. */
  displayName(userId: string): Promise<string | null>;
  /** 'adult' only for a verified adult (the coach store's isVerifiedAdult); a blank birth year is 'unknown'. */
  ageBand(userId: string): Promise<AgeBand>;
}

/** "Included with premium coaching only" (owner, 2026-12-26): no price of its own. */
export interface Entitlement {
  /** This person is a premium coaching client of this coach right now. */
  hasPremiumCoaching(userId: string, coachUserId: string): Promise<boolean>;
}

export interface Clock { now(): number }

/** Everything slice 7 reads and writes. The database step supplies one of these; nothing above it changes. */
export interface GroupSeams {
  crews: CrewStore;
  schedule: ScheduleStore;
  seats: SeatStore;
  people: People;
  entitlement: Entitlement;
  clock: Clock;
}
