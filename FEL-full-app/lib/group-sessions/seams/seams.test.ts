// GROUP-SESSIONS (2026-12-29): slice 7's seams (crew, schedule, booking, entitlement, the door), run against the
// in-memory stores. The same tests are what a database implementation of ./types.ts has to pass: `seamsUnderTest`
// below is the one line to change.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CoachSession } from '../coach';
import { CoachRoom } from '../coachRoom';
import { MAX_ATHLETES } from '../template';
import { SHORT_SESSION } from '../templates/short';
import { COACH, LoopbackHub } from '../transport';
import { memorySeams, type MemorySeams } from './memory';
import { bookingRefusal, buildDoor, defaultOpenAt, memberRefusal, OPEN_BEFORE_START_MS, SESSION_PLACES, TEEN_CREWS_ALLOWED } from './rules';
import { GroupService } from './service';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const seamsUnderTest = (): MemorySeams => memorySeams(1_000_000);

/** A coach, ten premium adult clients (c1..c10), an adult with no premium (np), a 16-year-old (teen), an unknown age (unk). */
function world() {
  const s = seamsUnderTest();
  s.people.set('coach', 'Coach', 'adult').set('np', 'Nopi', 'adult').set('teen', 'Tee', 'minor');
  for (let i = 1; i <= 10; i++) { s.people.set(`c${i}`, `Client ${i}`, 'adult'); s.entitlement.grant(`c${i}`, 'coach'); }
  s.entitlement.grant('teen', 'coach').grant('unk', 'coach');
  return { s, g: new GroupService(s) };
}
async function crewWith(w: ReturnType<typeof world>, ids: string[]) {
  const made = await w.g.createCrew('coach', 'Morning crew');
  if (!made.ok) throw new Error(made.reason);
  for (const id of ids) { const r = await w.g.invite('coach', made.crew.id, id); if (!r.ok) throw new Error(`${id}: ${r.reason}`); }
  return made.crew;
}
async function sessionFor(w: ReturnType<typeof world>, crewId: string, inMs = 3 * DAY, openAt?: number | null) {
  const r = await w.g.schedule('coach', { crewId, templateId: SHORT_SESSION.id, startsAt: w.s.clock.now() + inMs, ...(openAt !== undefined ? { openAt } : {}) });
  if (!r.ok) throw new Error(r.reason);
  return r.session;
}

describe('the first values', () => {
  it('eight places, a 24-hour cut-off (assumption), and no teen crews yet', () => {
    expect(SESSION_PLACES).toBe(MAX_ATHLETES);
    expect(SESSION_PLACES).toBe(8);
    expect(OPEN_BEFORE_START_MS).toBe(24 * HOUR);
    expect(defaultOpenAt(10 * DAY)).toBe(9 * DAY);
    expect(TEEN_CREWS_ALLOWED).toBe(false);
  });
});

describe('the crew: a standing list the coach invites', () => {
  it('a verified adult coach starts a crew and invites premium coaching clients; the list is theirs to read', async () => {
    const w = world();
    const crew = await crewWith(w, ['c1', 'c2', 'c3']);
    expect((await w.s.crews.members(crew.id)).map((m) => m.userId)).toEqual(['c1', 'c2', 'c3']);
    expect((await w.s.crews.crewsOfCoach('coach')).map((c) => c.name)).toEqual(['Morning crew']);
    expect((await w.s.crews.crewsOfMember('c2')).map((c) => c.id)).toEqual([crew.id]);
    expect(await w.s.crews.crewsOfMember('c9')).toEqual([]);
    expect(await w.g.invite('coach', crew.id, 'c1')).toMatchObject({ ok: true });   // inviting twice is once
    expect(await w.s.crews.members(crew.id)).toHaveLength(3);
  });

  it('"Included with premium coaching only": someone without it cannot be put on the list', async () => {
    const w = world();
    const crew = await crewWith(w, []);
    expect(await w.g.invite('coach', crew.id, 'np')).toEqual({ ok: false, reason: 'no_premium_coaching' });
    expect(await w.g.invite('coach', crew.id, 'stranger')).toMatchObject({ ok: false });
    expect(await w.s.crews.members(crew.id)).toEqual([]);
  });

  it('UNDER 18 OR AGE UNKNOWN cannot be put on a crew today, premium or not; nor can a coach who is not a verified adult start one', async () => {
    const w = world();
    const crew = await crewWith(w, []);
    expect(await w.g.invite('coach', crew.id, 'teen')).toEqual({ ok: false, reason: 'adults_only_for_now' });
    expect(await w.g.invite('coach', crew.id, 'unk')).toEqual({ ok: false, reason: 'adults_only_for_now' });
    expect(await w.g.createCrew('teen', 'x')).toEqual({ ok: false, reason: 'adults_only_for_now' });
    expect(await w.g.createCrew('unk', 'x')).toEqual({ ok: false, reason: 'adults_only_for_now' });
    expect(memberRefusal({ band: 'minor', premium: true })).toBe('adults_only_for_now');
    expect(memberRefusal({ band: 'unknown', premium: true })).toBe('adults_only_for_now');
    expect(memberRefusal({ band: 'adult', premium: true })).toBeNull();
  });

  it('only the crew\'s own coach can invite or schedule; another coach is refused, a crew that is not there is not found', async () => {
    const w = world();
    w.s.people.set('coach2', 'Other', 'adult');
    const crew = await crewWith(w, ['c1']);
    expect(await w.g.invite('coach2', crew.id, 'c2')).toEqual({ ok: false, reason: 'not_the_coach' });
    expect(await w.g.invite('c1', crew.id, 'c2')).toEqual({ ok: false, reason: 'not_the_coach' });
    expect(await w.g.schedule('coach2', { crewId: crew.id, templateId: 't', startsAt: w.s.clock.now() + DAY })).toEqual({ ok: false, reason: 'not_the_coach' });
    expect(await w.g.invite('coach', 'crew_999', 'c2')).toEqual({ ok: false, reason: 'not_found' });
  });

  it('leaving the crew frees that member\'s places in sessions that have not started, and nobody else\'s', async () => {
    const w = world();
    const crew = await crewWith(w, ['c1', 'c2']);
    const sess = await sessionFor(w, crew.id);
    await w.g.claim('c1', sess.id); await w.g.claim('c2', sess.id);
    expect(await w.g.leaveCrew('c9', crew.id, 'c1')).toEqual({ ok: false, reason: 'not_the_coach' });   // not theirs to do
    expect(await w.g.leaveCrew('c1', crew.id, 'c1')).toEqual({ ok: true, freed: 1 });
    expect((await w.s.seats.seats(sess.id)).map((x) => x.userId)).toEqual(['c2']);
    expect(await w.g.claim('c1', sess.id)).toEqual({ ok: false, reason: 'not_on_the_list' });
  });
});

describe('the schedule', () => {
  it('a session is a time, a template and a crew; by default its empty places open 24 hours before', async () => {
    const w = world();
    const crew = await crewWith(w, ['c1']);
    const sess = await sessionFor(w, crew.id, 3 * DAY);
    expect(sess).toMatchObject({ crewId: crew.id, coachUserId: 'coach', templateId: SHORT_SESSION.id, status: 'scheduled' });
    expect(sess.startsAt - sess.openAt!).toBe(OPEN_BEFORE_START_MS);
    expect((await w.s.schedule.sessionsOfCrew(crew.id)).map((x) => x.id)).toEqual([sess.id]);
  });

  it('a time in the past, or opening after it starts, is refused', async () => {
    const w = world();
    const crew = await crewWith(w, []);
    const now = w.s.clock.now();
    expect(await w.g.schedule('coach', { crewId: crew.id, templateId: 't', startsAt: now - 1 })).toEqual({ ok: false, reason: 'bad_time' });
    expect(await w.g.schedule('coach', { crewId: crew.id, templateId: 't', startsAt: now + DAY, openAt: now + 2 * DAY })).toEqual({ ok: false, reason: 'bad_time' });
    expect(await w.g.schedule('coach', { crewId: crew.id, templateId: 't', startsAt: Number.NaN })).toEqual({ ok: false, reason: 'bad_time' });
  });

  it('a cancelled session takes no more places and has no door', async () => {
    const w = world();
    const crew = await crewWith(w, ['c1']);
    const sess = await sessionFor(w, crew.id);
    expect(await w.g.cancel('c1', sess.id)).toEqual({ ok: false, reason: 'not_the_coach' });
    expect(await w.g.cancel('coach', sess.id)).toMatchObject({ ok: true, session: { status: 'cancelled' } });
    expect(await w.g.claim('c1', sess.id)).toEqual({ ok: false, reason: 'session_closed' });
    expect(await w.g.door('coach', sess.id)).toEqual({ ok: false, reason: 'not_found' });
  });
});

describe('places: "Both" (the standing crew first, then open spots)', () => {
  it('a crew member can take their place from the day it is scheduled; someone off the list cannot until it opens', async () => {
    const w = world();
    const crew = await crewWith(w, ['c1', 'c2']);
    const sess = await sessionFor(w, crew.id, 3 * DAY);
    expect(await w.g.claim('c1', sess.id)).toMatchObject({ ok: true, seat: { seat: 1, source: 'crew' } });
    expect(await w.g.claim('c1', sess.id)).toEqual({ ok: false, reason: 'already_seated' });
    expect(await w.g.claim('c5', sess.id)).toEqual({ ok: false, reason: 'not_on_the_list' });
    expect(await w.g.book('c5', sess.id)).toEqual({ ok: false, reason: 'not_open_yet' });
    w.s.clock.t = sess.openAt!;                                // the cut-off
    expect(await w.g.book('c5', sess.id)).toMatchObject({ ok: true, seat: { seat: 2, source: 'booked' } });
    expect(await w.g.claim('c2', sess.id)).toMatchObject({ ok: true, seat: { seat: 3, source: 'crew' } });   // still theirs while a place is left
    expect(await w.g.places(sess.id, 'c5')).toMatchObject({ ok: true, left: 5, open: true, mine: { seat: 2 } });
  });

  it('booking needs premium coaching with THIS coach and a verified adult: nobody else, ever', async () => {
    const w = world();
    w.s.people.set('coach2', 'Other', 'adult').set('x', 'Xi', 'adult');
    w.s.entitlement.grant('x', 'coach2');                      // premium, but with another coach
    const crew = await crewWith(w, ['c1']);
    const sess = await sessionFor(w, crew.id);
    w.s.clock.t = sess.openAt!;
    expect(await w.g.book('np', sess.id)).toEqual({ ok: false, reason: 'no_premium_coaching' });
    expect(await w.g.book('x', sess.id)).toEqual({ ok: false, reason: 'no_premium_coaching' });
    expect(await w.g.book('teen', sess.id)).toEqual({ ok: false, reason: 'adults_only_for_now' });
    expect(await w.g.book('unk', sess.id)).toEqual({ ok: false, reason: 'adults_only_for_now' });
    expect(await w.s.seats.seats(sess.id)).toEqual([]);
    // the rule itself refuses a non-adult a BOOKED place whatever else is true
    const open = { session: { status: 'scheduled' as const, startsAt: 10, openAt: 0 }, premium: true, seats: [], userId: 'u', now: 5 };
    expect(bookingRefusal({ ...open, band: 'minor' })).toBe('adults_only_for_now');
    expect(bookingRefusal({ ...open, band: 'unknown' })).toBe('adults_only_for_now');
    expect(bookingRefusal({ ...open, band: 'adult' })).toBeNull();
  });

  it('a session marked crew only never opens', async () => {
    const w = world();
    const crew = await crewWith(w, ['c1']);
    const sess = await sessionFor(w, crew.id, 3 * DAY, null);
    w.s.clock.t = sess.startsAt - 1;
    expect(await w.g.book('c5', sess.id)).toEqual({ ok: false, reason: 'crew_only' });
    expect(await w.g.claim('c1', sess.id)).toMatchObject({ ok: true });
  });

  it('EIGHT PLACES: the ninth is refused, and ten people after the last place at once seat exactly one', async () => {
    const w = world();
    const crew = await crewWith(w, ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']);
    const sess = await sessionFor(w, crew.id);
    for (let i = 1; i <= 7; i++) expect(await w.g.claim(`c${i}`, sess.id)).toMatchObject({ ok: true, seat: { seat: i } });
    w.s.clock.t = sess.openAt!;
    const rush = await Promise.all(['c8', 'c9', 'c10'].map((id) => w.g.book(id, sess.id)));
    expect(rush.filter((r) => r.ok)).toHaveLength(1);
    expect(rush.filter((r) => !r.ok).map((r) => (r as { reason: string }).reason)).toEqual(['full', 'full']);
    const seats = await w.s.seats.seats(sess.id);
    expect(seats).toHaveLength(8);
    expect(seats.map((x) => x.seat)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(seats.map((x) => x.userId)).size).toBe(8);
    expect(await w.g.places(sess.id, 'c10')).toMatchObject({ left: 0 });
  });

  it('a place given back is the next one taken; nothing can be taken or given back once it has started', async () => {
    const w = world();
    const crew = await crewWith(w, ['c1', 'c2', 'c3']);
    const sess = await sessionFor(w, crew.id);
    for (const id of ['c1', 'c2', 'c3']) await w.g.claim(id, sess.id);
    expect(await w.g.giveBack('c2', sess.id)).toEqual({ ok: true, left: 6 });
    expect(await w.g.giveBack('c2', sess.id)).toEqual({ ok: false, reason: 'not_on_the_list' });
    w.s.clock.t = sess.openAt!;
    expect(await w.g.book('c7', sess.id)).toMatchObject({ ok: true, seat: { seat: 2 } });
    w.s.clock.t = sess.startsAt;
    expect(await w.g.book('c8', sess.id)).toEqual({ ok: false, reason: 'too_late' });
    expect(await w.g.claim('c2', sess.id)).toEqual({ ok: false, reason: 'too_late' });
    expect(await w.g.giveBack('c1', sess.id)).toEqual({ ok: false, reason: 'too_late' });
  });
});

describe('the door: who is in the session, and who is a verified adult', () => {
  async function seated() {
    const w = world();
    const crew = await crewWith(w, ['c1', 'c2', 'c3']);
    const sess = await sessionFor(w, crew.id);
    for (const id of ['c1', 'c2', 'c3']) await w.g.claim(id, sess.id);
    return { w, sess };
  }

  it('the coach is handed the list in seat order with names, and everyone on it marked adult or not', async () => {
    const { w, sess } = await seated();
    const r = await w.g.door('coach', sess.id);
    expect(r).toMatchObject({ ok: true, door: { role: 'coach', templateId: SHORT_SESSION.id, invited: { c1: 'Client 1', c2: 'Client 2', c3: 'Client 3' }, adults: { c1: true, c2: true, c3: true }, voiceAllowed: true } });
  });

  it('an athlete is handed themselves only: never another athlete\'s age band', async () => {
    const { w, sess } = await seated();
    const r = await w.g.door('c2', sess.id);
    expect(r).toMatchObject({ ok: true, door: { role: 'athlete', invited: { c2: 'Client 2' }, adults: { c2: true } } });
    if (r.ok) expect(Object.keys(r.door.adults)).toEqual(['c2']);
  });

  it('anyone not the coach and not holding a place gets the same "not found", whether or not the session exists', async () => {
    const { w, sess } = await seated();
    for (const who of ['c9', 'np', 'teen', 'stranger']) expect(await w.g.door(who, sess.id)).toEqual({ ok: false, reason: 'not_found' });
    expect(await w.g.door('c1', 'cs_999')).toEqual({ ok: false, reason: 'not_found' });
  });

  it('an athlete who has lost premium coaching since taking the place is not let in (assumption)', async () => {
    const { w, sess } = await seated();
    w.s.entitlement.revoke('c3', 'coach');
    expect(await w.g.door('c3', sess.id)).toEqual({ ok: false, reason: 'no_premium_coaching' });
  });

  it('IF a non-adult were ever on a list, the door marks them not-adult and takes voice away from the whole session', () => {
    // Not reachable through the service today (nobody under 18 or of unknown age can be seated). This is the rule the
    // door follows if that ever changes: it fails closed.
    const session = { id: 's', templateId: 't', coachUserId: 'coach' };
    const seats = [1, 2, 3].map((n) => ({ sessionId: 's', userId: `u${n}`, seat: n, source: 'crew' as const, attended: null, visits: null }));
    const names = { u1: 'A', u2: 'B', u3: null };
    const mixed = buildDoor({ session, role: 'coach', by: 'coach', seats, names, bands: { u1: 'adult', u2: 'minor', u3: 'unknown' }, coachBand: 'adult' });
    expect(mixed.adults).toEqual({ u1: true, u2: false, u3: false });
    expect(mixed.voiceAllowed).toBe(false);
    expect(mixed.invited.u3).toBe('');                         // no name on record: the board says "Athlete"
    expect(buildDoor({ session, role: 'coach', by: 'coach', seats, names, bands: {}, coachBand: 'adult' }).adults).toEqual({ u1: false, u2: false, u3: false });
    expect(buildDoor({ session, role: 'coach', by: 'coach', seats, names, bands: { u1: 'adult', u2: 'adult', u3: 'adult' }, coachBand: 'unknown' }).voiceAllowed).toBe(false);
    expect(buildDoor({ session, role: 'coach', by: 'coach', seats: [], names, bands: {}, coachBand: 'adult' }).voiceAllowed).toBe(false);
  });

  it('THE DOOR IS WHAT THE LIVE PAGES NEED: its list and its adults go straight into the coach\'s room, and only they are seated or asked', async () => {
    const { w, sess } = await seated();
    const r = await w.g.door('coach', sess.id);
    if (!r.ok) throw new Error(r.reason);
    const hub = new LoopbackHub({});
    const room = new CoachRoom({ template: SHORT_SESSION, mode: 'graded', bests: {}, invited: r.door.invited, adults: r.door.adults, port: hub.connect(COACH), now: () => hub.time });
    expect(room.canAskVideo).toBe(true);
    hub.connect('c1'); hub.connect('c9');                      // c9 holds no place
    hub.advance(100); room.tick();
    expect(room.view().tiles.map((t) => [t.athleteId, t.name, t.videoOffered])).toEqual([['c1', 'Client 1', true]]);
    expect(room.session).toBeInstanceOf(CoachSession);
  });
});

describe('the session\'s life, and attendance', () => {
  it('the coach starts it, ends it, and who came is written on their seat; nobody else can', async () => {
    const w = world();
    const crew = await crewWith(w, ['c1', 'c2']);
    const sess = await sessionFor(w, crew.id);
    await w.g.claim('c1', sess.id); await w.g.claim('c2', sess.id);
    expect(await w.g.goLive('c1', sess.id)).toEqual({ ok: false, reason: 'not_the_coach' });
    expect(await w.g.finish('coach', sess.id, [])).toEqual({ ok: false, reason: 'session_closed' });   // not live yet
    expect(await w.g.goLive('coach', sess.id)).toMatchObject({ ok: true, session: { status: 'live' } });
    expect(await w.g.door('c1', sess.id)).toMatchObject({ ok: true });                                  // the door is open while live
    expect(await w.g.finish('coach', sess.id, [{ userId: 'c1', attended: 'whole', visits: 7 }, { userId: 'c9', attended: 'whole', visits: 7 }])).toMatchObject({ ok: true, session: { status: 'ended' } });
    const seats = await w.s.seats.seats(sess.id);
    expect(seats.map((x) => [x.userId, x.attended, x.visits])).toEqual([['c1', 'whole', 7], ['c2', null, null]]);   // c2 did not come; c9 held no place
    expect(await w.g.door('coach', sess.id)).toEqual({ ok: false, reason: 'not_found' });
    expect((await w.s.seats.seatsOfUser('c1')).map((x) => x.sessionId)).toEqual([sess.id]);
  });
});

describe('interfaces only', () => {
  it('nothing in this folder touches a database, a route, the network or the device\'s storage', () => {
    const dir = join(process.cwd(), 'lib/group-sessions/seams');
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    expect(files.sort()).toEqual(['memory.ts', 'rules.ts', 'service.ts', 'types.ts']);
    for (const f of files) {
      const code = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/prisma|@\/lib\/db|NextResponse|next\/server|fetch\(|localStorage|sessionStorage|indexedDB|process\.env|\bsql\b/i);
    }
  });

  it('the service is written against the interfaces: it never names the in-memory stores', () => {
    const code = readFileSync('lib/group-sessions/seams/service.ts', 'utf8');
    expect(code).not.toMatch(/from '\.\/memory'/);
    expect(code).toContain("from './types'");
  });
});
