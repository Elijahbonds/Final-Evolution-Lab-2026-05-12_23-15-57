/**
 * QUALITY PASS 15 (audit Phase 12, last third) — World Events, and reputation connected to the city's people. Headless: nothing
 * here has been seen. These pin the rules: the events start, progress and resolve under a scripted player; the people near cheer;
 * reputation rises through the ledger's caps and nothing else moves; a reload resumes; switches off means nothing at all.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CITY_EVENTS_KEY, CITY_WORLD_EVENTS, EVENTS_HELPED_MAX, EVENTS_MAX_CHARS, EVENTS_PER_DAY, EVENT_COPY, EVENT_DONE_S, EVENT_LEAVE_M, EVENT_NOTICE_M,
  EVENT_START_DWELL_S, EVENT_THANKS_S, WORLD_EVENTS, WORLD_EVENT_IDS, WorldEvents, allEventLines, cityEventsUi, cityWorldEventsOn, dayRoll, emptyEvents,
  eventOrder, eventThanksLine, offerFor, openCityEventsDevice, parseEvents, serializeEvents, setEventThanks, worldEventById,
  type EventsInput, type EventsNote, type EventsSaved, type EventsStore, type EventsWorld, type WorldEventDef,
} from './cityEvents';
import { mountCityEvents, type CityEventsMount } from './cityEventsView';
import {
  CITY_PEOPLE_REPUTATION, HYPE_TALK_SHARE, cityHypeNotice, cityPeopleReputationOn, cityReputationRead, connectCityLivingWorld, eventRepStep, livingWorldLine,
  rewardWorldEvent,
} from './cityRepLink';
import {
  CITY_PEOPLE_REACT_CAP, CITY_PEOPLE_REACT_COOLDOWN_S, CITY_PEOPLE_REACT_RADIUS_M, PlayerWatch, REP_NEUTRAL, chooseReaction, cityPeopleUi, cityReputationStep,
  setCityReputation, type ChoiceAsk, type ReactCfg, type SeatLike,
} from './cityReact';
import { HOOK_LINE_MAX, allLines, cheerLine, hookedLine, setCityLineHook } from './cityReactLines';
import { mountCityReact, type ReactLife } from './cityReactView';
import { DAY_PARTS, LIFE_STANDS, NPC_SCHEDULES, standSeats, type DayPart } from './cityLifePeople';
import { CITY_DOORS } from './cityDoors';
import { ERRAND_PLACES, ERRAND_RING_R } from './cityErrands';
import { CITY_RING_R, CITY_WALKUPS } from './cityLayout';
import { cityDoorsOn } from './cityUi';
import { standable, wrapCityWorld } from './cityWorld';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { HYPE_EVENTS } from '@/lib/hype/hype';
import { PEOPLE_LINES } from '@/lib/hype/lines';
import { placeReputationTier, reputationTier, REP_PLACES } from '@/lib/reputation';
import { REP_PLACE_DAY_CAP, REP_POINTS, REP_SOURCE_DAY_CAP, REP_TIERS, applyEvent, emptyRepState, type RepState } from '@/lib/reputation/ledger';
import { emptyRivalState } from '@/lib/reputation/rivals';
import { REP_STORE_KEY, readSaved, writeSaved, type RepStorage } from '@/lib/reputation/store';
import { BANNED_WORDING } from '@/lib/mirror-loop/wording';
import { EventPrompt, EventPromptView, HypePoster, HypePosterView } from '@/app/play/city/eventPrompt';

const MS = 86_400_000;
const DAY = 20_810;
const CFG: ReactCfg = { radius: CITY_PEOPLE_REACT_RADIUS_M, cap: CITY_PEOPLE_REACT_CAP, cooldown: CITY_PEOPLE_REACT_COOLDOWN_S, lines: true };

class SpyStore implements EventsStore, RepStorage {
  data = new Map<string, string>(); gets = 0; sets = 0;
  getItem(k: string): string | null { this.gets++; return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void { this.sets++; this.data.set(k, v); }
}
function switchesOn(...ids: string[]): void {
  resetFeelForTests(); allOff();
  for (const id of ids) setFeelOverride(id, 1);
}
/** These ship on since 2026-12-30 (the owner's pick); each test here says which it wants, so it starts from all of them off. */
const allOff = (): void => { setFeelUser(true); setFeelSession(null); for (const id of ['city.dressKit', 'city.dressAll', 'city.districtDressed', 'city.dressCrossroads', 'city.dressRooms', 'city.worldEvents', 'city.peopleReact', 'city.peopleRemember', 'city.peopleGreetLines']) setFeelOverride(id, 0); };
beforeEach(allOff);
afterEach(() => { resetFeelForTests(); setCityReputation(null); setCityLineHook(null); setEventThanks(null); cityEventsUi.set(null); cityPeopleUi.set(null); });

const world = (o: Partial<EventsWorld> = {}): EventsWorld => ({ day: DAY, part: 'evening', repStep: () => 4, ...o });
const at = (x: number, z: number, o: Partial<EventsInput> = {}): EventsInput => ({ ...world(), dt: 0.1, x, z, grounded: true, ...o });
/** Stand at (x, z) for `seconds`, collecting what happened. */
function stand(m: WorldEvents, x: number, z: number, seconds: number, o: Partial<EventsInput> = {}): EventsNote[] {
  const out: EventsNote[] = [];
  for (let t = 0; t < seconds - 1e-9; t += 0.1) out.push(...m.step(at(x, z, o)));
  return out;
}
/** A scripted player does one whole event on the machine: walk up, stop, do every step the way it asks. */
function play(m: WorldEvents, def: WorldEventDef, o: Partial<EventsInput> = {}): EventsNote[] {
  const out = stand(m, def.start[0], def.start[1], EVENT_START_DWELL_S + 0.2, o);
  for (const st of def.steps) {
    if (st.verb === 'jump') { out.push(...stand(m, st.at[0], st.at[1], 0.2, o)); out.push(...stand(m, st.at[0], st.at[1], 0.4, { ...o, grounded: false })); }
    else out.push(...stand(m, st.at[0], st.at[1], (st.seconds ?? 0) + 0.2, o));
  }
  return out;
}
/** A world where `id` is the one on offer: a day and a day part in which the schedule puts it first among what fits. */
function worldOffering(id: string, o: Partial<EventsWorld> = {}): EventsWorld {
  const def = worldEventById(id)!;
  for (let d = DAY; d < DAY + 400; d++) for (const part of def.parts) {
    const w = world({ day: d, part, ...o });
    if (offerFor(emptyEvents(d), w)?.id === id) return w;
  }
  throw new Error(`no day offers ${id}`);
}

describe('quality pass 15: the events as data', () => {
  it('four or more, heroic and mentor, each at a real place with real people near its last step', () => {
    expect(WORLD_EVENTS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(WORLD_EVENT_IDS).size).toBe(WORLD_EVENTS.length);
    expect(new Set(WORLD_EVENTS.map((e) => e.kind))).toEqual(new Set(['heroic', 'mentor']));
    const doors = new Set(LIFE_STANDS.map((s) => s.door));
    for (const e of WORLD_EVENTS) {
      expect(REP_PLACES.some((p) => p.id === e.place), `${e.id} place`).toBe(true);
      expect(doors.has(e.door), `${e.id} door`).toBe(true);
      expect(e.parts.length).toBeGreaterThan(0);
      for (const p of e.parts) expect(DAY_PARTS).toContain(p);
      expect(e.minStep).toBeGreaterThanOrEqual(0); expect(e.minStep).toBeLessThan(REP_TIERS.length);
      expect(e.steps.length).toBeGreaterThanOrEqual(2); expect(e.steps.length).toBeLessThanOrEqual(4);
      expect(e.thanks.length).toBeGreaterThanOrEqual(2);
      for (const st of e.steps) { expect(['go', 'stay', 'jump']).toContain(st.verb); expect(st.r).toBeGreaterThanOrEqual(2); if (st.verb === 'stay') expect(st.seconds).toBeGreaterThan(0); }
      // the people who cheer: someone on a stand of the event's door stands within the reach of the last step, in one of its day parts
      const last = e.steps[e.steps.length - 1];
      const seats = LIFE_STANDS.filter((s) => s.door === e.door).flatMap((s) => standSeats(s, s.max, false));
      const near = seats.filter((s) => Math.hypot(s.pos[0] - last.at[0], s.pos[2] - last.at[1]) <= CITY_PEOPLE_REACT_RADIUS_M - last.r);
      expect(near.length, `${e.id}: people near the last step`).toBeGreaterThan(0);
    }
    // a reputation step is a real condition for at least one, and at least one asks nothing
    expect(WORLD_EVENTS.some((e) => e.minStep > 0)).toBe(true);
    expect(WORLD_EVENTS.some((e) => e.minStep === 0)).toBe(true);
  });
  it('every spot can be stood on, and no marker sits inside a walk-up ring', () => {
    const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true));
    const city = wrapCityWorld(v, cityDoorsOn());
    const rings: Array<{ x: number; z: number; r: number }> = [
      ...CITY_WALKUPS.map((w) => ({ x: w.x, z: w.z, r: CITY_RING_R })), ...CITY_DOORS.map((d) => ({ x: d.ring[0], z: d.ring[1], r: CITY_RING_R })),
      ...ERRAND_PLACES.map((p) => ({ x: p.ring[0], z: p.ring[1], r: ERRAND_RING_R })),
    ];
    for (const e of WORLD_EVENTS) {
      const spots = [{ at: e.start, r: e.startR, what: 'start' }, ...e.steps.map((s, i) => ({ at: s.at, r: s.r, what: `step ${i}` }))];
      for (const s of spots) {
        expect(standable(city, s.at[0], s.at[1]), `${e.id} ${s.what} standable`).toBe(true);
        for (const q of rings) expect(Math.hypot(q.x - s.at[0], q.z - s.at[1]), `${e.id} ${s.what} clear of a ring`).toBeGreaterThan(q.r + s.r);
      }
      // a step is never so far that walking to it ends the event
      let from = e.start;
      for (const s of e.steps) { expect(Math.hypot(s.at[0] - from[0], s.at[1] - from[1])).toBeLessThan(EVENT_LEAVE_M / 2); from = s.at; }
    }
  });
});

describe('quality pass 15: the schedule comes from the day alone', () => {
  it('the same day gives the same order; days differ; every event has its day in front', () => {
    for (let d = DAY; d < DAY + 30; d++) { expect(eventOrder(d)).toEqual(eventOrder(d)); expect([...eventOrder(d)].sort()).toEqual([...WORLD_EVENT_IDS].sort()); }
    expect(new Set(Array.from({ length: 60 }, (_, i) => eventOrder(DAY + i).join(','))).size).toBeGreaterThan(4);
    for (const id of WORLD_EVENT_IDS) expect(Array.from({ length: 60 }, (_, i) => eventOrder(DAY + i)[0])).toContain(id);
    expect(dayRoll(DAY, 'lanterns')).toBe(dayRoll(DAY, 'lanterns'));
    for (let d = 0; d < 50; d++) { const r = dayRoll(DAY + d, 'lanterns'); expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThan(1); }
  });
  it('one on offer at a time, only in its day parts, only where the place knows you well enough', () => {
    for (let d = DAY; d < DAY + 40; d++) for (const part of DAY_PARTS) {
      const offer = offerFor(emptyEvents(d), world({ day: d, part }));
      if (offer) expect(offer.parts).toContain(part);
      const newHere = offerFor(emptyEvents(d), world({ day: d, part, repStep: () => 0 }));
      if (newHere) expect(newHere.minStep).toBe(0);
    }
    // the tournament needs "Seen around" at the Commons Courts: never offered to someone new there, offered once they are known
    const w = worldOffering('tourney-setup');
    expect(offerFor(emptyEvents(w.day), { ...w, repStep: () => 0 })?.id).not.toBe('tourney-setup');
    expect(offerFor(emptyEvents(w.day), { ...w, repStep: (p) => (p === 'com.courts' ? 1 : 0) })?.id).toBe('tourney-setup');
    // a step source that throws or hands back nonsense reads as new, never a crash
    expect(() => offerFor(emptyEvents(w.day), { ...w, repStep: () => { throw new Error('x'); } })).not.toThrow();
    expect(offerFor(emptyEvents(w.day), { ...w, repStep: () => NaN })?.id).not.toBe('tourney-setup');
    // nothing is offered while one is running
    expect(offerFor({ ...emptyEvents(w.day), active: { id: 'lanterns', step: 0 } }, w)).toBeNull();
  });
  it('never more than the day\'s cap, and a finished or passed event is not offered again that day', () => {
    expect(EVENTS_PER_DAY).toBeLessThan(WORLD_EVENTS.length);
    const full: EventsSaved = { ...emptyEvents(DAY), done: WORLD_EVENT_IDS.slice(0, EVENTS_PER_DAY) };
    for (const part of DAY_PARTS) expect(offerFor(full, world({ part }))).toBeNull();
    const first = offerFor(emptyEvents(DAY), world())!;
    expect(offerFor({ ...emptyEvents(DAY), done: [first.id] }, world())?.id).not.toBe(first.id);
    expect(offerFor({ ...emptyEvents(DAY), passed: [first.id] }, world())?.id).not.toBe(first.id);
    // yesterday's lists are yesterday's
    expect(offerFor(full, world({ day: DAY + 1 }))).not.toBeNull();
  });
});

describe('quality pass 15: a scripted player starts, progresses and resolves every event', () => {
  for (const def of WORLD_EVENTS) {
    it(`${def.id} (${def.kind}): offered, started by stopping at its marker, each step in order, resolved`, () => {
      const w = worldOffering(def.id);
      const m = new WorldEvents(emptyEvents(w.day));
      const v0 = m.view(w);
      expect([v0.phase, v0.def?.id, v0.text]).toEqual(['offer', def.id, def.offer]);
      expect(v0.target).toEqual({ x: def.start[0], z: def.start[1], r: def.startR });
      // walking through the marker without stopping starts nothing
      expect(m.step(at(def.start[0], def.start[1], w))).toEqual([]);
      expect(m.step(at(def.start[0] + 30, def.start[1], w))).toEqual([]);
      expect(m.view(w).phase).toBe('offer');
      const notes = play(m, def, w);
      expect(notes.map((n) => n.type)).toEqual(['started', ...def.steps.slice(1).map(() => 'step'), 'resolved']);
      expect(notes.filter((n) => n.type === 'step').map((n) => (n as { step: number }).step)).toEqual(def.steps.slice(1).map((_, i) => i + 1));
      const v1 = m.view(w);
      expect([v1.phase, v1.text, v1.target]).toEqual(['done', def.done, null]);
      expect(m.state().done).toEqual([def.id]); expect(m.state().active).toBeNull(); expect(m.helped(def.id)).toBe(1);
      // the done line clears by itself, and the same event is not offered again today
      stand(m, def.start[0] + 200, def.start[1], EVENT_DONE_S + 0.5, w);
      expect(m.view(w).def?.id).not.toBe(def.id);
    });
  }
  it('each step asks for what it says: a stay needs the time, a jump needs the air, the wrong spot does nothing', () => {
    const coach = worldEventById('dunk-coach')!, w = worldOffering('dunk-coach');
    const m = new WorldEvents(emptyEvents(w.day));
    stand(m, coach.start[0], coach.start[1], 1, w);
    expect(m.view(w).phase).toBe('active'); expect(m.view(w).text).toBe(coach.steps[0].prompt);
    // standing at step 3's spot does not skip step 1
    expect(stand(m, coach.steps[2].at[0], coach.steps[2].at[1], 6, w)).toEqual([]);
    expect(stand(m, coach.steps[0].at[0], coach.steps[0].at[1], 0.1, w).map((n) => n.type)).toEqual(['step']);
    // the jump: standing there is not a jump
    expect(stand(m, coach.steps[1].at[0], coach.steps[1].at[1], 5, w)).toEqual([]);
    expect(stand(m, coach.steps[1].at[0], coach.steps[1].at[1], 0.4, { ...w, grounded: false }).map((n) => n.type)).toEqual(['step']);
    // the stay: half the time is half the bar, stepping out pauses it, the full time finishes
    const st = coach.steps[2];
    expect(stand(m, st.at[0], st.at[1], st.seconds! / 2, w)).toEqual([]);
    expect(m.view(w).hold).toBeGreaterThan(0.35); expect(m.view(w).hold).toBeLessThan(0.65);
    expect(stand(m, st.at[0] + 20, st.at[1], 3, w)).toEqual([]);
    expect(stand(m, st.at[0], st.at[1], st.seconds! / 2 + 0.2, w).map((n) => n.type)).toEqual(['resolved']);
  });
  it('THREE in one day, one after another, then the day is full', () => {
    // find a day and a walk through its parts that lets three be done
    let did: string[] = [];
    for (let d = DAY; d < DAY + 60 && did.length < EVENTS_PER_DAY; d++) {
      const m = new WorldEvents(emptyEvents(d)); did = [];
      for (const part of DAY_PARTS) for (let k = 0; k < WORLD_EVENTS.length; k++) {
        const w = world({ day: d, part });
        const offer = m.view(w).phase === 'offer' ? m.view(w).def : offerFor(m.state(), w);
        if (!offer) break;
        if (play(m, offer, w).some((n) => n.type === 'resolved')) did.push(offer.id);
        stand(m, 0, 0, EVENT_DONE_S + 0.5, { ...w, part });
      }
      if (did.length >= EVENTS_PER_DAY) { expect(m.state().done).toEqual(did); for (const part of DAY_PARTS) expect(offerFor(m.state(), world({ day: d, part }))).toBeNull(); }
    }
    expect(did.length).toBe(EVENTS_PER_DAY);
    expect(new Set(did).size).toBe(EVENTS_PER_DAY);
  });
  it('GENTLE: walking away ends it quietly, it is not offered again today, and tomorrow it can come back', () => {
    const def = worldEventById('runaway-ball')!, w = worldOffering('runaway-ball');
    const m = new WorldEvents(emptyEvents(w.day));
    stand(m, def.start[0], def.start[1], 1, w);
    const notes = stand(m, def.steps[0].at[0] + EVENT_LEAVE_M + 5, def.steps[0].at[1], 0.2, w);
    expect(notes).toEqual([{ type: 'left', id: def.id }]);
    expect([m.view(w).phase, m.view(w).text]).toEqual(['quiet', def.quiet]);
    expect(m.state().passed).toEqual([def.id]); expect(m.state().done).toEqual([]); expect(m.helped(def.id)).toBe(0);
    stand(m, 0, 0, EVENT_DONE_S + 0.5, w);
    expect(m.view(w).def?.id).not.toBe(def.id);
    expect(m.step(at(0, 0, { ...w, day: w.day + 1 }))).toEqual([]);
    expect(m.state()).toEqual({ ...emptyEvents(w.day + 1), helped: {} });
    // left running overnight: it ended quietly while you were away
    const n = new WorldEvents({ ...emptyEvents(w.day), active: { id: def.id, step: 1 } });
    expect(n.step(at(0, 0, { ...w, day: w.day + 1 }))).toEqual([{ type: 'expired', id: def.id }]);
    expect(n.state().active).toBeNull();
    // and a bad input moves nothing
    expect(new WorldEvents().step(at(NaN, 0))).toEqual([]);
  });
  it('someone you helped before asks differently the next time', () => {
    const def = worldEventById('dunk-coach')!, w = worldOffering('dunk-coach');
    const m = new WorldEvents({ ...emptyEvents(w.day - 1), helped: { 'dunk-coach': 2 } });
    m.step(at(0, 0, w));
    expect(m.view(w).text).toBe(def.offerAgain);
    expect(def.offerAgain).not.toBe(def.offer);
  });
});

describe('quality pass 15: kept on this device', () => {
  it('round-trips, and a reload in the middle of an event resumes at the same step', () => {
    const def = worldEventById('lanterns')!, w = worldOffering('lanterns');
    const store = new SpyStore(), dev = openCityEventsDevice(store);
    const m = new WorldEvents(dev.read());
    stand(m, def.start[0], def.start[1], 1, w);
    stand(m, def.steps[0].at[0], def.steps[0].at[1], 0.2, w);
    expect(m.state().active).toEqual({ id: 'lanterns', step: 1 });
    expect(dev.write(m.state())).toBe(true);
    // the reload: a new machine from the same storage
    const again = new WorldEvents(openCityEventsDevice(store).read());
    expect(again.state()).toEqual(m.state());
    const v = again.view(w);
    expect([v.phase, v.def?.id, v.step, v.text]).toEqual(['active', 'lanterns', 1, def.steps[1].prompt]);
    const rest: EventsNote[] = [];
    for (const st of def.steps.slice(1)) rest.push(...stand(again, st.at[0], st.at[1], (st.seconds ?? 0) + 0.2, w));
    expect(rest.map((n) => n.type)).toEqual(['step', 'resolved']);
    expect(parseEvents(serializeEvents(again.state()))).toEqual(again.state());
  });
  it('corrupt, another version, oversized or a bad shape: a fresh start, never a throw', () => {
    const fresh = emptyEvents();
    for (const raw of [null, undefined, '', 'not json', '[]', 'null', '{"v":2,"day":5}', '{"v":1}', '{"v":1,"day":-1}', '{"v":1,"day":1.5}', `{"v":1,"day":5,"pad":"${'x'.repeat(EVENTS_MAX_CHARS)}"}`]) expect(parseEvents(raw), String(raw).slice(0, 30)).toEqual(fresh);
    // bad rows are dropped, good ones kept
    const mixed = parseEvents(JSON.stringify({ v: 1, day: 9, done: ['lanterns', 'nope', 7], passed: ['lanterns', 'dunk-coach'], active: { id: 'runaway-ball', step: 99 }, helped: { lanterns: 3, nope: 4, 'dunk-coach': -1, 'runaway-ball': 1e9 } }));
    expect(mixed).toEqual({ day: 9, done: ['lanterns'], passed: ['dunk-coach'], active: null, helped: { lanterns: 3 } });
    expect(parseEvents(JSON.stringify({ v: 1, day: 9, active: { id: 'lanterns', step: 2 } })).active).toEqual({ id: 'lanterns', step: 2 });
    expect(parseEvents(JSON.stringify({ v: 1, day: 9, done: ['lanterns'], active: { id: 'lanterns', step: 1 } })).active).toBeNull();
  });
  it('capped: the biggest state there can be is far under the limit', () => {
    const big: EventsSaved = { day: 9_999_999, done: [...WORLD_EVENT_IDS], passed: [...WORLD_EVENT_IDS], active: { id: WORLD_EVENT_IDS[0], step: 2 }, helped: Object.fromEntries(WORLD_EVENT_IDS.map((id) => [id, EVENTS_HELPED_MAX])) };
    expect(serializeEvents(big).length).toBeLessThan(EVENTS_MAX_CHARS / 2);
    const m = new WorldEvents({ ...emptyEvents(DAY), helped: { lanterns: EVENTS_HELPED_MAX } });
    play(m, worldEventById('lanterns')!, worldOffering('lanterns'));
    expect(m.helped('lanterns')).toBeLessThanOrEqual(EVENTS_HELPED_MAX);
  });
  it('a storage that throws, or none at all (the server): nothing is kept and nothing breaks', () => {
    const angry: EventsStore = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } };
    expect(openCityEventsDevice(angry).read()).toEqual(emptyEvents());
    expect(openCityEventsDevice(angry).write(emptyEvents(3))).toBe(false);
    expect(openCityEventsDevice(null).read()).toEqual(emptyEvents());
    expect(openCityEventsDevice(null).write(emptyEvents(3))).toBe(false);
    expect(typeof window).toBe('undefined');
    expect(() => openCityEventsDevice().read()).not.toThrow();   // no window here: the default is no storage
  });
});

// ── the view: the machine on a player, the reward, the people ──────────────────────────────────────────────────────────────

const stands = (ids: string[]): ReactLife & { stirs: Array<[string, number, string]> } => {
  const seats: SeatLike[] = LIFE_STANDS.filter((s) => ids.includes(s.id)).flatMap((st) => standSeats(st, st.max, false).map((s, i) => ({ stand: st.id, i, pos: s.pos, yaw: s.yaw, posture: s.posture })));
  const stirs: Array<[string, number, string]> = [];
  return { stirs, seats: () => seats, poseSeat: () => {}, stirSeat: (s, i, k) => { stirs.push([s, i, k]); }, stats: () => ({ part: 'evening' as const }) };
};
interface Rig { player: { pos: { x: number; z: number }; vel: { x: number; z: number }; facingYaw: number; grounded: boolean }; mounts: Array<{ frame(dt: number): void }>; frame(seconds: number): void; go(x: number, z: number, seconds: number, grounded?: boolean): void }
/** A player and whatever is mounted on them (pushed onto `mounts`), run at 30 frames a second. */
function rig(): Rig {
  const player = { pos: { x: 0, z: 0 }, vel: { x: 0, z: 0 }, facingYaw: 0, grounded: true };
  const mounts: Rig['mounts'] = [];
  const frame = (seconds: number): void => { for (let t = 0; t < seconds - 1e-9; t += 1 / 30) for (const m of mounts) m.frame(1 / 30); };
  return { player, mounts, frame, go(x, z, seconds, grounded = true) { player.pos.x = x; player.pos.z = z; player.grounded = grounded; frame(seconds); } };
}
/** The scripted player on the mounted view: the same walk as `play`, in frames. */
function playOn(r: Rig, def: WorldEventDef): void {
  r.go(def.start[0], def.start[1], EVENT_START_DWELL_S + 0.4);
  for (const st of def.steps) {
    if (st.verb === 'jump') { r.go(st.at[0], st.at[1], 0.3); r.go(st.at[0], st.at[1], 0.5, false); r.go(st.at[0], st.at[1], 0.2); }
    else r.go(st.at[0], st.at[1], (st.seconds ?? 0) + 0.4);
  }
}

describe('quality pass 15: the view (city.worldEvents)', () => {
  it('SWITCHES OFF: nothing mounts, nothing is connected, the storage is never touched, the page draws nothing', () => {
    expect([CITY_WORLD_EVENTS, CITY_PEOPLE_REPUTATION]).toEqual([1, 1]);
    switchesOn(); setFeelOverride('rep.reputation', 0);   // it ships 1 since 2026-12-30 (docs/SWITCH-ON.md)
    expect([cityWorldEventsOn(), cityPeopleReputationOn()]).toEqual([false, false]);
    const store = new SpyStore();
    expect(mountCityEvents(null, null, { tier: 'desktop', player: { pos: { x: 0, z: 0 } }, store })).toBeNull();
    const rep = new SpyStore();
    writeSaved({ rep: knownAt('com.courts', 60), rivals: emptyRivalState() }, rep); rep.sets = 0; rep.gets = 0;
    const undo = connectCityLivingWorld({ store: rep, now: () => DAY * MS });
    expect(cityReputationStep('com.courts')).toBe(REP_NEUTRAL);
    expect(hookedLine({ kind: 'cheer', door: 'com.courts', roll: 0.1 })).toBeNull();
    expect(eventRepStep('com.courts', { store: rep, now: () => DAY * MS })).toBe(0);
    expect(rewardWorldEvent('com.courts', 'x:1', { store: rep, now: () => DAY * MS })).toBeNull();
    expect(cityHypeNotice('commons', { store: rep, now: () => DAY * MS })).toEqual([]);
    undo();
    expect([store.gets, store.sets, rep.gets, rep.sets]).toEqual([0, 0, 0, 0]);
    expect(cityEventsUi.getSnapshot()).toBeNull();
    expect(renderToStaticMarkup(h(EventPrompt, { on: true }))).toBe('');
    expect(renderToStaticMarkup(h(HypePoster, { on: true, district: 'commons' }))).toBe('');
    // the mode mounts it in one line beside pass 13's, and undoes the connection when the city closes
    const mode = readFileSync('lib/babylon/modes/CityMode.ts', 'utf8');
    expect(mode).toMatch(/const unlinkLiving = connectCityLivingWorld\(\);/);
    expect(mode).toMatch(/const events = mountCityEvents\(ctx\.scene, view\.root, \{[^}]*react,/);
    expect(mode).toMatch(/events\?\.frame\(dt\);/);
    expect(mode).toMatch(/events\?\.dispose\(\); unlinkLiving\(\);/);
    expect(readFileSync('app/play/city/stage.tsx', 'utf8')).toMatch(/<EventPrompt on=\{phase === 'playing' && !mapOpen\} \/><HypePoster /);
  });
});

/** A ledger where one place has `pts` points (for the tier reads). */
function knownAt(place: string, pts: number, day = DAY): RepState {
  const s = emptyRepState();
  s.places[place] = { pts, peak: REP_TIERS.reduce((best, t, i) => (pts >= t.from ? i : best), 0), last: day, settled: day, day, n: {}, got: {}, total: 0 };
  return s;
}

describe('quality pass 15: the mounted view, driven by a scripted player', () => {
  /** A day (as a Date at local noon) and a day part in which `id` is the one on offer to someone new. */
  function dateOffering(id: string): { date: Date; part: DayPart; day: number } {
    const def = worldEventById(id)!;
    for (let i = 0; i < 400; i++) {
      const date = new Date(2026, 11, 1 + i, 12);
      const day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / MS);
      for (const part of def.parts) if (offerFor(emptyEvents(day), { day, part, repStep: () => 4 })?.id === id) return { date, part, day };
    }
    throw new Error(`no date offers ${id}`);
  }
  const mount = (id: string, o: { store?: SpyStore; reward?: (place: string, eventId: string) => number | null; react?: { note(act: 'helped', door?: string | null): void } | null; player: Rig['player'] }) => {
    const d = dateOffering(id);
    return { d, view: mountCityEvents(null, null, { tier: 'desktop', player: o.player, on: true, store: o.store ?? new SpyStore(), today: () => d.date, part: () => d.part, repStep: () => 4, reward: o.reward ?? (() => null), react: o.react ?? null })! };
  };

  it('every event runs from offer to done; the prompt follows; the reward is asked once with a once-a-day id', () => {
    for (const def of WORLD_EVENTS) {
      const store = new SpyStore(), rewards: Array<[string, string]> = [], helped: Array<string | null | undefined> = [];
      const r = rig();
      const { d, view } = mount(def.id, { store, player: r.player, reward: (p, id) => { rewards.push([p, id]); return 6; }, react: { note: (_a, door) => { helped.push(door); } } });
      r.mounts.push(view);
      const go = r.go;
      // far away: an offer exists but the page says nothing yet
      go(def.start[0] + EVENT_NOTICE_M + 20, def.start[1], 0.3);
      expect(view.stats().view.phase).toBe('offer'); expect(cityEventsUi.getSnapshot()).toBeNull();
      // near: the prompt, with how far it is
      go(def.start[0] + 20, def.start[1], 0.3);
      expect(cityEventsUi.getSnapshot()).toMatchObject({ id: def.id, phase: 'offer', kind: def.kind, text: def.offer, meters: 20 });
      expect(store.sets).toBe(0);   // looking at an offer writes nothing
      playOn(r, def);
      expect(view.stats().view.phase).toBe('done');
      expect(cityEventsUi.getSnapshot()).toMatchObject({ id: def.id, phase: 'done', text: def.done, meters: null });
      expect(rewards).toEqual([[def.place, `${def.id}:${d.day}`]]);
      expect(helped).toEqual([null]);
      expect(view.stats().rewards).toEqual([{ place: def.place, id: def.id, gained: 6 }]);
      expect(store.sets).toBe(def.steps.length + 1);   // started, each further step, finished
      expect(parseEvents(store.data.get(CITY_EVENTS_KEY)).done).toEqual([def.id]);
      // standing there longer never rewards twice
      r.frame(EVENT_DONE_S + 2);
      expect(rewards.length).toBe(1);
      view.dispose();
      expect(cityEventsUi.getSnapshot()).toBeNull();
    }
  });

  it('a RELOAD mid-event: the next mount resumes at the same step and finishes', () => {
    const def = worldEventById('tourney-setup')!, store = new SpyStore();
    const r = rig();
    const a = mount(def.id, { store, player: r.player });
    r.mounts.push(a.view);
    r.go(def.start[0], def.start[1], 1);
    r.go(def.steps[0].at[0], def.steps[0].at[1], 0.4);
    expect(a.view.stats().view).toMatchObject({ phase: 'active', step: 1 });
    a.view.dispose();
    r.mounts.length = 0;
    const rewards: string[] = [];
    const b = mount(def.id, { store, player: r.player, reward: (_p, id) => { rewards.push(id); return 6; } });
    r.mounts.push(b.view);
    r.go(def.steps[1].at[0] - 10, def.steps[1].at[1], 0.3);
    expect(b.view.stats().view).toMatchObject({ phase: 'active', step: 1, text: def.steps[1].prompt });
    expect(cityEventsUi.getSnapshot()).toMatchObject({ id: def.id, phase: 'active', step: 1, steps: def.steps.length, meters: 10 });
    r.go(def.steps[1].at[0], def.steps[1].at[1], 0.4);
    r.go(def.steps[2].at[0], def.steps[2].at[1], def.steps[2].seconds! + 0.4);
    expect(b.view.stats().view.phase).toBe('done');
    expect(rewards.length).toBe(1);
    b.view.dispose();
  });

  it('inside a room the prompt is put away and nothing moves on', () => {
    const def = worldEventById('runaway-ball')!;
    const r = rig();
    let inside = true;
    const d = dateOffering(def.id);
    const view = mountCityEvents(null, null, { tier: 'mobile', player: r.player, on: true, store: new SpyStore(), today: () => d.date, part: () => d.part, repStep: () => 0, reward: () => null, inRoom: () => inside })!;
    r.mounts.push(view);
    r.go(def.start[0], def.start[1], 2);
    expect(cityEventsUi.getSnapshot()).toBeNull(); expect(view.stats().view.phase).toBe('offer');
    inside = false; r.frame(1);
    expect(view.stats().view.phase).toBe('active');
    view.dispose();
  });

  it('PEOPLE REACT ON RESOLVE: the ones near cheer, strangers too, and their line is the event\'s thank-you', () => {
    for (const def of WORLD_EVENTS) {
      switchesOn('city.worldEvents', 'city.peopleReact', 'city.peopleGreetLines');
      const undo = connectCityLivingWorld({ store: null });
      const life = stands(LIFE_STANDS.filter((s) => s.door === def.door).map((s) => s.id));
      const r = rig();
      const react = mountCityReact(null, { tier: 'desktop', life, player: r.player, cfg: CFG, remember: false, store: null, arrived: null, riding: () => false, seed: 15 })!;
      const { view } = mount(def.id, { player: r.player, react });
      r.mounts.push(view, react);
      r.go(def.start[0], def.start[1], 0.1);
      const before = life.stirs.length;
      playOn(r, def);
      expect(view.stats().view.phase, def.id).toBe('done');
      r.frame(1.5);
      const cheering = react.stats().active.filter((a) => a.kind === 'cheer');
      expect(cheering.length, `${def.id}: someone cheers`).toBeGreaterThan(0);
      expect(life.stirs.length, `${def.id}: the crowd clip`).toBeGreaterThan(before);
      // the line over them is one of this event's thank-yous (pass 13's chip, through the hook)
      const said = [cityPeopleUi.getSnapshot()?.text, react.stats().line?.replace(/^[^:]*: /, '')].filter((x): x is string => !!x);
      expect(said.some((l) => def.thanks.includes(l)), `${def.id}: ${said.join(' | ')}`).toBe(true);
      // the thanks pass: later the bank speaks again
      r.frame(EVENT_THANKS_S + 1);
      expect(eventThanksLine(def.door, 0.2)).toBeNull();
      view.dispose(); react.dispose(); undo();
    }
  });

  it('with pass 13 off (no reactor) an event still resolves: nobody is told, nothing breaks', () => {
    const def = worldEventById('lanterns')!;
    const r = rig();
    const { view } = mount(def.id, { player: r.player, react: null });
    r.mounts.push(view);
    playOn(r, def);
    expect(view.stats().view.phase).toBe('done');
    view.dispose();
  });
});

describe('quality pass 15: the reward is reputation, through the ledger and its caps', () => {
  const opts = (store: SpyStore, day = DAY) => ({ store, now: () => day * MS });
  it('rep.reputation off: a finished event counts nothing and the store is not touched', () => {
    switchesOn('city.worldEvents'); setFeelOverride('rep.reputation', 0);
    const store = new SpyStore();
    expect(rewardWorldEvent('com.courts', `lanterns:${DAY}`, opts(store))).toBeNull();
    expect([store.gets, store.sets]).toEqual([0, 0]);
  });
  it('on: the place gains, once per event a day, never past the source cap or the place cap, and nothing else in the store moves', () => {
    switchesOn('city.worldEvents', 'rep.reputation');
    const store = new SpyStore();
    const first = rewardWorldEvent('com.courts', `lanterns:${DAY}`, opts(store))!;
    expect(first).toBeGreaterThanOrEqual(REP_POINTS.worldEvent);
    expect(rewardWorldEvent('com.courts', `lanterns:${DAY}`, opts(store))).toBeNull();   // the same event the same day: once
    expect(rewardWorldEvent('nowhere', `lanterns:${DAY}`, opts(store))).toBeNull();
    expect(rewardWorldEvent('com.courts', '', opts(store))).toBeNull();
    // a grinder with made-up ids cannot pass the caps
    let total = first;
    for (let i = 0; i < 200; i++) total += rewardWorldEvent('com.courts', `grind-${i}:${DAY}`, opts(store)) ?? 0;
    expect(total).toBeLessThanOrEqual(REP_SOURCE_DAY_CAP.worldEvent);
    const saved = readSaved(store);
    expect(saved.rep.places['com.courts'].total).toBeLessThanOrEqual(REP_PLACE_DAY_CAP);
    expect(saved.rep.places['com.courts'].got.worldEvent).toBeLessThanOrEqual(REP_SOURCE_DAY_CAP.worldEvent);
    expect(Object.keys(saved.rep.places)).toEqual(['com.courts']);
    expect(saved.rivals).toEqual(emptyRivalState());
    // the only key written is reputation's own: no wallet, no XP, no other record
    expect([...store.data.keys()]).toEqual([REP_STORE_KEY]);
  });
  it('a scripted week of helping climbs the steps a day at a time, and the next step unlocks the event that asks for it', () => {
    switchesOn('city.worldEvents', 'rep.reputation');
    const store = new SpyStore();
    const tiers: number[] = [];
    for (let d = 0; d < 7; d++) {
      for (const id of ['lanterns', 'tourney-setup']) rewardWorldEvent('com.courts', `${id}:${DAY + d}`, opts(store, DAY + d));
      tiers.push(eventRepStep('com.courts', opts(store, DAY + d)));
    }
    for (let i = 1; i < tiers.length; i++) expect(tiers[i]).toBeGreaterThanOrEqual(tiers[i - 1]);
    expect(tiers[0]).toBeGreaterThanOrEqual(1);                       // one day of helping: Seen around
    expect(tiers[tiers.length - 1]).toBeGreaterThan(tiers[0]);
    expect(tiers[3]).toBeLessThan(REP_TIERS.length - 1);                // four days of nothing but helping is not a Local legend (pass 14's caps)
    const w = worldOffering('tourney-setup');
    expect(offerFor(emptyEvents(w.day), { ...w, repStep: (p) => eventRepStep(p, opts(store, DAY + 6)) })?.id).toBe('tourney-setup');
    expect(offerFor(emptyEvents(w.day), { ...w, repStep: (p) => eventRepStep(p, opts(new SpyStore())) })?.id).not.toBe('tourney-setup');
  });
  it('the mounted view hands a finished event to the ledger by itself', () => {
    switchesOn('city.worldEvents', 'rep.reputation');
    const def = worldEventById('runaway-ball')!, store = new SpyStore();
    const r = rig();
    const date = new Date(2026, 11, 1, 12);
    let found: { date: Date; part: DayPart } | null = null;
    for (let i = 0; i < 400 && !found; i++) {
      const dt = new Date(date.getFullYear(), date.getMonth(), date.getDate() + i, 12), day = Math.floor((dt.getTime() - dt.getTimezoneOffset() * 60_000) / MS);
      for (const part of def.parts) if (!found && offerFor(emptyEvents(day), { day, part, repStep: () => 0 })?.id === def.id) found = { date: dt, part };
    }
    const f = found!;
    const view = mountCityEvents(null, null, { tier: 'desktop', player: r.player, on: true, store: new SpyStore(), today: () => f.date, part: () => f.part, repStep: (p) => eventRepStep(p, { store }), reward: (p, id) => rewardWorldEvent(p, id, { store, now: () => f.date.getTime() }) })!;
    r.mounts.push(view);
    playOn(r, def);
    expect(view.stats().rewards[0].gained).toBeGreaterThan(0);
    expect(placeReputationTier('xr.square', { store, now: () => f.date.getTime() })).toBeGreaterThanOrEqual(1);
    view.dispose();
  });
});

describe('quality pass 15: CONNECTED — the ledger\'s step reaches the city\'s people', () => {
  const ask = (o: Partial<ChoiceAsk> = {}): ChoiceAsk => ({ dist: 3, inFront: true, facingThem: false, act: 'walked', actDoor: null, door: 'com.courts', posture: 'standing', fam: 0, rep: REP_NEUTRAL, cfg: CFG, roll: 0.5, roll2: 0.9, ...o });
  const ALL = ['rep.reputation', 'city.peopleReact', 'city.peopleReputation'] as const;
  it('needs all three switches; with any one off everyone still reads you as new', () => {
    const store = new SpyStore();
    writeSaved({ rep: knownAt('com.courts', 60), rivals: emptyRivalState() }, store);
    for (const missing of ALL) {
      switchesOn(...ALL.filter((s) => s !== missing)); setFeelOverride(missing, 0);
      expect(cityPeopleReputationOn(), missing).toBe(false);
      const undo = connectCityLivingWorld({ store, now: () => DAY * MS });
      expect(cityReputationStep('com.courts'), missing).toBe(REP_NEUTRAL);
      undo();
    }
    switchesOn(...ALL);
    expect(cityPeopleReputationOn()).toBe(true);
  });
  it('a person at a place reads THAT place\'s step; the square reads the city-wide step; closing the city undoes it', () => {
    switchesOn(...ALL);
    const store = new SpyStore(), o = { store, now: () => DAY * MS };
    writeSaved({ rep: knownAt('com.courts', 60), rivals: emptyRivalState() }, store);
    const undo = connectCityLivingWorld(o);
    expect(cityReputationStep('com.courts')).toBe(placeReputationTier('com.courts', o));
    expect(cityReputationStep('com.courts')).toBe(3);                   // 60 points: Known
    expect(cityReputationStep('com.blossom')).toBe(0);                  // another place does not know you
    expect(cityReputationStep(null)).toBe(reputationTier(o));           // the square: the city-wide read
    expect(cityReputationRead(o).stepAt('com.courts')).toBe(3);
    undo();
    expect(cityReputationStep('com.courts')).toBe(REP_NEUTRAL);
  });
  it('REACTIONS SHIFT WHEN THE LEDGER\'S STEP CHANGES: the same stranger, the same roll, before and after the place gets to know you', () => {
    switchesOn(...ALL);
    const store = new SpyStore(), o = { store, now: () => DAY * MS };
    const undo = connectCityLivingWorld(o);
    const react = () => chooseReaction(ask({ rep: cityReputationStep('com.courts') }));
    const cheer = () => chooseReaction(ask({ rep: cityReputationStep('com.courts'), act: 'trick' }));
    // nothing counted yet: New here. A stranger at this roll carries on, and does not cheer a jump.
    expect([cityReputationStep('com.courts'), react(), cheer()]).toEqual([0, 'none', 'none']);
    // the ledger moves (games counted at the Commons Courts over a few days): the same person, the same roll
    let rep = emptyRepState();
    for (let d = 4; d >= 0; d--) for (let i = 0; i < 6; i++) rep = applyEvent(rep, { kind: i % 2 ? 'game' : 'worldEvent', place: 'com.courts', won: true, quality: 1 }, DAY - d).state;
    writeSaved({ rep, rivals: emptyRivalState() }, store);
    const step = placeReputationTier('com.courts', o);
    expect(step).toBeGreaterThanOrEqual(2);
    expect(cityReputationStep('com.courts')).toBe(step);                // read live: no reconnect, no reload
    expect(react()).toBe('greet');                                      // a Regular: someone speaks first
    expect(cheer()).toBe('cheer');
    // and across every step the share of people who react never falls
    const share = (pts: number): number => {
      writeSaved({ rep: knownAt('com.courts', pts), rivals: emptyRivalState() }, store);
      return Array.from({ length: 200 }, (_, i) => chooseReaction(ask({ rep: cityReputationStep('com.courts'), roll: (i + 0.5) / 200 }))).filter((k) => k !== 'none').length;
    };
    const shares = REP_TIERS.map((t) => share(t.from));
    for (let i = 1; i < shares.length; i++) expect(shares[i]).toBeGreaterThan(shares[i - 1]);
    undo();
  });
  it('on the mounted people: a known player at the Commons Courts is greeted with a line a stranger there does not get', () => {
    const side = LIFE_STANDS.find((s) => s.id === 'courts.side')!;
    const mid = { x: (side.a[0] + side.b[0]) / 2, z: (side.a[2] + side.b[2]) / 2 };
    const spot = { x: mid.x + Math.sin(side.yaw) * 2.5, z: mid.z + Math.cos(side.yaw) * 2.5 };
    const lines = (pts: number): string[] => {
      switchesOn(...ALL, 'city.peopleGreetLines');
      const store = new SpyStore();
      writeSaved({ rep: knownAt('com.courts', pts), rivals: emptyRivalState() }, store);
      const undo = connectCityLivingWorld({ store, now: () => DAY * MS });
      const out: string[] = [];
      // walking past, not stopping to say hello: only someone warm speaks first. The player walks a short line in front of them.
      const player = { pos: { ...spot }, vel: { x: 0, z: 1.5 }, facingYaw: 0, grounded: true };
      const v = mountCityReact(null, { tier: 'desktop', life: stands(['courts.side']), player, cfg: CFG, remember: false, store: null, arrived: null, riding: () => false, seed: 15 })!;
      for (let i = 0; i < 900; i++) { player.pos.z = spot.z - 3 + ((i / 30) * 1.5) % 6; v.frame(1 / 30); const l = v.stats().line; if (l && !out.includes(l)) out.push(l); }
      v.dispose(); undo();
      return out;
    };
    const stranger = lines(0), known = lines(60);
    expect(stranger).toEqual([]);                                        // New here, nobody knows you: no one speaks first
    expect(known.length).toBeGreaterThan(0);
    for (const l of known) expect(['Hey. I hear good things about your game.', 'Hi. People here speak well of you.']).toContain(l.replace(/^[^:]*: /, ''));
  });
});

describe('quality pass 15: the line bank\'s hook', () => {
  it('absent, or with nothing to say, the bank speaks exactly as before', () => {
    expect(hookedLine({ kind: 'cheer', door: 'com.courts', roll: 0.2 })).toBeNull();
    setCityLineHook(() => null);
    expect(hookedLine({ kind: 'greet', door: '', roll: 0.2 })).toBeNull();
    expect(cheerLine(0.2)).toBe('Nice one!');
  });
  it('a broken or over-long hook is ignored', () => {
    setCityLineHook(() => { throw new Error('x'); });
    expect(hookedLine({ kind: 'cheer', door: '', roll: 0 })).toBeNull();
    setCityLineHook(() => 'x'.repeat(HOOK_LINE_MAX + 1));
    expect(hookedLine({ kind: 'cheer', door: '', roll: 0 })).toBeNull();
    setCityLineHook(() => 42 as unknown as string);
    expect(hookedLine({ kind: 'cheer', door: '', roll: 0 })).toBeNull();
    setCityLineHook(() => 'Thanks for the help.');
    expect(hookedLine({ kind: 'cheer', door: '', roll: 0 })).toBe('Thanks for the help.');
  });
  it('thanks are said only at the door the event was at, only while it is fresh, and only with the switch on', () => {
    setEventThanks({ door: 'com.courts', lines: ['A.', 'B.'] });
    expect([eventThanksLine('com.courts', 0), eventThanksLine('com.courts', 0.99), eventThanksLine('com.blossom', 0), eventThanksLine('com.courts', NaN)]).toEqual(['A.', 'B.', null, 'A.']);
    expect(livingWorldLine({ kind: 'cheer', door: 'com.courts', roll: 0 })).toBeNull();   // city.worldEvents is 0
    switchesOn('city.worldEvents');
    expect(livingWorldLine({ kind: 'cheer', door: 'com.courts', roll: 0 })).toBe('A.');
    setEventThanks(null);
    expect(livingWorldLine({ kind: 'cheer', door: 'com.courts', roll: 0 })).toBeNull();
  });
  it('HYPE TALK: at a venue with a big game coming, some greetings mention it; a cheer never does; other doors never do', () => {
    const cup = HYPE_EVENTS[0], cupDay = Math.ceil((DAY - cup.firstDay) / cup.everyDays) * cup.everyDays + cup.firstDay;
    const o = { store: null, now: () => (cupDay - 2) * MS };
    const pool = PEOPLE_LINES.high.map((l) => l.replace('{short}', cup.short).replace('{when}', 'in two days'));
    expect(livingWorldLine({ kind: 'greet', door: 'com.courts', roll: 0.1 }, o)).toBeNull();   // rep.hype is 0
    switchesOn('rep.reputation', 'rep.hype');
    const said = Array.from({ length: 100 }, (_, i) => livingWorldLine({ kind: 'greet', door: 'com.courts', roll: (i + 0.5) / 100 }, o));
    const talk = said.filter((l) => l !== null);
    expect(talk.length).toBeGreaterThan(100 * HYPE_TALK_SHARE * 0.6); expect(talk.length).toBeLessThan(100 * HYPE_TALK_SHARE * 1.4);
    for (const l of talk) { expect(pool).toContain(l); expect(l!.length).toBeLessThanOrEqual(HOOK_LINE_MAX); }
    expect(livingWorldLine({ kind: 'cheer', door: 'com.courts', roll: 0.1 }, o)).toBeNull();
    expect(livingWorldLine({ kind: 'greet', door: '', roll: 0.1 }, o)).toBeNull();
    expect(livingWorldLine({ kind: 'greet', door: 'fh.clay', roll: 0.1 }, o)).toBeNull();   // no big game at the Clay Courts
    // the poster the city page shows in the venue's district, and nowhere else
    expect(cityHypeNotice('commons', o).map((f) => f.place)).toContain('com.courts');
    expect(cityHypeNotice('harbor', o)).toEqual([]); expect(cityHypeNotice(null, o)).toEqual([]);
  });
});

describe('quality pass 15: every word, and no dead control', () => {
  const { prompts, thanks } = allEventLines();
  /** Whole words that may not appear (pass 14's list, with the words for who a young player is). */
  const BANNED = [
    'loser', 'losers', 'stupid', 'dumb', 'idiot', 'trash', 'garbage', 'pathetic', 'weak', 'worthless', 'useless', 'lame', 'clown', 'scrub', 'noob', 'bum',
    'suck', 'sucks', 'sucked', 'embarrass', 'embarrassing', 'embarrassed', 'shame', 'ashamed', 'cry', 'crying', 'baby', 'coward', 'scared', 'afraid', 'fear',
    'hate', 'ugly', 'fat', 'slow', 'fail', 'failed', 'failure', 'quit', 'quitter', 'lazy', 'bad', 'lost', 'lose', 'worse', 'worst',
    'kill', 'killed', 'die', 'dead', 'death', 'destroy', 'destroyed', 'crush', 'crushed', 'smash', 'hurt', 'pain', 'blood', 'bleed', 'break', 'broke',
    'beatdown', 'punish', 'punished', 'revenge', 'payback', 'enemy', 'war', 'fight', 'attack', 'threat', 'danger', 'dangerous', 'injured', 'injury', 'emergency',
    'wanted', 'police', 'cop', 'cops', 'crime', 'steal', 'stole', 'stolen', 'rob', 'gun', 'weapon', 'chase', 'gang', 'jail', 'arrest',
    'bet', 'bets', 'wager', 'gamble', 'money', 'cash', 'pay', 'paid', 'prize', 'coins', 'credits', 'stake', 'stakes', 'buy', 'reward', 'rewards', 'xp',
    'kid', 'kids', 'kiddo', 'boy', 'girl', 'son', 'age', 'old', 'young', 'younger', 'child', 'children', 'address', 'school', 'name',
    'damn', 'hell', 'crap', 'heck', 'freaking', 'wtf', 'omg', 'must', 'should', 'hurry', 'late',
  ];
  const hit = (line: string): string | null => {
    const low = ` ${line.toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ')} `;
    return BANNED.find((w) => low.includes(` ${w} `)) ?? null;
  };
  it('the sweep catches a banned word and passes a clean line (the control)', () => {
    expect(hit('A kid lost the ball.')).toBe('lost');
    expect(hit('Hurry, or you fail.')).toBe('fail');
    expect(hit('Help and get a reward.')).toBe('reward');
    expect(hit('The court is ready. Thank you for the help.')).toBeNull();
  });
  it('covers every event\'s every line', () => {
    expect(prompts.length).toBeGreaterThanOrEqual(WORLD_EVENTS.length * 7);
    for (const e of WORLD_EVENTS) { for (const l of [e.title, e.offer, e.offerAgain, e.done, e.quiet, ...e.steps.map((s) => s.prompt)]) expect(prompts).toContain(l); for (const l of e.thanks) expect(thanks).toContain(l); }
  });
  it('is clean, short, plain and kind; no line shouts, and none blames you for walking past', () => {
    expect([...prompts, ...thanks].map((line) => ({ line, word: hit(line) })).filter((x) => x.word)).toEqual([]);
    for (const l of [...prompts, ...thanks]) {
      expect(l.trim().length, l).toBeGreaterThan(0);
      expect(l.split(/\s+/).length, l).toBeLessThanOrEqual(22);
      expect(/[A-Z]{4,}/.test(l), l).toBe(false);
      expect(/!!|[’'"{}]/.test(l), l).toBe(false);
      for (const re of BANNED_WORDING) expect(l, l).not.toMatch(new RegExp(re.source, 'i'));
    }
    for (const e of WORLD_EVENTS) { expect(e.quiet, e.id).toMatch(/all good|next time/i); expect(e.done, e.id).toMatch(/thank/i); }
  });
  it('what people say afterwards fits pass 13\'s chip and names nobody', () => {
    for (const l of thanks) {
      expect(l.length, l).toBeLessThanOrEqual(HOOK_LINE_MAX);
      expect(l, l).toMatch(/^[A-Z][A-Za-z ,.]*[.!]$/);
      for (const n of NPC_SCHEDULES) if (n.name !== 'a court regular') expect(l.toLowerCase(), l).not.toContain(n.name.toLowerCase());
      expect(allLines()).not.toContain(l);   // the bank's own lines are still the bank's
    }
  });
  it('NO DEAD BUTTONS: the prompt and the poster are words only, and an event needs no control to start', () => {
    const page = readFileSync('app/play/city/eventPrompt.tsx', 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(page).not.toMatch(/<button|<a\s|onClick|onPointer|href=|role="button"|localStorage|fetch\(/);
    expect(page).toMatch(/pointer-events-none/);
    const offer = renderToStaticMarkup(h(EventPromptView, { prompt: { id: 'lanterns', phase: 'offer', kind: 'heroic', title: 'Light the lanterns', text: 'The lanterns need lighting.', step: 0, steps: 3, meters: 20, hold: 0 } }));
    expect(offer).toContain('data-testid="city-event-prompt"'); expect(offer).toContain(EVENT_COPY.heroic); expect(offer).toContain('20 m'); expect(offer).toContain('The lanterns need lighting.');
    expect(offer).not.toMatch(/<button|<a /);
    const active = renderToStaticMarkup(h(EventPromptView, { prompt: { id: 'dunk-coach', phase: 'active', kind: 'mentor', title: 'Coach a new player', text: 'Stand by the bench.', step: 2, steps: 3, meters: null, hold: 0.5 } }));
    expect(active).toContain('Coach a new player'); expect(active).toContain(EVENT_COPY.step(3, 3)); expect(active).toContain(EVENT_COPY.near); expect(active).toContain('width:50%');
    expect(renderToStaticMarkup(h(HypePosterView, { lines: [] }))).toBe('');
    const poster = renderToStaticMarkup(h(HypePosterView, { lines: [{ id: 'commons-cup', stage: 'high', line: 'The Commons Cup, tomorrow.' }] }));
    expect(poster).toContain('data-hype-stage="high"'); expect(poster).toContain('The Commons Cup, tomorrow.'); expect(poster).not.toMatch(/<button|<a /);
  });
});

describe('quality pass 15: clean (no pay, no stat, no trouble)', () => {
  const FILES = ['cityEvents.ts', 'cityEventsView.ts', 'cityRepLink.ts'];
  const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const importsOf = (src: string): string[] => [...src.matchAll(/(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
  const FORBIDDEN = /(^|\/)(wallet|payments?|payouts?|stripe[\w-]*|economy[\w-]*|credits|studio-credits|ladder-payouts|session-payout|rewards|shop|seller|fees|entitlements|shard-packs|cosmetics|progression|player-level|mastery|season|streak|prq[\w-]*|arena[\w-]*|competition|sessions|db|prisma|auth|api)(\/|\.ts$|$)|attribute|xp\b|payout|wallet/i;
  it('nothing here imports a module that decides XP, money, a rating or a payout, or talks to a server', () => {
    for (const bad of ['@/lib/wallet/dailyKey', '@/lib/progression', '@/lib/hoops/attributes']) expect(FORBIDDEN.test(bad)).toBe(true);
    for (const f of FILES) {
      const src = readFileSync(`lib/adventure/city/${f}`, 'utf8');
      for (const spec of importsOf(src)) expect(FORBIDDEN.test(spec), `${f} -> ${spec}`).toBe(false);
      expect(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|['"]use server['"]|\/api\//.test(strip(src)), f).toBe(false);
    }
  });
  it('only the link file knows lib/reputation and lib/hype; the events and their view are handed what they need', () => {
    for (const f of ['cityEvents.ts', 'cityEventsView.ts']) for (const spec of importsOf(readFileSync(`lib/adventure/city/${f}`, 'utf8'))) expect(/reputation|hype/.test(spec), `${f} -> ${spec}`).toBe(false);
    expect(importsOf(readFileSync('lib/adventure/city/cityRepLink.ts', 'utf8')).filter((s) => /reputation|hype/.test(s)).sort()).toEqual(['@/lib/hype', '@/lib/reputation', '@/lib/reputation/switches']);
  });
  it('the machine is pure: no clock, no random; and nothing in the view writes the player', () => {
    expect(strip(readFileSync('lib/adventure/city/cityEvents.ts', 'utf8'))).not.toMatch(/\bDate\.now\b|\bnew Date\b|Math\.random/);
    const view = strip(readFileSync('lib/adventure/city/cityEventsView.ts', 'utf8'));
    expect(view).not.toMatch(/player\.(pos|vel|warp|facingYaw)\.?\w*\s*(=[^=]|\+=|-=)|\.pos\.(x|z)\s*=[^=]/);
    expect(view.match(/MeshBuilder\.Create/g)).toHaveLength(1);        // one marker mesh
    expect(view.match(/new StandardMaterial\(/g)).toHaveLength(1);     // one material, no texture
    expect(view).not.toMatch(/Texture|checkCollisions\s*=\s*true/);
    for (const f of FILES) expect(strip(readFileSync(`lib/adventure/city/${f}`, 'utf8'))).not.toMatch(/flee|chase|hostil|attack|wanted|scream|angry|punish|\bfear/i);
  });
  it('the player watch holds a hand given like a game seen: a jump after it does not take the cheer away', () => {
    const w = new PlayerWatch();
    w.note('helped');
    expect(w.step(0.1, 0, true).act).toBe('helped');
    expect(w.step(0.5, 0, false).act).toBe('helped');
    expect(chooseReaction({ dist: 3, inFront: true, facingThem: false, act: 'helped', actDoor: null, door: 'com.courts', posture: 'seated', fam: 0, rep: 0, cfg: CFG, roll: 0.99, roll2: 0.99 })).toBe('cheer');
    expect(chooseReaction({ dist: CFG.radius + 1, inFront: true, facingThem: false, act: 'helped', actDoor: null, door: 'com.courts', posture: 'seated', fam: 0, rep: 0, cfg: CFG, roll: 0, roll2: 0 })).toBe('none');
  });
});
