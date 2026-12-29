// lib/group-sessions/seams/memory.ts — GROUP-SESSIONS (2026-12-29): slice 7's stores, kept in memory.
//
// For the tests and the dev harness. Each class is one of ./types.ts's interfaces and nothing more, so the database
// step replaces this file and nothing else. Nothing is written anywhere: a page reload is an empty store.
// Ids are counted, not random, so a test reads the same every run.
import type {
  AgeBand, Clock, Crew, CrewMember, CrewSeat, CrewSession, CrewSessionStatus, CrewStore, Entitlement, GroupSeams, People,
  ScheduleStore, SeatAttendance, SeatSource, SeatStore, TakeSeatResult,
} from './types';

export class MemoryClock implements Clock {
  constructor(public t = 0) {}
  now(): number { return this.t; }
}

export class MemoryCrews implements CrewStore {
  private crews = new Map<string, Crew>();
  private rows: CrewMember[] = [];
  private n = 0;
  constructor(private readonly clock: Clock) {}

  async createCrew(c: { coachUserId: string; name: string }): Promise<Crew> {
    const crew: Crew = { id: `crew_${++this.n}`, coachUserId: c.coachUserId, name: c.name, createdAt: this.clock.now() };
    this.crews.set(crew.id, crew);
    return { ...crew };
  }
  async getCrew(crewId: string): Promise<Crew | null> { const c = this.crews.get(crewId); return c ? { ...c } : null; }
  async crewsOfCoach(coachUserId: string): Promise<Crew[]> { return [...this.crews.values()].filter((c) => c.coachUserId === coachUserId).map((c) => ({ ...c })); }
  async crewsOfMember(userId: string): Promise<Crew[]> {
    return this.rows.filter((m) => m.userId === userId).map((m) => this.crews.get(m.crewId)).filter((c): c is Crew => !!c).map((c) => ({ ...c }));
  }
  async members(crewId: string): Promise<CrewMember[]> { return this.rows.filter((m) => m.crewId === crewId).map((m) => ({ ...m })); }
  async addMember(crewId: string, userId: string): Promise<CrewMember> {
    const had = this.rows.find((m) => m.crewId === crewId && m.userId === userId);
    if (had) return { ...had };
    const row: CrewMember = { crewId, userId, joinedAt: this.clock.now() };
    this.rows.push(row);
    return { ...row };
  }
  async removeMember(crewId: string, userId: string): Promise<void> { this.rows = this.rows.filter((m) => !(m.crewId === crewId && m.userId === userId)); }
}

export class MemorySchedule implements ScheduleStore {
  private sessions = new Map<string, CrewSession>();
  private n = 0;
  constructor(private readonly clock: Clock) {}

  async createSession(s: { crewId: string; coachUserId: string; templateId: string; startsAt: number; openAt: number | null }): Promise<CrewSession> {
    const row: CrewSession = { id: `cs_${++this.n}`, ...s, status: 'scheduled', createdAt: this.clock.now() };
    this.sessions.set(row.id, row);
    return { ...row };
  }
  async getSession(sessionId: string): Promise<CrewSession | null> { const s = this.sessions.get(sessionId); return s ? { ...s } : null; }
  async sessionsOfCrew(crewId: string): Promise<CrewSession[]> {
    return [...this.sessions.values()].filter((s) => s.crewId === crewId).sort((a, b) => a.startsAt - b.startsAt).map((s) => ({ ...s }));
  }
  async setStatus(sessionId: string, status: CrewSessionStatus): Promise<CrewSession | null> {
    const s = this.sessions.get(sessionId);
    if (!s) return null;
    s.status = status;
    return { ...s };
  }
}

export class MemorySeats implements SeatStore {
  private rows: CrewSeat[] = [];

  async seats(sessionId: string): Promise<CrewSeat[]> { return this.rows.filter((s) => s.sessionId === sessionId).sort((a, b) => a.seat - b.seat).map((s) => ({ ...s })); }
  async seatsOfUser(userId: string): Promise<CrewSeat[]> { return this.rows.filter((s) => s.userId === userId).map((s) => ({ ...s })); }

  // One step with no await inside it: the check and the write cannot be split by another caller.
  async takeSeat(sessionId: string, userId: string, source: SeatSource, maxSeats: number): Promise<TakeSeatResult> {
    const here = this.rows.filter((s) => s.sessionId === sessionId);
    if (here.some((s) => s.userId === userId)) return { ok: false, reason: 'taken' };
    const used = new Set(here.map((s) => s.seat));
    let seat = 0;
    for (let i = 1; i <= maxSeats; i++) if (!used.has(i)) { seat = i; break; }
    if (!seat) return { ok: false, reason: 'full' };
    const row: CrewSeat = { sessionId, userId, seat, source, attended: null, visits: null };
    this.rows.push(row);
    return { ok: true, seat: { ...row } };
  }
  async releaseSeat(sessionId: string, userId: string): Promise<boolean> {
    const before = this.rows.length;
    this.rows = this.rows.filter((s) => !(s.sessionId === sessionId && s.userId === userId));
    return this.rows.length < before;
  }
  async setAttendance(sessionId: string, userId: string, attended: SeatAttendance | null, visits: number | null): Promise<void> {
    const row = this.rows.find((s) => s.sessionId === sessionId && s.userId === userId);
    if (row) { row.attended = attended; row.visits = visits; }
  }
}

/** People as a test writes them. Anyone not written down has no name and an unknown age. */
export class MemoryPeople implements People {
  private names = new Map<string, string>();
  private bands = new Map<string, AgeBand>();
  set(userId: string, name: string, band: AgeBand): this { this.names.set(userId, name); this.bands.set(userId, band); return this; }
  async displayName(userId: string): Promise<string | null> { return this.names.get(userId) ?? null; }
  async ageBand(userId: string): Promise<AgeBand> { return this.bands.get(userId) ?? 'unknown'; }
}

/** Premium coaching, as a test writes it: (client, coach) pairs. Nobody has it until it is granted. */
export class MemoryEntitlement implements Entitlement {
  private pairs = new Set<string>();
  grant(userId: string, coachUserId: string): this { this.pairs.add(`${userId}\u0000${coachUserId}`); return this; }
  revoke(userId: string, coachUserId: string): this { this.pairs.delete(`${userId}\u0000${coachUserId}`); return this; }
  async hasPremiumCoaching(userId: string, coachUserId: string): Promise<boolean> { return this.pairs.has(`${userId}\u0000${coachUserId}`); }
}

export interface MemorySeams extends GroupSeams { clock: MemoryClock; people: MemoryPeople; entitlement: MemoryEntitlement }

/** A whole set of seams in memory, on one clock. */
export function memorySeams(t0 = 0): MemorySeams {
  const clock = new MemoryClock(t0);
  return { clock, crews: new MemoryCrews(clock), schedule: new MemorySchedule(clock), seats: new MemorySeats(), people: new MemoryPeople(), entitlement: new MemoryEntitlement() };
}
