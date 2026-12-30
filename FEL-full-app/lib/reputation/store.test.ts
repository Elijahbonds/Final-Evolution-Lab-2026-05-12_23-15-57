// quality pass 14: the device store and the feeds. Round trip, corruption = a fresh start, the size cap, switches-off inertness
// (the store is never touched), one run counts once, only accepted runs count, and the read API.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { REP_CITY_DAY_CAP, REP_SEEN_MAX, REP_TIERS, applyEvent, dayOf, emptyRepState } from './ledger';
import { REP_PLACE_IDS } from './places';
import { RIVAL_CAST, RIVAL_MEETS_TO_START, emptyRivalState, meetRival } from './rivals';
import { REP_STORE_KEY, REP_STORE_MAX_CHARS, REP_STORE_VERSION, browserStore, emptySaved, readSaved, writeSaved, type RepStorage } from './store';
import { recordCityErrand, recordRun, recordWorldEvent, subscribeReputation, type RunReport } from './feed';
import {
  currentRivals, districtReputationTier, placeReputationTier, reputationSnapshot, reputationTier, reputationTierName, rivalHeat,
} from './index';
import { REP_CARD, REP_REPUTATION, REP_RIVALRIES, reputationCardOn, reputationOn, rivalriesOn } from './switches';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

/** Turn switches on the way the feel panel does (an allowed user, an open page, an override); every other one stays at its 0. */
function switchesOn(...ids: Array<'rep.reputation' | 'rep.rivalries' | 'rep.card'>): void {
  resetFeelForTests(); setFeelUser(true); setFeelSession(null);
  for (const id of ['rep.reputation', 'rep.rivalries', 'rep.card']) setFeelOverride(id, ids.includes(id) ? 1 : 0);   // they ship 1 since 2026-12-30: what is not named is off
}
const switchesOff = (): void => switchesOn();

/** A store that counts every touch. */
function spyStore(seed?: string) {
  const data = new Map<string, string>();
  if (seed !== undefined) data.set(REP_STORE_KEY, seed);
  const calls = { get: 0, set: 0 };
  const store: RepStorage = {
    getItem: (k) => { calls.get++; return data.get(k) ?? null; },
    setItem: (k, v) => { calls.set++; data.set(k, v); },
  };
  return { store, calls, data };
}
const NOW = Date.UTC(2026, 11, 23, 12);
const DAY = 86_400_000;
const run = (over: Partial<RunReport> = {}): RunReport => ({ mode: 'hoops1v1', accepted: true, sessionId: 's1', won: true, score: 11, opponentScore: 9, quality: 0.8, ...over });

beforeEach(() => switchesOff());
afterEach(() => resetFeelForTests());

describe('the switches', () => {
  it('all ship on (owner, 2026-12-30: turn those switches on), and rivalries and the card need reputation', () => {
    resetFeelForTests();
    expect([REP_REPUTATION, REP_RIVALRIES, REP_CARD]).toEqual([1, 1, 1]);
    expect([reputationOn(), rivalriesOn(), reputationCardOn()]).toEqual([true, true, true]);
    switchesOn('rep.rivalries', 'rep.card');
    expect([reputationOn(), rivalriesOn(), reputationCardOn()]).toEqual([false, false, false]);
    switchesOn('rep.reputation');
    expect([reputationOn(), rivalriesOn(), reputationCardOn()]).toEqual([true, false, false]);
    switchesOn('rep.reputation', 'rep.rivalries', 'rep.card');
    expect([reputationOn(), rivalriesOn(), reputationCardOn()]).toEqual([true, true, true]);
  });
});

describe('switches off: the app exactly as before', () => {
  it('no feed and no getter ever touches the store, and every read is the empty read', () => {
    const { store, calls } = spyStore();
    const o = { store, now: () => NOW };
    expect(recordRun(run(), o)).toBeNull();
    expect(recordCityErrand('sts.laundromat', 'stormside', o)).toBeNull();
    expect(recordWorldEvent('com.courts', 'e1', o)).toBeNull();
    expect(reputationTier(o)).toBe(0);
    expect(reputationTierName(o)).toBe(REP_TIERS[0].name);
    expect(placeReputationTier('com.courts', o)).toBe(0);
    expect(districtReputationTier('commons', o)).toBe(0);
    expect(currentRivals(o)).toEqual([]);
    expect(rivalHeat('ace', o)).toBe(0);
    expect(reputationSnapshot(o).on).toBe(false);
    expect(reputationSnapshot()).toBe(reputationSnapshot());
    expect(calls).toEqual({ get: 0, set: 0 });
  });
  it('rivalries off: a run counts for the place and no rival record is made', () => {
    switchesOn('rep.reputation');
    const { store } = spyStore();
    const o = { store, now: () => NOW };
    for (let i = 0; i < 5; i++) expect(recordRun(run({ sessionId: `s${i}` }), o)?.rival).toBeNull();
    expect(readSaved(store).rivals).toEqual(emptyRivalState());
    expect(currentRivals(o)).toEqual([]);
    expect(placeReputationTier('com.courts', o)).toBeGreaterThanOrEqual(0);
    expect(readSaved(store).rep.places['com.courts'].pts).toBeGreaterThan(0);
  });
});

describe('the store', () => {
  it('is safe on the server: no window, no store, an empty read, nothing written', () => {
    expect(typeof window).toBe('undefined');
    expect(browserStore()).toBeNull();
    expect(readSaved()).toEqual(emptySaved());
    expect(writeSaved(emptySaved())).toBe(false);
    expect(readSaved(null)).toEqual(emptySaved());
  });
  it('round-trips a real state under one versioned key', () => {
    let rep = emptyRepState();
    let rivals = emptyRivalState();
    const d = dayOf(NOW);
    for (let i = 0; i < 9; i++) {
      rep = applyEvent(rep, { kind: i % 3 ? 'game' : 'training', place: REP_PLACE_IDS[i % 4], id: `r${i}`, won: i % 2 === 0, quality: 0.7 }, d + i).state;
      rivals = meetRival(rivals, { rivalId: RIVAL_CAST[i % 3].id, won: i % 2 === 0, score: 11, opponentScore: 9 }, d + i).state;
    }
    const { store, data } = spyStore();
    expect(writeSaved({ rep, rivals }, store)).toBe(true);
    expect([...data.keys()]).toEqual([REP_STORE_KEY]);
    expect(REP_STORE_KEY).toBe('fel.reputation.v1');
    expect(JSON.parse(data.get(REP_STORE_KEY)!).v).toBe(REP_STORE_VERSION);
    expect(readSaved(store)).toEqual({ rep, rivals });
    // a second device starts fresh: nothing follows the player
    expect(readSaved(spyStore().store)).toEqual(emptySaved());
  });
  it('a corrupt, foreign or wrong-version value is a fresh start, never a crash', () => {
    const bad = ['', 'not json', '{', 'null', '[]', '42', '"text"', '{"v":2,"rep":{}}', '{"v":1}', '{"v":1,"rep":7,"rivals":"x"}',
      '{"v":1,"rep":{"places":[],"seen":{},"streak":5},"rivals":{"rivals":[]}}', 'x'.repeat(REP_STORE_MAX_CHARS + 1)];
    for (const raw of bad) expect(readSaved(spyStore(raw).store), raw.slice(0, 30)).toEqual(emptySaved());
    const throws: RepStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    expect(readSaved(throws)).toEqual(emptySaved());
    expect(writeSaved(emptySaved(), throws)).toBe(false);
  });
  it('rebuilds field by field: unknown places and rivals are dropped, numbers are pulled into range, ids are capped', () => {
    const raw = JSON.stringify({
      v: 1,
      rep: {
        places: { 'com.courts': { pts: 9999, peak: 77, last: -4, settled: 'x', day: 1, n: { game: 3, evil: 9 }, got: { game: -2 }, total: Number.MAX_VALUE }, 'made.up': { pts: 50 }, 'fh.clay': 'nope' },
        cityDay: 'today', cityTotal: -1, streak: { last: 5, run: 1e12, paid: null },
        seen: [...Array.from({ length: 500 }, (_, i) => `id${i}`), 7, '', 'y'.repeat(4000)],
        extra: 'ignored',
      },
      rivals: { rivals: { ace: { wins: -3, losses: 2.6, met: 4, heat: 99, streak: 'x', lastDay: 3, lastResult: 'smashed', lastMargin: 'huge', live: 'yes', settled: 1, eased: true }, stranger: { wins: 1 } } },
      name: 'someone',
    });
    const s = readSaved(spyStore(raw).store);
    expect(Object.keys(s.rep.places)).toEqual(['com.courts']);
    expect(s.rep.places['com.courts']).toEqual({ pts: 100, peak: REP_TIERS.length - 1, last: 0, settled: 0, day: 1, n: { game: 3 }, got: {}, total: 100 });
    expect(s.rep.seen.length).toBe(REP_SEEN_MAX); expect(s.rep.seen[s.rep.seen.length - 1]).toBe('id499');
    expect(s.rep.cityDay).toBe(0); expect(s.rep.cityTotal).toBe(0); expect(s.rep.streak).toEqual({ last: 5, run: 100_000, paid: 0 });
    expect(Object.keys(s.rivals.rivals)).toEqual(['ace']);
    expect(s.rivals.rivals.ace).toMatchObject({ wins: 0, losses: 3, met: 4, heat: 5, streak: 0, lastResult: null, lastMargin: null, live: false, settled: false, eased: true });
    expect(JSON.stringify(s)).not.toContain('someone');
  });
  it('stays small: the fullest state it can hold is under the cap, and a value over the cap is not written', () => {
    switchesOn('rep.reputation', 'rep.rivalries');
    const { store, data } = spyStore();
    // a long, busy history: every mode, every day, long ids
    const modes = ['hoops1v1', 'hoops3v3', 'dunkduel', 'threePoint', 'karateVersus', 'mixedcombat', 'tennis', 'soccer', 'golf', 'skateboarding', 'baseball', 'snowboarding', 'velocityKart', 'dance', 'training'];
    for (let d = 0; d < 60; d++) {
      for (let i = 0; i < modes.length; i++) recordRun(run({ mode: modes[i], sessionId: `${'k'.repeat(80)}-${d}-${i}`, won: (d + i) % 2 === 0 }), { store, now: () => NOW + d * DAY });
      recordCityErrand('sts.laundromat', 'stormside', { store, now: () => NOW + d * DAY });
      recordCityErrand('xr.photobooth', 'crossroads', { store, now: () => NOW + d * DAY });
    }
    const raw = data.get(REP_STORE_KEY)!;
    expect(raw.length).toBeLessThan(REP_STORE_MAX_CHARS);
    expect(Object.keys(readSaved(store).rep.places).length).toBe(REP_PLACE_IDS.length);
    const huge = emptySaved();
    huge.rep.seen = Array.from({ length: 5000 }, (_, i) => `id-${i}-${'z'.repeat(40)}`);
    const other = spyStore();
    expect(writeSaved(huge, other.store)).toBe(false);
    expect(other.calls.set).toBe(0);
  });
});

describe('the feeds', () => {
  it('a run counts only when the server accepted it, with a session id, in a mode that has a home', () => {
    switchesOn('rep.reputation', 'rep.rivalries');
    const { store, calls } = spyStore();
    const o = { store, now: () => NOW };
    expect(recordRun(run({ accepted: false }), o)).toBeNull();
    expect(recordRun(run({ sessionId: null }), o)).toBeNull();
    expect(recordRun(run({ sessionId: '' }), o)).toBeNull();
    expect(recordRun(run({ mode: 'storyMode' }), o)).toBeNull();
    expect(calls.set).toBe(0);
    const out = recordRun(run(), o)!;
    expect(out.place.id).toBe('com.courts'); expect(out.gained).toBeGreaterThan(0);
    expect(calls.set).toBe(1);
  });
  it('one run counts once, for the place and for the rival', () => {
    switchesOn('rep.reputation', 'rep.rivalries');
    const { store, calls } = spyStore();
    const o = { store, now: () => NOW };
    recordRun(run(), o);
    const after = readSaved(store);
    expect(recordRun(run(), o)).toBeNull();
    expect(recordRun(run({ won: false, score: 1 }), o)).toBeNull();
    expect(readSaved(store)).toEqual(after);
    expect(after.rivals.rivals.ace.met).toBe(1);
    expect(calls.set).toBe(1);
  });
  it('a scripted grinder through the feeds cannot pass the daily bound either', () => {
    switchesOn('rep.reputation', 'rep.rivalries');
    const { store } = spyStore();
    const o = { store, now: () => NOW };
    const modes = ['hoops1v1', 'hoops3v3', 'dunkduel', 'tennis', 'soccer', 'golf', 'training', 'irl', 'dance', 'karateVersus'];
    let total = 0;
    for (let i = 0; i < 1500; i++) {
      total += recordRun(run({ mode: modes[i % modes.length], sessionId: `g${i}`, quality: 1 }), o)?.gained ?? 0;
      total += recordCityErrand(`errand${i}`, i % 2 ? 'stormside' : 'crossroads', o) ?? 0;
      total += recordWorldEvent(REP_PLACE_IDS[i % REP_PLACE_IDS.length], `we${i}`, o) ?? 0;
    }
    expect(total).toBeLessThanOrEqual(REP_CITY_DAY_CAP + 1e-6);
    expect(readSaved(store).rep.cityTotal).toBeLessThanOrEqual(REP_CITY_DAY_CAP);
    expect(reputationTier(o)).toBe(0);   // one day of grinding moves the city-wide step nowhere
  });
  it('training is a training session (no win, no rival); a real-player duel moves no city rivalry', () => {
    switchesOn('rep.reputation', 'rep.rivalries');
    const { store } = spyStore();
    const o = { store, now: () => NOW };
    const t = recordRun(run({ mode: 'training', sessionId: 't1' }), o)!;
    expect(t.place.id).toBe('dl.gym'); expect(t.rival).toBeNull();
    expect(readSaved(store).rep.places['dl.gym'].got).toEqual({ training: 3 });
    recordRun(run({ sessionId: 'arena1', versusPlayer: true }), o);
    expect(readSaved(store).rivals.rivals.ace).toBeUndefined();
    expect(readSaved(store).rep.places['com.courts'].pts).toBeGreaterThan(0);
  });
  it('an errand counts once per errand per day, at its district place', () => {
    switchesOn('rep.reputation');
    const { store } = spyStore();
    const o = { store, now: () => NOW };
    expect(recordCityErrand('sts.laundromat', 'stormside', o)).toBeGreaterThan(0);
    expect(recordCityErrand('sts.laundromat', 'stormside', o)).toBeNull();
    expect(recordCityErrand('sts.mailbox', 'stormside', o)).not.toBeNull();
    expect(recordCityErrand('sts.laundromat', 'stormside', { store, now: () => NOW + DAY })).toBeGreaterThan(0);
    expect(recordCityErrand('x', 'atlantis', o)).toBeNull();
    expect(Object.keys(readSaved(store).rep.places)).toEqual(['sts.home']);
  });
  it('the rival speaks once they are your rival, offers the rematch at their venue, and the record survives a reload', () => {
    switchesOn('rep.reputation', 'rep.rivalries');
    const { store } = spyStore();
    let last = null as ReturnType<typeof recordRun>;
    for (let i = 0; i < RIVAL_MEETS_TO_START; i++) {
      last = recordRun(run({ sessionId: `m${i}`, won: i % 2 === 0, score: i % 2 === 0 ? 11 : 9, opponentScore: 10 }), { store, now: () => NOW + i * DAY });
      if (i < RIVAL_MEETS_TO_START - 1) expect(last!.rival).toBeNull();
    }
    expect(last!.rival).toMatchObject({ id: 'ace', name: 'Ace', rematch: { label: 'Rematch at The Commons Courts', href: '/play/onevone' } });
    expect(last!.rival!.line.length).toBeGreaterThan(0);
    // "reload": everything below reads the store again
    const o = { store, now: () => NOW + 3 * DAY };
    const rivals = currentRivals(o);
    expect(rivals.map((r) => r.id)).toEqual(['ace']);
    expect(rivals[0]).toMatchObject({ venue: 'The Commons Courts', href: '/play/onevone', wins: 2, losses: 1, record: 'You 2, Ace 1' });
    expect(rivalHeat('ace', o)).toBe(rivals[0].heat);
    expect(rivalHeat('grit', o)).toBe(0);
  });
});

describe('the read API', () => {
  it('reads the city-wide step, a place and a district, and hears every change', () => {
    switchesOn('rep.reputation', 'rep.rivalries');
    const { store } = spyStore();
    let heard = 0;
    const stop = subscribeReputation(() => { heard++; });
    for (let d = 0; d < 12; d++) for (let i = 0; i < 6; i++) recordRun(run({ sessionId: `d${d}-${i}`, won: i % 2 === 0 }), { store, now: () => NOW + d * DAY });
    const o = { store, now: () => NOW + 11 * DAY };
    expect(heard).toBe(72);
    stop();
    recordRun(run({ sessionId: 'after-stop' }), o);
    expect(heard).toBe(72);
    const place = placeReputationTier('com.courts', o);
    expect(place).toBeGreaterThanOrEqual(2);
    expect(districtReputationTier('commons', o)).toBe(place);
    expect(districtReputationTier('harbor', o)).toBe(0);
    expect(placeReputationTier('fh.clay', o)).toBe(0);
    // one place cannot carry the city-wide step far: it is the average of the best three
    expect(reputationTier(o)).toBeLessThan(place);
    expect(reputationTierName(o)).toBe(REP_TIERS[reputationTier(o)].name);
    const snap = reputationSnapshot(o);
    expect(snap.on).toBe(true); expect(snap.view.places[0].id).toBe('com.courts');
    // a returning player after a long gap: the step holds at its floor and the place says it missed them
    const later = { store, now: () => NOW + 400 * DAY };
    expect(placeReputationTier('com.courts', later)).toBe(Math.max(0, place - 1));
    expect(reputationSnapshot(later).view.places[0].away).toBe(true);
  });
});
