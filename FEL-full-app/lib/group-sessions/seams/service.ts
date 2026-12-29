// lib/group-sessions/seams/service.ts — GROUP-SESSIONS (2026-12-29): the calls a page would make for slice 7, written
// against ./types.ts's interfaces only. Give it the in-memory seams (./memory.ts) today and the database's later; this
// file does not change.
//
// Every call says who is asking (`by`) and answers { ok: true, ... } or { ok: false, reason }. A reason is a key
// (./rules.ts Refusal), never a sentence: the words a person reads are the owner's and are not written here.
//
// NOT AN API. There is no route, no request and no session cookie here; `by` is whoever the caller says it is, and the
// caller that will exist one day (a server route) must take it from the signed-in session, never from a request body.
import { bookingRefusal, buildDoor, crewClaimRefusal, defaultOpenAt, memberRefusal, placesLeft, scheduleRefusal, SESSION_PLACES, type Door, type Refusal } from './rules';
import type { AgeBand, Crew, CrewMember, CrewSeat, CrewSession, GroupSeams, SeatAttendance } from './types';

export type Result<T> = ({ ok: true } & T) | { ok: false; reason: Refusal };
const no = (reason: Refusal): { ok: false; reason: Refusal } => ({ ok: false, reason });

export class GroupService {
  constructor(private readonly s: GroupSeams) {}

  // ── the crew ──

  /** A coach starts a standing crew. The coach must be a verified adult. */
  async createCrew(by: string, name: string): Promise<Result<{ crew: Crew }>> {
    if ((await this.s.people.ageBand(by)) !== 'adult') return no('adults_only_for_now');
    return { ok: true, crew: await this.s.crews.createCrew({ coachUserId: by, name: name.trim().slice(0, 60) }) };
  }

  private async ownCrew(by: string, crewId: string): Promise<Crew | Refusal> {
    const crew = await this.s.crews.getCrew(crewId);
    if (!crew) return 'not_found';
    return crew.coachUserId === by ? crew : 'not_the_coach';
  }

  /** The coach puts someone on the crew's list ("a standing crew he invites"). */
  async invite(by: string, crewId: string, userId: string): Promise<Result<{ member: CrewMember }>> {
    const crew = await this.ownCrew(by, crewId);
    if (typeof crew === 'string') return no(crew);
    const refusal = memberRefusal({ band: await this.s.people.ageBand(userId), premium: await this.s.entitlement.hasPremiumCoaching(userId, crew.coachUserId) });
    if (refusal) return no(refusal);
    return { ok: true, member: await this.s.crews.addMember(crewId, userId) };
  }

  /** The coach takes someone off the list, or a member leaves. Their places in sessions not yet started are freed. */
  async leaveCrew(by: string, crewId: string, userId: string): Promise<Result<{ freed: number }>> {
    const crew = await this.s.crews.getCrew(crewId);
    if (!crew) return no('not_found');
    if (by !== crew.coachUserId && by !== userId) return no('not_the_coach');
    await this.s.crews.removeMember(crewId, userId);
    let freed = 0;
    const now = this.s.clock.now();
    for (const sess of await this.s.schedule.sessionsOfCrew(crewId)) {
      if (sess.status !== 'scheduled' || sess.startsAt <= now) continue;
      const mine = (await this.s.seats.seats(sess.id)).find((x) => x.userId === userId && x.source === 'crew');
      if (mine && await this.s.seats.releaseSeat(sess.id, userId)) freed++;
    }
    return { ok: true, freed };
  }

  // ── the schedule ──

  /** The coach puts a session on the calendar. `openAt`: left out = the default cut-off; null = crew only. */
  async schedule(by: string, p: { crewId: string; templateId: string; startsAt: number; openAt?: number | null }): Promise<Result<{ session: CrewSession }>> {
    const crew = await this.ownCrew(by, p.crewId);
    if (typeof crew === 'string') return no(crew);
    const openAt = p.openAt === undefined ? defaultOpenAt(p.startsAt) : p.openAt;
    const bad = scheduleRefusal({ startsAt: p.startsAt, openAt, now: this.s.clock.now() });
    if (bad) return no(bad);
    return { ok: true, session: await this.s.schedule.createSession({ crewId: crew.id, coachUserId: crew.coachUserId, templateId: p.templateId, startsAt: p.startsAt, openAt }) };
  }

  async cancel(by: string, sessionId: string): Promise<Result<{ session: CrewSession }>> {
    const sess = await this.s.schedule.getSession(sessionId);
    if (!sess) return no('not_found');
    if (sess.coachUserId !== by) return no('not_the_coach');
    if (sess.status !== 'scheduled') return no('session_closed');
    return { ok: true, session: (await this.s.schedule.setStatus(sessionId, 'cancelled'))! };
  }

  // ── places ──

  private async who(userId: string, coachUserId: string): Promise<{ band: AgeBand; premium: boolean }> {
    return { band: await this.s.people.ageBand(userId), premium: await this.s.entitlement.hasPremiumCoaching(userId, coachUserId) };
  }

  /** A crew member takes their place. Theirs first: no cut-off applies to them while a place is left. */
  async claim(by: string, sessionId: string): Promise<Result<{ seat: CrewSeat }>> {
    const session = await this.s.schedule.getSession(sessionId);
    if (!session) return no('not_found');
    const onCrew = (await this.s.crews.members(session.crewId)).some((m) => m.userId === by);
    const refusal = crewClaimRefusal({ session, onCrew, ...(await this.who(by, session.coachUserId)), seats: await this.s.seats.seats(sessionId), userId: by, now: this.s.clock.now() });
    if (refusal) return no(refusal);
    const took = await this.s.seats.takeSeat(sessionId, by, 'crew', SESSION_PLACES);
    return took.ok ? { ok: true, seat: took.seat } : no(took.reason === 'full' ? 'full' : 'already_seated');
  }

  /** Another premium coaching client of this coach books a place that opened. */
  async book(by: string, sessionId: string): Promise<Result<{ seat: CrewSeat }>> {
    const session = await this.s.schedule.getSession(sessionId);
    if (!session) return no('not_found');
    const refusal = bookingRefusal({ session, ...(await this.who(by, session.coachUserId)), seats: await this.s.seats.seats(sessionId), userId: by, now: this.s.clock.now() });
    if (refusal) return no(refusal);
    // the store decides the last place in one step: the check above can be stale by now
    const took = await this.s.seats.takeSeat(sessionId, by, 'booked', SESSION_PLACES);
    return took.ok ? { ok: true, seat: took.seat } : no(took.reason === 'full' ? 'full' : 'already_seated');
  }

  /** Give a place back before the session starts. */
  async giveBack(by: string, sessionId: string): Promise<Result<{ left: number }>> {
    const session = await this.s.schedule.getSession(sessionId);
    if (!session) return no('not_found');
    if (session.status !== 'scheduled' || this.s.clock.now() >= session.startsAt) return no('too_late');
    if (!(await this.s.seats.releaseSeat(sessionId, by))) return no('not_on_the_list');
    return { ok: true, left: placesLeft(await this.s.seats.seats(sessionId)) };
  }

  /** What a person sees of a session before it starts: how many places are left and whether one is theirs. */
  async places(sessionId: string, userId: string): Promise<Result<{ left: number; mine: CrewSeat | null; open: boolean }>> {
    const session = await this.s.schedule.getSession(sessionId);
    if (!session) return no('not_found');
    const seats = await this.s.seats.seats(sessionId);
    return { ok: true, left: placesLeft(seats), mine: seats.find((x) => x.userId === userId) ?? null, open: session.openAt !== null && this.s.clock.now() >= session.openAt };
  }

  // ── the door ──

  /**
   * Who is in this session and who is a verified adult, for the two live pages. Answered ONLY to the session's coach
   * or to someone holding a place in it; anyone else gets the same "not found", whether or not the session exists.
   * An athlete who has lost premium coaching since they took the place is not let in.
   */
  async door(by: string, sessionId: string): Promise<Result<{ door: Door }>> {
    const session = await this.s.schedule.getSession(sessionId);
    if (!session || session.status === 'cancelled' || session.status === 'ended') return no('not_found');
    const seats = await this.s.seats.seats(sessionId);
    const isCoach = session.coachUserId === by;
    if (!isCoach) {
      if (!seats.some((x) => x.userId === by)) return no('not_found');
      if (!(await this.s.entitlement.hasPremiumCoaching(by, session.coachUserId))) return no('no_premium_coaching');
    }
    const names: Record<string, string | null> = {};
    const bands: Record<string, AgeBand> = {};
    for (const seat of seats) { names[seat.userId] = await this.s.people.displayName(seat.userId); bands[seat.userId] = await this.s.people.ageBand(seat.userId); }
    return { ok: true, door: buildDoor({ session, role: isCoach ? 'coach' : 'athlete', by, seats, names, bands, coachBand: await this.s.people.ageBand(session.coachUserId) }) };
  }

  /** The coach's page starts the session, ends it, and writes down who came (recap.ts attendance). */
  async goLive(by: string, sessionId: string): Promise<Result<{ session: CrewSession }>> { return this.status(by, sessionId, 'scheduled', 'live'); }
  async finish(by: string, sessionId: string, attendance: readonly { userId: string; attended: SeatAttendance | null; visits: number | null }[]): Promise<Result<{ session: CrewSession }>> {
    const out = await this.status(by, sessionId, 'live', 'ended');
    if (!out.ok) return out;
    const seated = new Set((await this.s.seats.seats(sessionId)).map((x) => x.userId));
    for (const a of attendance) if (seated.has(a.userId)) await this.s.seats.setAttendance(sessionId, a.userId, a.attended, a.visits);
    return out;
  }
  private async status(by: string, sessionId: string, from: CrewSession['status'], to: CrewSession['status']): Promise<Result<{ session: CrewSession }>> {
    const session = await this.s.schedule.getSession(sessionId);
    if (!session) return no('not_found');
    if (session.coachUserId !== by) return no('not_the_coach');
    if (session.status !== from) return no('session_closed');
    return { ok: true, session: (await this.s.schedule.setStatus(sessionId, to))! };
  }
}
