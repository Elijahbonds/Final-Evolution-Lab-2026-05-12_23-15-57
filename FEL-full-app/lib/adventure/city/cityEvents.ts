/**
 * QUALITY PASS 15 (audit Phase 12, last third: "heroic and mentor World Events") — the events as data, and their state machine.
 *
 *   what      short, optional moments where someone in the city needs a hand (docs/DESIGN-REPUTATION-RIVALRIES-HYPE-EVENTS.md §4).
 *             HEROIC: something needs doing. MENTOR: someone is learning. Four to start: set up the street tournament, coach a new
 *             player through a dunk, bring back a ball that rolled away, light the lanterns before the night game.
 *   verbs     only what the city already lets you do: walk to a spot (`go`), stay at a spot a few seconds (`stay`), jump at a spot
 *             (`jump`). No new control, no button: an event STARTS when you walk up to its marker and stop there a moment.
 *   schedule  from the day alone (a hash of the day and the event): the same day gives every device the same order. ONE event is
 *             on offer at a time, never more than EVENTS_PER_DAY finished a day, each only in its day parts and only where the
 *             place knows you well enough (`minStep`, the reputation step handed in).
 *   gentle    walking past an offer costs nothing and nobody remarks on it. Walking away from one you started ends it quietly
 *             (someone else finishes the job) and it is not offered again that day. Nothing here fails, hurts or scolds.
 *   reward    REPUTATION ONLY, and only through the hook handed in (lib/reputation `recordWorldEvent`, connected in
 *             cityRepLink.ts). No coins, no credits, no XP, no stat, no score. This file imports none of that.
 *   people    when one is finished, the people near are told (pass 13's reactor, the act 'helped': they cheer), and for a short
 *             while a cheer or a greeting there is a thank-you line from this file (the line bank's optional hook).
 *   storage   THIS DEVICE ONLY: localStorage under one versioned key, capped, rebuilt field by field; anything unreadable is a
 *             fresh start. Nothing is read on the server. With `city.worldEvents` 0 the storage is never touched.
 *
 * Pure apart from the storage handed in: no Babylon (cityEventsView.ts draws the marker), no clock, no network.
 * Every number and every spot is the agent's first cut (`assumption:`), unseen and unplayed.
 */

import { feel } from '@/lib/feel-panel/feel';
import { DAY_PARTS, type DayPart } from './cityLifePeople';

/** city.worldEvents: 1 = World Events turn up in the city; 0 = none, nothing mounted, the storage untouched. */
export const CITY_WORLD_EVENTS = 1;
export const cityWorldEventsOn = (): boolean => feel('city.worldEvents', CITY_WORLD_EVENTS) >= 0.5;

// ── the tunables (not on the panel). assumption: each one. ─────────────────────────────────────────────────────────────────
/** At most this many events finished a day. */
export const EVENTS_PER_DAY = 3;
/** Stopping this long at an offer's marker starts it (s). */
export const EVENT_START_DWELL_S = 0.6;
/** This far from the step you are on, an event you started ends quietly (m). */
export const EVENT_LEAVE_M = 90;
/** The offer's prompt shows within this distance of its marker (m); the marker itself is drawn within EVENT_MARKER_M. */
export const EVENT_NOTICE_M = 45;
export const EVENT_MARKER_M = 140;
/** After one is finished: the "done" prompt stays this long, and people near say thanks for this long (s). */
export const EVENT_DONE_S = 6;
export const EVENT_THANKS_S = 25;
/** Off the ground this long at a `jump` step counts (s). */
export const EVENT_JUMP_AIR_S = 0.15;
/** Storage: the key (the version is in the key AND in the value), the size past which a value is not parsed, the highest count kept. */
export const CITY_EVENTS_KEY = 'fel.city.events.v1';
export const CITY_EVENTS_VERSION = 1;
export const EVENTS_MAX_CHARS = 2048;
export const EVENTS_HELPED_MAX = 999;

// ── the events ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type WorldEventKind = 'heroic' | 'mentor';
export type StepVerb = 'go' | 'stay' | 'jump';
export interface EventStep {
  verb: StepVerb;
  /** Where (x, z) and how near counts (m). */
  at: readonly [number, number];
  r: number;
  /** `stay`: how long (s). */
  seconds?: number;
  /** What the prompt says while this step is the one to do. */
  prompt: string;
}
export interface WorldEventDef {
  id: string;
  kind: WorldEventKind;
  title: string;
  /** The place it happens at: a reputation place id, which is the city's own place id. */
  place: string;
  /** The door the people watching belong to ('' the square): who cheers when it is done. */
  door: string;
  /** The day parts it can turn up in, and the reputation step the place must have reached (0 = anyone). */
  parts: readonly DayPart[];
  minStep: number;
  /** Where its marker stands (x, z) and how near starts it (m). */
  start: readonly [number, number];
  startR: number;
  /** What the prompt says near the marker: the first time, and once you have helped here before. */
  offer: string;
  offerAgain: string;
  steps: readonly EventStep[];
  /** What the prompt says when it is done, and when it ended quietly. */
  done: string;
  quiet: string;
  /** What people near say afterwards (pass 13's chip: short, no digits, nobody named). */
  thanks: readonly string[];
}

// The spots are laid from the city's own layout numbers (cityDoors COMMONS_COURTS 320 / 21.5 / 42.5, BLOSSOM_COURT 256 / 96;
// cityLayout FOUNTAIN 608 / 8) so each last step ends within a few metres of people on a stand (cityLifePeople LIFE_STANDS).
export const WORLD_EVENTS: readonly WorldEventDef[] = [
  {
    id: 'tourney-setup', kind: 'heroic', title: 'Set up the street tournament', place: 'com.courts', door: 'com.courts',
    parts: ['midday', 'evening'], minStep: 1, start: [316, 46], startR: 2.5,
    offer: 'The street tournament starts soon and the court is not ready. Stop here to lend a hand.',
    offerAgain: 'The street tournament needs setting up again. Stop here to lend a hand.',
    steps: [
      { verb: 'go', at: [308, 42.5], r: 2.5, prompt: 'Carry the cones to the west end of the court.' },
      { verb: 'go', at: [332, 42.5], r: 2.5, prompt: 'Now set the cones at the east end.' },
      { verb: 'stay', at: [320, 47.5], r: 2.5, seconds: 3, prompt: 'Hold the banner steady by the bleacher while it is tied.' },
    ],
    done: 'The court is ready. Thank you for the help.',
    quiet: 'The crew finished setting up. All good.',
    thanks: ['Thanks for setting up the court.', 'The court looks great. Thank you.', 'That was kind of you. Thanks.'],
  },
  {
    id: 'dunk-coach', kind: 'mentor', title: 'Coach a new player', place: 'com.blossom', door: 'com.blossom',
    parts: ['midday', 'evening'], minStep: 0, start: [242, 96], startR: 2.5,
    offer: 'A new player keeps coming up short at the rim and asks how you do it. Stop here to show them.',
    offerAgain: 'The player you coached wants to learn the next part. Stop here to show them.',
    steps: [
      { verb: 'go', at: [250, 96], r: 2.5, prompt: 'Walk the run up with them, step by step, to the mark.' },
      { verb: 'jump', at: [250, 96], r: 4, prompt: 'Show the jump. Plant, reach, and jump once.' },
      { verb: 'stay', at: [256, 101], r: 2.5, seconds: 4, prompt: 'Stand by the bench and cheer their tries.' },
    ],
    done: 'They got one to go. They say thank you, coach.',
    quiet: 'They will keep at it. See you next time.',
    thanks: ['Nice coaching out there.', 'You are a good teacher. Thank you.', 'That was great to watch.'],
  },
  {
    id: 'runaway-ball', kind: 'heroic', title: 'Bring back the ball', place: 'xr.square', door: '',
    parts: ['morning', 'midday', 'evening'], minStep: 0, start: [600, 18], startR: 2.5,
    offer: 'A ball rolled away from a game by the fountain. Stop here to help bring it back.',
    offerAgain: 'That ball has rolled off again. Stop here to help bring it back.',
    steps: [
      { verb: 'go', at: [608, 24], r: 2.5, prompt: 'The ball rolled past the fountain. Go and pick it up.' },
      { verb: 'go', at: [616, 12], r: 2.5, prompt: 'Carry it back to the players on the east side.' },
    ],
    done: 'The ball is back and the game is on again. Thank you.',
    quiet: 'Someone else brought the ball back. All good.',
    thanks: ['Thanks for bringing the ball back.', 'Good catch. Thank you.', 'The game is back on. Thanks.'],
  },
  {
    id: 'lanterns', kind: 'heroic', title: 'Light the lanterns', place: 'com.courts', door: 'com.courts',
    parts: ['evening', 'night'], minStep: 0, start: [312, 32], startR: 2.5,
    offer: 'The lanterns need lighting before the night game. Stop here to help.',
    offerAgain: 'It is lantern time again before the night game. Stop here to help.',
    steps: [
      { verb: 'go', at: [306, 32], r: 2.5, prompt: 'Light the lantern on the west side.' },
      { verb: 'go', at: [334, 32], r: 2.5, prompt: 'Now the lantern on the east side.' },
      { verb: 'stay', at: [320, 47.5], r: 2.5, seconds: 2, prompt: 'Light the last lantern by the bleacher and hold it up.' },
    ],
    done: 'The lanterns are lit. The night game can start. Thank you.',
    quiet: 'The crew lit the rest of the lanterns. All good.',
    thanks: ['The lanterns look lovely. Thank you.', 'Thanks for lighting the way.', 'Now we can see the game. Thanks.'],
  },
];
export const WORLD_EVENT_IDS: readonly string[] = WORLD_EVENTS.map((e) => e.id);
export const worldEventById = (id: string | null | undefined): WorldEventDef | undefined => (id ? WORLD_EVENTS.find((e) => e.id === id) : undefined);

/** The other words the prompt uses. */
export const EVENT_COPY = {
  heroic: 'Someone needs a hand',
  mentor: 'Someone wants to learn',
  step: (n: number, of: number): string => `Step ${n} of ${of}`,
  near: 'Close by',
} as const;

/** Every line this file can show or hand to a city person (the tests sweep them). */
export function allEventLines(): { prompts: string[]; thanks: string[] } {
  const prompts = [EVENT_COPY.heroic, EVENT_COPY.mentor, EVENT_COPY.near, EVENT_COPY.step(1, 3)];
  for (const e of WORLD_EVENTS) prompts.push(e.title, e.offer, e.offerAgain, e.done, e.quiet, ...e.steps.map((s) => s.prompt));
  return { prompts, thanks: WORLD_EVENTS.flatMap((e) => [...e.thanks]) };
}

// ── the schedule: from the day alone ───────────────────────────────────────────────────────────────────────────────────────

const strHash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; };
/** Deterministic 0..1 from a day and an event id. */
export function dayRoll(day: number, id: string): number {
  let t = (Math.imul(day | 0, 374761393) + Math.imul(strHash(id), 668265263)) | 0;
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  t = Math.imul(t ^ (t >>> 15), 2654435761);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}
/** The order the day's events are offered in (every event, shuffled by the day). */
export function eventOrder(day: number): string[] {
  return WORLD_EVENTS.map((e) => ({ id: e.id, k: dayRoll(day, e.id) })).sort((a, b) => a.k - b.k || (a.id < b.id ? -1 : 1)).map((x) => x.id);
}

// ── what is kept ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface EventsSaved {
  /** The day `done` and `passed` belong to (the player's own day, cityMemory.dayOf). */
  day: number;
  /** Finished today, and ended quietly today (neither is offered again today). */
  done: string[];
  passed: string[];
  /** The event started and the step to do next (0-based), or null. */
  active: { id: string; step: number } | null;
  /** How many times each has ever been finished. */
  helped: Record<string, number>;
}
export const emptyEvents = (day = 0): EventsSaved => ({ day, done: [], passed: [], active: null, helped: {} });

export interface EventsStore { getItem(k: string): string | null; setItem(k: string, v: string): void }
const localStore = (): EventsStore | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };
const wholeIn = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const idList = (v: unknown): string[] => (Array.isArray(v) ? WORLD_EVENT_IDS.filter((id) => v.includes(id)) : []);

/** Pure: a stored value rebuilt field by field. Anything wrong (not JSON, another version, too big, a bad shape) is a fresh start. */
export function parseEvents(raw: string | null | undefined): EventsSaved {
  if (!raw || raw.length > EVENTS_MAX_CHARS) return emptyEvents();
  try {
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (!v || typeof v !== 'object' || Array.isArray(v) || v.v !== CITY_EVENTS_VERSION || !wholeIn(v.day, 0, 10_000_000)) return emptyEvents();
    const out = emptyEvents(v.day);
    out.done = idList(v.done); out.passed = idList(v.passed).filter((id) => !out.done.includes(id));
    const a = v.active as { id?: unknown; step?: unknown } | null | undefined;
    const def = a && typeof a === 'object' && typeof a.id === 'string' ? worldEventById(a.id) : undefined;
    if (def && a && wholeIn(a.step, 0, def.steps.length - 1) && !out.done.includes(def.id) && !out.passed.includes(def.id)) out.active = { id: def.id, step: a.step };
    const h = v.helped;
    if (h && typeof h === 'object' && !Array.isArray(h)) for (const id of WORLD_EVENT_IDS) { const n = (h as Record<string, unknown>)[id]; if (wholeIn(n, 1, EVENTS_HELPED_MAX)) out.helped[id] = n; }
    return out;
  } catch { return emptyEvents(); }
}
/** Pure: what is written. */
export const serializeEvents = (s: EventsSaved): string => JSON.stringify({ v: CITY_EVENTS_VERSION, day: s.day, done: s.done, passed: s.passed, active: s.active, helped: s.helped });

/** This device's copy. `read` never throws; `write` returns false when nothing was kept (no storage, full, refused, too big). */
export interface CityEventsDevice { read(): EventsSaved; write(s: EventsSaved): boolean }
export function openCityEventsDevice(store: EventsStore | null = localStore()): CityEventsDevice {
  return {
    read() { try { return parseEvents(store?.getItem(CITY_EVENTS_KEY)); } catch { return emptyEvents(); } },
    write(s) {
      if (!store) return false;
      try { const raw = serializeEvents(s); if (raw.length > EVENTS_MAX_CHARS) return false; store.setItem(CITY_EVENTS_KEY, raw); return true; } catch { return false; }
    },
  };
}

// ── the state machine ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** What the world is like now: the day, the day part, and the reputation step at a place (handed in; 0 when nobody connects it). */
export interface EventsWorld { day: number; part: DayPart; repStep: (place: string) => number }
export interface EventsInput extends EventsWorld { dt: number; x: number; z: number; grounded: boolean }
export type EventsNote =
  | { type: 'started' | 'resolved' | 'left' | 'expired'; id: string }
  | { type: 'step'; id: string; step: number };

export interface EventsView {
  phase: 'none' | 'offer' | 'active' | 'done' | 'quiet';
  def: WorldEventDef | null;
  /** The step to do (0-based) and how many there are. */
  step: number;
  steps: number;
  /** Where the marker stands, or null. */
  target: { x: number; z: number; r: number } | null;
  /** The prompt's words ('' with nothing to say). */
  text: string;
  /** `stay`: 0..1 done. */
  hold: number;
}
const NO_VIEW: EventsView = { phase: 'none', def: null, step: 0, steps: 0, target: null, text: '', hold: 0 };

const stepOk = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(4, Math.round(n))) : 0);
const partOk = (p: DayPart): boolean => (DAY_PARTS as readonly string[]).includes(p);

/** Pure: the event on offer in this world for this state, or null (one is running, the day is full, nothing fits the hour). */
export function offerFor(s: EventsSaved, w: EventsWorld): WorldEventDef | null {
  if (s.active || !partOk(w.part)) return null;
  const done = s.day === w.day ? s.done : [], passed = s.day === w.day ? s.passed : [];
  if (done.length >= EVENTS_PER_DAY) return null;
  for (const id of eventOrder(w.day)) {
    const def = worldEventById(id)!;
    if (done.includes(id) || passed.includes(id) || !def.parts.includes(w.part)) continue;
    let step = 0;
    try { step = stepOk(w.repStep(def.place)); } catch { step = 0; }
    if (step >= def.minStep) return def;
  }
  return null;
}

/** The events as they run: a saved state in, notes out. Everything that outlives a reload is in `state()`; the timers are not. */
export class WorldEvents {
  private s: EventsSaved;
  private dwell = 0;
  private hold = 0;
  private air = 0;
  private after: { def: WorldEventDef; kind: 'done' | 'quiet'; left: number } | null = null;
  private dirty = false;

  constructor(saved: EventsSaved = emptyEvents()) {
    this.s = { day: saved.day, done: [...saved.done], passed: [...saved.passed], active: saved.active ? { ...saved.active } : null, helped: { ...saved.helped } };
  }

  /** What to keep (a copy). */
  state(): EventsSaved { return { day: this.s.day, done: [...this.s.done], passed: [...this.s.passed], active: this.s.active ? { ...this.s.active } : null, helped: { ...this.s.helped } }; }
  /** Something worth writing changed since this was last asked. */
  takeDirty(): boolean { const d = this.dirty; this.dirty = false; return d; }
  /** How many times this event has ever been finished here. */
  helped(id: string): number { return this.s.helped[id] ?? 0; }

  private turnDay(day: number, notes: EventsNote[]): void {
    if (day === this.s.day) return;
    // a new day: yesterday's lists are done with, and an event left running ended quietly while you were away
    if (this.s.active) { notes.push({ type: 'expired', id: this.s.active.id }); const def = worldEventById(this.s.active.id); if (def) this.after = { def, kind: 'quiet', left: EVENT_DONE_S }; }
    // only something worth forgetting is worth a write: a first look at a new day's offer writes nothing
    if (this.s.active || this.s.done.length || this.s.passed.length) this.dirty = true;
    this.s = { day, done: [], passed: [], active: null, helped: this.s.helped };
    this.dwell = 0; this.hold = 0;
  }

  step(i: EventsInput): EventsNote[] {
    const notes: EventsNote[] = [];
    const dt = Number.isFinite(i.dt) ? Math.max(0, Math.min(1, i.dt)) : 0;
    if (!Number.isFinite(i.x) || !Number.isFinite(i.z)) return notes;
    this.turnDay(i.day, notes);
    if (this.after) { this.after.left -= dt; if (this.after.left <= 0) this.after = null; }
    this.air = i.grounded ? 0 : this.air + dt;

    if (this.s.active) {
      const def = worldEventById(this.s.active.id);
      const st = def?.steps[this.s.active.step];
      if (!def || !st) { this.s.active = null; this.dirty = true; return notes; }
      const d = Math.hypot(i.x - st.at[0], i.z - st.at[1]);
      if (d > EVENT_LEAVE_M) {   // walked away: it ends quietly, someone else finishes
        this.s.active = null; this.s.passed.push(def.id); this.hold = 0; this.dirty = true;
        this.after = { def, kind: 'quiet', left: EVENT_DONE_S };
        notes.push({ type: 'left', id: def.id });
        return notes;
      }
      let met = false;
      if (d <= st.r) {
        if (st.verb === 'go') met = true;
        else if (st.verb === 'jump') met = this.air >= EVENT_JUMP_AIR_S;
        else { this.hold += dt; met = this.hold >= (st.seconds ?? 1); }
      }
      if (!met) return notes;
      this.hold = 0; this.dirty = true;
      if (this.s.active.step + 1 < def.steps.length) {
        this.s.active = { id: def.id, step: this.s.active.step + 1 };
        notes.push({ type: 'step', id: def.id, step: this.s.active.step });
        return notes;
      }
      this.s.active = null;
      this.s.done.push(def.id);
      this.s.helped[def.id] = Math.min(EVENTS_HELPED_MAX, (this.s.helped[def.id] ?? 0) + 1);
      this.after = { def, kind: 'done', left: EVENT_DONE_S };
      notes.push({ type: 'resolved', id: def.id });
      return notes;
    }

    const offer = offerFor(this.s, i);
    if (!offer) { this.dwell = 0; return notes; }
    if (Math.hypot(i.x - offer.start[0], i.z - offer.start[1]) <= offer.startR) {
      this.dwell += dt;
      if (this.dwell >= EVENT_START_DWELL_S) {
        this.dwell = 0; this.hold = 0; this.after = null; this.dirty = true;
        this.s.active = { id: offer.id, step: 0 };
        notes.push({ type: 'started', id: offer.id });
      }
    } else this.dwell = 0;
    return notes;
  }

  /** What to draw and say now. Pure of the timers' side: asking changes nothing. */
  view(w: EventsWorld): EventsView {
    if (this.s.active && this.s.day === w.day) {
      const def = worldEventById(this.s.active.id), st = def?.steps[this.s.active.step];
      if (def && st) return { phase: 'active', def, step: this.s.active.step, steps: def.steps.length, target: { x: st.at[0], z: st.at[1], r: st.r }, text: st.prompt, hold: st.verb === 'stay' ? Math.min(1, this.hold / (st.seconds ?? 1)) : 0 };
    }
    if (this.after) return { phase: this.after.kind, def: this.after.def, step: 0, steps: this.after.def.steps.length, target: null, text: this.after.kind === 'done' ? this.after.def.done : this.after.def.quiet, hold: 0 };
    const offer = offerFor(this.s.day === w.day ? this.s : { ...this.s, done: [], passed: [], active: this.s.active }, w);
    if (!offer) return NO_VIEW;
    return { phase: 'offer', def: offer, step: 0, steps: offer.steps.length, target: { x: offer.start[0], z: offer.start[1], r: offer.startR }, text: this.helped(offer.id) > 0 ? offer.offerAgain : offer.offer, hold: 0 };
  }
}

// ── the thanks people say, for a while after one is finished (the line bank's hook reads this) ─────────────────────────────

let thanks: { door: string; lines: readonly string[] } | null = null;
/** Set by the view when an event is finished (and cleared EVENT_THANKS_S later, or when the city closes). */
export function setEventThanks(t: { door: string; lines: readonly string[] } | null): void { thanks = t; }
/** The thank-you a person at `door` says now, or null: nothing was just finished there. `roll` is 0..1. */
export function eventThanksLine(door: string, roll: number): string | null {
  if (!thanks || thanks.door !== door || thanks.lines.length === 0) return null;
  return thanks.lines[Math.min(thanks.lines.length - 1, Math.max(0, Math.floor((Number.isFinite(roll) ? roll : 0) * thanks.lines.length)))];
}

// ── what the page shows: one small prompt ──────────────────────────────────────────────────────────────────────────────────

/** The prompt on screen. `meters` is how far the marker is, rounded (null: you are at it, or there is none). */
export interface EventPrompt { id: string; phase: 'offer' | 'active' | 'done' | 'quiet'; kind: WorldEventKind; title: string; text: string; step: number; steps: number; meters: number | null; hold: number }
class CityEventsUi {
  private prompt: EventPrompt | null = null;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): EventPrompt | null => this.prompt;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  set(p: EventPrompt | null): void {
    const a = this.prompt;
    if (a === p || (a && p && a.id === p.id && a.phase === p.phase && a.text === p.text && a.step === p.step && a.meters === p.meters && Math.abs(a.hold - p.hold) < 0.1)) return;
    this.prompt = p;
    this.listeners.forEach((fn) => fn());
  }
}
/** Written by the mode (cityEventsView) only while `city.worldEvents` is on; the page reads it (app/play/city/eventPrompt.tsx). */
export const cityEventsUi = new CityEventsUi();
