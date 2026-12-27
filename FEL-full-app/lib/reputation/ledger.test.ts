// quality pass 14: the reputation ledger. Maths, caps, farming resistance, the steps, the gentle drift and its floor.
import { describe, expect, it } from 'vitest';
import {
  REP_CITY_BEST_PLACES, REP_CITY_DAY_CAP, REP_DRIFT_AFTER_DAYS, REP_DRIFT_PER_DAY, REP_FIRST_TODAY_MULT, REP_MAX, REP_PLACE_DAY_CAP, REP_POINTS,
  REP_REPEAT_FALLOFF, REP_SEEN_MAX, REP_SOURCE_DAY_CAP, REP_SOURCES, REP_STREAK_DAYS, REP_TIERS, applyEvent, cityPoints, cityTier, dayOf,
  emptyRepState, floorFor, placeAway, placePoints, placeTier, progressToNext, settle, tierIndex, type RepEvent, type RepState,
} from './ledger';
import { REP_PLACES, REP_PLACE_IDS, TRAINING_MODES, placeById, placeForDistrict, placeForMode } from './places';
import { CITY_PLACES } from '@/lib/adventure/city/cityPlaces';

const COURTS = 'com.courts';
const D = 20_000;   // a day number
const game = (over: Partial<RepEvent> = {}): RepEvent => ({ kind: 'game', place: COURTS, won: false, ...over });
/** Play `events` on one day and return the state. */
const play = (s: RepState, day: number, events: RepEvent[]): RepState => events.reduce((acc, e) => applyEvent(acc, e, day).state, s);

describe('the steps', () => {
  it('are the five named steps, rising, starting at 0 and inside the meter', () => {
    expect(REP_TIERS.map((t) => t.name)).toEqual(['New here', 'Seen around', 'Regular', 'Known', 'Local legend']);
    expect(REP_TIERS[0].from).toBe(0);
    for (let i = 1; i < REP_TIERS.length; i++) expect(REP_TIERS[i].from).toBeGreaterThan(REP_TIERS[i - 1].from);
    expect(REP_TIERS[REP_TIERS.length - 1].from).toBeLessThan(REP_MAX);
  });
  it('tierIndex reads the step at and around every threshold', () => {
    expect(tierIndex(0)).toBe(0);
    REP_TIERS.forEach((t, i) => { expect(tierIndex(t.from)).toBe(i); if (i > 0) expect(tierIndex(t.from - 0.1)).toBe(i - 1); });
    expect(tierIndex(REP_MAX)).toBe(REP_TIERS.length - 1);
  });
  it('the way to the next step is one of three stages, and the top step has none', () => {
    const from = REP_TIERS[1].from, to = REP_TIERS[2].from;
    expect(progressToNext(from)).toEqual({ tier: 1, next: 2, stage: 'start' });
    expect(progressToNext(from + (to - from) * 0.5).stage).toBe('half');
    expect(progressToNext(to - 0.1).stage).toBe('close');
    expect(progressToNext(REP_MAX)).toEqual({ tier: REP_TIERS.length - 1, next: null, stage: 'top' });
  });
});

describe('what an event is worth', () => {
  it('the first game of the day at a place counts double; a win adds a little on top', () => {
    const lost = applyEvent(emptyRepState(), game(), D);
    expect(lost.parts).toEqual({ game: Math.min(REP_POINTS.game * REP_FIRST_TODAY_MULT, REP_SOURCE_DAY_CAP.game), fairPlay: Math.min(REP_POINTS.fairPlay * REP_FIRST_TODAY_MULT, REP_SOURCE_DAY_CAP.fairPlay) });
    const won = applyEvent(emptyRepState(), game({ won: true }), D);
    expect(won.parts.win).toBe(Math.min(REP_POINTS.win * REP_FIRST_TODAY_MULT, REP_SOURCE_DAY_CAP.win));
    expect(won.parts.fairPlay).toBeUndefined();
    expect(won.gained).toBeGreaterThan(0);
  });
  it('playing well adds more than playing badly, and never takes anything away', () => {
    const bad = applyEvent(emptyRepState(), game({ won: true, quality: 0.1 }), D).gained;
    const good = applyEvent(emptyRepState(), game({ won: true, quality: 0.95 }), D).gained;
    const none = applyEvent(emptyRepState(), game({ won: true }), D).gained;
    expect(good).toBeGreaterThan(bad);
    expect(bad).toBeGreaterThanOrEqual(none);
    // a nonsense quality is read as none, never as a minus
    expect(applyEvent(emptyRepState(), game({ won: true, quality: -5 }), D).gained).toBe(none);
    expect(applyEvent(emptyRepState(), game({ won: true, quality: Number.NaN }), D).gained).toBe(none);
  });
  it('a loss still counts as a game played, and a rematch counts as good sport', () => {
    const lost = applyEvent(emptyRepState(), game({ won: false }), D);
    expect(lost.gained).toBeGreaterThan(0);
    expect(applyEvent(emptyRepState(), game({ rematch: true }), D).parts.rematch).toBeGreaterThan(0);
  });
  it('training, an errand and a World Event each count, the World Event the most', () => {
    const one = (kind: RepEvent['kind'], place: string) => applyEvent(emptyRepState(), { kind, place }, D).gained;
    const training = one('training', 'dl.gym'), errand = one('errand', 'sts.home'), event = one('worldEvent', COURTS);
    expect(training).toBeGreaterThan(0); expect(errand).toBeGreaterThan(0);
    expect(event).toBeGreaterThan(training); expect(event).toBeGreaterThan(errand);
    expect(event).toBeGreaterThan(applyEvent(emptyRepState(), game({ won: true, quality: 1, rematch: true }), D).gained);
  });
  it('an unknown place counts nothing', () => {
    const g = applyEvent(emptyRepState(), game({ place: 'nowhere' }), D);
    expect(g.counted).toBe(false); expect(g.gained).toBe(0); expect(g.state.places).toEqual({});
  });
});

describe('it cannot go down for losing', () => {
  it('no event of any kind ever lowers a meter (a long seeded run of losses, bad games and repeats)', () => {
    let s = emptyRepState();
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 600; i++) {
      const place = REP_PLACE_IDS[Math.floor(rnd() * REP_PLACE_IDS.length)];
      const day = D + Math.floor(i / 20);   // 20 events a day, no day skipped: no time away
      const before = placePoints(s, place, day);
      const g = applyEvent(s, { kind: 'game', place, won: false, quality: rnd() * 0.2 }, day);
      expect(g.gained).toBeGreaterThanOrEqual(0);
      expect(placePoints(g.state, place, day)).toBeGreaterThanOrEqual(before);
      s = g.state;
    }
    for (const p of Object.values(s.places)) { expect(p.pts).toBeGreaterThanOrEqual(0); expect(p.pts).toBeLessThanOrEqual(REP_MAX); }
  });
});

describe('farming resistance', () => {
  it('the same thing again the same day is worth less each time, down to nothing', () => {
    let s = emptyRepState();
    const gains: number[] = [];
    for (let i = 0; i < 12; i++) { const g = applyEvent(s, game({ won: true }), D); gains.push(g.gained); s = g.state; }
    for (let i = 1; i < gains.length; i++) expect(gains[i]).toBeLessThanOrEqual(gains[i - 1]);
    expect(gains[gains.length - 1]).toBe(0);
    expect(REP_REPEAT_FALLOFF).toBeLessThan(1);
  });
  it('each source stops at its daily cap at a place', () => {
    let s = emptyRepState();
    for (let i = 0; i < 50; i++) s = applyEvent(s, game({ won: i % 2 === 0, quality: 1, rematch: true }), D).state;
    const p = s.places[COURTS];
    for (const src of REP_SOURCES) expect(p.got[src] ?? 0).toBeLessThanOrEqual(REP_SOURCE_DAY_CAP[src]);
    expect(p.total).toBeLessThanOrEqual(REP_PLACE_DAY_CAP);
  });
  it('a scripted grinder cannot pass the daily bound: every kind of event, at every place, thousands of times in one day', () => {
    let s = emptyRepState();
    let total = 0;
    const kinds: RepEvent['kind'][] = ['game', 'training', 'errand', 'worldEvent'];
    for (let i = 0; i < 4000; i++) {
      const e: RepEvent = { kind: kinds[i % 4], place: REP_PLACE_IDS[i % REP_PLACE_IDS.length], won: i % 3 === 0, quality: 1, rematch: true, id: `grind-${i}` };
      const g = applyEvent(s, e, D);
      total += g.gained; s = g.state;
    }
    expect(total).toBeLessThanOrEqual(REP_CITY_DAY_CAP + 1e-6);
    expect(s.cityTotal).toBeLessThanOrEqual(REP_CITY_DAY_CAP);
    for (const p of Object.values(s.places)) expect(p.total).toBeLessThanOrEqual(REP_PLACE_DAY_CAP);
    // and the bound is real: an honest day is under it too, but the grinder did hit it
    expect(total).toBeGreaterThan(REP_CITY_DAY_CAP - 1);
  });
  it('a grinder who never stops still cannot reach the top step at one place in under five days', () => {
    let s = emptyRepState();
    const top = REP_TIERS[REP_TIERS.length - 1].from;
    const daysNeeded = Math.ceil(top / REP_PLACE_DAY_CAP);
    expect(daysNeeded).toBeGreaterThanOrEqual(5);
    for (let d = 0; d < daysNeeded - 1; d++) for (let i = 0; i < 200; i++) s = applyEvent(s, { kind: i % 2 ? 'game' : 'worldEvent', place: COURTS, won: true, quality: 1, rematch: true }, D + d).state;
    expect(placeTier(s, COURTS, D + daysNeeded - 2)).toBeLessThan(REP_TIERS.length - 1);
  });
  it('one run counts once: the same id twice adds nothing the second time', () => {
    const a = applyEvent(emptyRepState(), game({ id: 'run:abc' }), D);
    const b = applyEvent(a.state, game({ id: 'run:abc' }), D);
    expect(a.counted).toBe(true); expect(b.counted).toBe(false); expect(b.gained).toBe(0);
    expect(b.state.places[COURTS].pts).toBe(a.state.places[COURTS].pts);
  });
  it('remembers a capped number of ids, and refuses an id too long to remember', () => {
    let s = emptyRepState();
    for (let i = 0; i < REP_SEEN_MAX + 30; i++) s = applyEvent(s, game({ id: `r${i}` }), D + i).state;
    expect(s.seen.length).toBe(REP_SEEN_MAX);
    expect(applyEvent(emptyRepState(), game({ id: 'x'.repeat(500) }), D).counted).toBe(false);
  });
  it('the meter stops at the top', () => {
    let s = emptyRepState();
    for (let d = 0; d < 60; d++) for (let i = 0; i < 30; i++) s = applyEvent(s, { kind: i % 2 ? 'game' : 'worldEvent', place: COURTS, won: true, quality: 1 }, D + d).state;
    expect(s.places[COURTS].pts).toBe(REP_MAX);
    expect(applyEvent(s, game({ won: true }), D + 60).state.places[COURTS].pts).toBe(REP_MAX);
  });
});

describe('showing up', () => {
  it('only the first event of the day at a place gets the bonus', () => {
    const first = applyEvent(emptyRepState(), { kind: 'errand', place: 'sts.home' }, D);
    const second = applyEvent(first.state, { kind: 'training', place: 'sts.home' }, D);
    expect(first.parts.errand).toBe(REP_POINTS.errand * REP_FIRST_TODAY_MULT);
    expect(second.parts.training).toBe(REP_POINTS.training);
  });
  it('days in a row add the streak part once at each step, and a missed day just starts the count again', () => {
    let s = emptyRepState();
    const paidOn: number[] = [];
    for (let d = 0; d < 31; d++) {
      const g = applyEvent(s, { kind: 'errand', place: 'xr.square' }, D + d);
      if (g.parts.streak) paidOn.push(d + 1);
      // a second event the same day never pays the streak again
      expect(applyEvent(g.state, { kind: 'errand', place: 'sts.home' }, D + d).parts.streak).toBeUndefined();
      s = g.state;
    }
    expect(paidOn).toEqual([...REP_STREAK_DAYS]);
    const before = placePoints(s, 'xr.square', D + 33);
    const back = applyEvent(s, { kind: 'errand', place: 'xr.square' }, D + 33);
    expect(back.state.streak.run).toBe(1);
    expect(back.state.places['xr.square'].pts).toBeGreaterThanOrEqual(before);   // nothing is taken for the missed days
  });
});

describe('time away', () => {
  /** A place raised to about `pts` by honest days, ending on day `end`. */
  const raised = (target: number): { s: RepState; end: number } => {
    let s = emptyRepState();
    let d = D;
    while ((s.places[COURTS]?.pts ?? 0) < target) { for (let i = 0; i < 40; i++) s = applyEvent(s, { kind: i % 2 ? 'game' : 'worldEvent', place: COURTS, won: true, quality: 1 }, d).state; d++; }
    return { s, end: d - 1 };
  };
  it('nothing moves for a week, then it drifts a little a day', () => {
    const { s, end } = raised(REP_TIERS[2].from + 5);
    const pts = s.places[COURTS].pts;
    expect(placePoints(s, COURTS, end + REP_DRIFT_AFTER_DAYS)).toBe(pts);
    expect(placePoints(s, COURTS, end + REP_DRIFT_AFTER_DAYS + 1)).toBeCloseTo(pts - REP_DRIFT_PER_DAY, 5);
    expect(placePoints(s, COURTS, end + REP_DRIFT_AFTER_DAYS + 3)).toBeCloseTo(pts - 3 * REP_DRIFT_PER_DAY, 5);
    expect(placeAway(s, COURTS, end + REP_DRIFT_AFTER_DAYS)).toBe(false);
    expect(placeAway(s, COURTS, end + REP_DRIFT_AFTER_DAYS + 1)).toBe(true);
  });
  it('never to zero in one step, and never below the floor of the step under the best one reached', () => {
    const { s, end } = raised(REP_TIERS[2].from + 1);   // a Regular
    expect(s.places[COURTS].peak).toBe(2);
    const floor = floorFor(2);
    expect(floor).toBe(REP_TIERS[1].from);              // "a Regular stays at least Seen around"
    expect(placePoints(s, COURTS, end + 5000)).toBe(floor);
    expect(placeTier(s, COURTS, end + 5000)).toBe(1);
    expect(floorFor(0)).toBe(0); expect(floorFor(1)).toBe(0); expect(floorFor(4)).toBe(REP_TIERS[3].from);
  });
  it('settling twice on the same day changes nothing, and settling day by day matches settling in one go', () => {
    const { s, end } = raised(REP_TIERS[3].from + 2);
    const late = end + 40;
    const once = settle(s, late);
    expect(settle(once, late)).toBe(once);
    let step = s;
    for (let d = end; d <= late; d++) step = settle(step, d);
    expect(step.places[COURTS].pts).toBeCloseTo(once.places[COURTS].pts, 5);
  });
  it('a single visit stops the drift, and the control case (no time away) does not drift at all', () => {
    const { s, end } = raised(REP_TIERS[2].from + 5);
    const control = placePoints(s, COURTS, end);
    expect(control).toBe(s.places[COURTS].pts);
    const day = end + REP_DRIFT_AFTER_DAYS + 4;
    const drifted = placePoints(s, COURTS, day);
    const visit = applyEvent(s, game(), day);
    expect(visit.state.places[COURTS].pts).toBeGreaterThan(drifted);
    expect(placePoints(visit.state, COURTS, day + REP_DRIFT_AFTER_DAYS)).toBe(visit.state.places[COURTS].pts);
  });
});

describe('the city-wide read', () => {
  it('is the average of the best three places, a place never visited counting 0', () => {
    let s = emptyRepState();
    s = play(s, D, [game({ won: true })]);
    const one = s.places[COURTS].pts;
    expect(cityPoints(s, D)).toBeCloseTo(one / REP_CITY_BEST_PLACES, 1);
    expect(cityTier(emptyRepState(), D)).toBe(0);
    expect(cityPoints(emptyRepState(), D)).toBe(0);
  });
});

describe('the places', () => {
  it('every place is one of the city own places, by id and by name, with its district', () => {
    for (const p of REP_PLACES) {
      if (p.id.startsWith('ven.')) continue;   // Venice draws its own places (citySportsLinks); checked in rivals.test.ts by name
      const city = CITY_PLACES.find((c) => c.id === p.id);
      expect(city, p.id).toBeTruthy();
      expect(city!.name.startsWith(p.name), `${p.id}: ${city!.name}`).toBe(true);
      expect(city!.district).toBe(p.district);
    }
  });
  it('a mode has at most one home, training modes are at the gym, and a district with errands has a place', () => {
    const modes = REP_PLACES.flatMap((p) => p.modes);
    expect(new Set(modes).size).toBe(modes.length);
    for (const m of TRAINING_MODES) expect(placeForMode(m)?.id).toBe('dl.gym');
    expect(placeForMode('hoops1v1')?.id).toBe(COURTS);
    expect(placeForMode('nope')).toBeUndefined();
    expect(placeForDistrict('stormside')?.id).toBe('sts.home');
    expect(placeForDistrict('crossroads')?.id).toBe('xr.square');
    expect(placeForDistrict('commons')?.id).toBe(COURTS);
    expect(placeForDistrict('atlantis')).toBeUndefined();
    expect(placeById('fh.clay')?.name).toBe('The Clay Courts');
  });
  it('dayOf is the UTC day as a whole number', () => {
    expect(dayOf(0)).toBe(0); expect(dayOf(86_399_999)).toBe(0); expect(dayOf(86_400_000)).toBe(1);
    expect(dayOf(Date.UTC(2026, 11, 23, 23, 59))).toBe(dayOf(Date.UTC(2026, 11, 23, 0, 0)));
  });
});
