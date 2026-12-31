/**
 * QUALITY PASS 25 (audit Phase 15, third pass) — three small things to do on the Coast, as data, and their state machine.
 *
 *   what      BEACH TIDY (a helping hand on the north beach), LANTERN WADE (carry lanterns down the sandbar at dusk) and
 *             LOOKOUT WALK (show a visitor the view from Palm Key). Each starts at one of coastGround's event spots.
 *   verbs     only what the Coast already lets you do, and the three the city's World Events use (cityEvents.ts StepVerb):
 *             walk to a spot (`go`), stay at a spot a few seconds (`stay`), jump at a spot (`jump`). No new control, no
 *             button: one starts when you walk up to its marker and stop there a moment.
 *   why own   the city's machine (cityEvents.ts WorldEvents) reads its events from its own module list and takes no list in,
 *             so a Coast event cannot be added without editing that file. This is the same shape of machine with the list
 *             handed in, in the Coast's files. The city's file is not touched and not loaded by the Coast page.
 *   gentle    walking past an offer costs nothing. Walking away from one you started ends it quietly (someone else finishes)
 *             and it is not offered again that day. Nothing here fails, hurts, scolds or is timed.
 *   reward    NONE. No coins, no credits, no XP, no reputation, no stat: a thank-you line and a count kept on this device.
 *             (The city's events pay reputation; whether the Coast's should is the owner's call. This file imports none.)
 *   storage   THIS DEVICE ONLY: localStorage under one versioned key, capped, rebuilt field by field; anything unreadable is
 *             a fresh start. With `coast.events` 0 the storage is never touched and nothing is mounted.
 *
 * Pure apart from the storage handed in: no Babylon (coastEventsView.ts draws the marker), no clock, no network.
 * assumption: every number, spot and line below is the agent's first cut, unseen and unplayed.
 */

import { feel } from '@/lib/feel-panel/feel';
import type { EventStep, StepVerb } from '@/lib/adventure/city/cityEvents';
import { COAST_PARTS, type CoastPart, type Pt } from './coastGround';
import { ISLANDS, SANDBAR } from './zoneLayout';

/** coast.events: 1 = the three Coast activities turn up on the Coast; 0 = none, nothing mounted, the storage untouched. */
export const COAST_EVENTS = 1;
export const coastEventsOn = (): boolean => feel('coast.events', COAST_EVENTS) >= 0.5;

// ── the tunables (not on the panel). assumption: each one. ─────────────────────────────────────────────────────────────────
/** At most this many finished a day. */
export const COAST_EVENTS_PER_DAY = 2;
/** Stopping this long at an offer's marker starts it (s). */
export const COAST_EVENT_START_DWELL_S = 0.6;
/** ... and "stopping" means moving slower than this (m/s): walking or running through a marker starts nothing. */
export const COAST_EVENT_STOP_MPS = 1;
/** This far from the step you are on, one you started ends quietly (m). */
export const COAST_EVENT_LEAVE_M = 90;
/** The offer's prompt shows within this of its marker (m); the marker is drawn within COAST_EVENT_MARKER_M. */
export const COAST_EVENT_NOTICE_M = 40;
export const COAST_EVENT_MARKER_M = 130;
/** The "done" prompt stays this long (s). */
export const COAST_EVENT_DONE_S = 6;
/** Off the ground this long at a `jump` step counts (s). */
export const COAST_EVENT_JUMP_AIR_S = 0.15;
export const COAST_EVENTS_KEY = 'fel.coast.events.v1';
export const COAST_EVENTS_VERSION = 1;
export const COAST_EVENTS_MAX_CHARS = 2048;
export const COAST_HELPED_MAX = 999;

// ── the activities ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export type CoastEventKind = 'helping' | 'showing';
export type { EventStep, StepVerb };
export interface CoastEventDef {
  id: string;
  kind: CoastEventKind;
  title: string;
  /** The coastGround place it happens at, and the event spot its marker stands on. */
  place: string;
  anchor: string;
  parts: readonly CoastPart[];
  start: Pt;
  startR: number;
  offer: string;
  offerAgain: string;
  steps: readonly EventStep[];
  done: string;
  quiet: string;
}

const palm = ISLANDS[0].at;
const bar = (t: number): Pt => [SANDBAR.from[0] + (SANDBAR.to[0] - SANDBAR.from[0]) * t, SANDBAR.from[1] + (SANDBAR.to[1] - SANDBAR.from[1]) * t];

export const COAST_EVENT_DEFS: readonly CoastEventDef[] = [
  {
    id: 'beach-tidy', kind: 'helping', title: 'Tidy the beach', place: 'beach.north', anchor: 'event.beach.cleanup',
    parts: ['morning', 'midday', 'evening'], start: [74, -52], startR: 2.5,
    offer: 'The tide left some litter on the sand. Stop here to help tidy the beach.',
    offerAgain: 'The tide brought more litter in. Stop here to help tidy the beach again.',
    steps: [
      { verb: 'go', at: [70, -64], r: 2.5, prompt: 'Pick up the bottle by the water.' },
      { verb: 'go', at: [78, -76], r: 2.5, prompt: 'Now the net caught on the dry sand.' },
      { verb: 'go', at: [72, -88], r: 2.5, prompt: 'One more: the bag at the north end.' },
      { verb: 'stay', at: [84, -58], r: 2.5, seconds: 2, prompt: 'Carry it all up to the bin by the dunes and drop it in.' },
    ],
    done: 'The beach is clean. Thank you for the help.',
    quiet: 'The beach crew picked up the rest. All good.',
  },
  {
    id: 'lantern-wade', kind: 'helping', title: 'Light the sandbar', place: 'sandbar', anchor: 'event.palmkey.lanterns',
    parts: ['evening', 'night'], start: [-48, -18], startR: 2.5,
    offer: 'It is getting dark and the lanterns on the sandbar need lighting. Stop here to help.',
    offerAgain: 'It is lantern time on the sandbar again. Stop here to help.',
    steps: [
      { verb: 'go', at: bar(0.2), r: 2.5, prompt: 'Wade out and light the first lantern post.' },
      { verb: 'go', at: bar(0.5), r: 2.5, prompt: 'Now the post half way across.' },
      { verb: 'go', at: bar(0.8), r: 2.5, prompt: 'Now the last post, near Reef Rock.' },
      { verb: 'stay', at: [-116, 62], r: 2.5, seconds: 3, prompt: 'Step ashore on Reef Rock and hold your lantern up.' },
    ],
    done: 'The sandbar is lit from end to end. Thank you.',
    quiet: 'Someone else lit the rest of the lanterns. All good.',
  },
  {
    id: 'lookout-walk', kind: 'showing', title: 'Show the lookout', place: 'palmkey', anchor: 'event.palmkey.guide',
    parts: ['morning', 'midday', 'evening'], start: [-20, -40], startR: 2.5,
    offer: 'A visitor just crossed the bridge and asks where the best view is. Stop here to show them.',
    offerAgain: 'Another visitor wants to see the lookout. Stop here to show them.',
    steps: [
      { verb: 'go', at: [-30, -40], r: 2.5, prompt: 'Lead them up the path, nice and easy.' },
      { verb: 'go', at: [palm[0], palm[1]], r: 2.5, prompt: 'Walk them to the top of the hill.' },
      { verb: 'jump', at: [palm[0], palm[1]], r: 4, prompt: 'Jump once and wave so the boats can see you.' },
      { verb: 'stay', at: [palm[0], palm[1]], r: 4, seconds: 3, prompt: 'Stand with them and point out Reef Rock.' },
    ],
    done: 'They loved the view. They say thank you for showing them.',
    quiet: 'They found the way up on their own. All good.',
  },
];
export const COAST_EVENT_COPY = {
  helping: 'Someone needs a hand',
  showing: 'Someone would like a guide',
  step: (n: number, of: number): string => `Step ${n} of ${of}`,
  near: 'Close by',
} as const;

/** Every line this file can show (the tests sweep them for plain, kind words). */
export function allCoastEventLines(defs: readonly CoastEventDef[] = COAST_EVENT_DEFS): string[] {
  const out: string[] = [COAST_EVENT_COPY.helping, COAST_EVENT_COPY.showing, COAST_EVENT_COPY.near, COAST_EVENT_COPY.step(1, 3)];
  for (const e of defs) out.push(e.title, e.offer, e.offerAgain, e.done, e.quiet, ...e.steps.map((s) => s.prompt));
  return out;
}

// ── the schedule: from the day alone ───────────────────────────────────────────────────────────────────────────────────────

const strHash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; };
/** Deterministic 0..1 from a day and an id: the same day gives every device the same order. */
export function coastDayRoll(day: number, id: string): number {
  let t = (Math.imul(day | 0, 374761393) + Math.imul(strHash(id), 668265263)) | 0;
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  t = Math.imul(t ^ (t >>> 15), 2654435761);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}
export function coastEventOrder(day: number, defs: readonly CoastEventDef[] = COAST_EVENT_DEFS): string[] {
  return defs.map((e) => ({ id: e.id, k: coastDayRoll(day, e.id) })).sort((a, b) => a.k - b.k || (a.id < b.id ? -1 : 1)).map((x) => x.id);
}

// ── what is kept ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface CoastEventsSaved {
  day: number;
  done: string[];
  passed: string[];
  active: { id: string; step: number } | null;
  helped: Record<string, number>;
}
export const emptyCoastEvents = (day = 0): CoastEventsSaved => ({ day, done: [], passed: [], active: null, helped: {} });
export interface CoastEventsStore { getItem(k: string): string | null; setItem(k: string, v: string): void }
const localStore = (): CoastEventsStore | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };
const wholeIn = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** Pure: a stored value rebuilt field by field against the known activities. Anything wrong is a fresh start. */
export function parseCoastEvents(raw: string | null | undefined, defs: readonly CoastEventDef[] = COAST_EVENT_DEFS): CoastEventsSaved {
  if (!raw || raw.length > COAST_EVENTS_MAX_CHARS) return emptyCoastEvents();
  try {
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (!v || typeof v !== 'object' || Array.isArray(v) || v.v !== COAST_EVENTS_VERSION || !wholeIn(v.day, 0, 10_000_000)) return emptyCoastEvents();
    const ids = defs.map((d) => d.id);
    const list = (x: unknown): string[] => (Array.isArray(x) ? ids.filter((id) => x.includes(id)) : []);
    const out = emptyCoastEvents(v.day);
    out.done = list(v.done); out.passed = list(v.passed).filter((id) => !out.done.includes(id));
    const a = v.active as { id?: unknown; step?: unknown } | null | undefined;
    const def = a && typeof a === 'object' && typeof a.id === 'string' ? defs.find((d) => d.id === a.id) : undefined;
    if (def && a && wholeIn(a.step, 0, def.steps.length - 1) && !out.done.includes(def.id) && !out.passed.includes(def.id)) out.active = { id: def.id, step: a.step };
    const h = v.helped;
    if (h && typeof h === 'object' && !Array.isArray(h)) for (const id of ids) { const n = (h as Record<string, unknown>)[id]; if (wholeIn(n, 1, COAST_HELPED_MAX)) out.helped[id] = n; }
    return out;
  } catch { return emptyCoastEvents(); }
}
export const serializeCoastEvents = (s: CoastEventsSaved): string => JSON.stringify({ v: COAST_EVENTS_VERSION, day: s.day, done: s.done, passed: s.passed, active: s.active, helped: s.helped });

export interface CoastEventsDevice { read(): CoastEventsSaved; write(s: CoastEventsSaved): boolean }
export function openCoastEventsDevice(store: CoastEventsStore | null = localStore()): CoastEventsDevice {
  return {
    read() { try { return parseCoastEvents(store?.getItem(COAST_EVENTS_KEY)); } catch { return emptyCoastEvents(); } },
    write(s) {
      if (!store) return false;
      try { const raw = serializeCoastEvents(s); if (raw.length > COAST_EVENTS_MAX_CHARS) return false; store.setItem(COAST_EVENTS_KEY, raw); return true; } catch { return false; }
    },
  };
}

// ── the state machine ──────────────────────────────────────────────────────────────────────────────────────────────────────

export interface CoastEventsWorld { day: number; part: CoastPart }
export interface CoastEventsInput extends CoastEventsWorld { dt: number; x: number; z: number; grounded: boolean }
export type CoastEventsNote = { type: 'started' | 'resolved' | 'left' | 'expired'; id: string } | { type: 'step'; id: string; step: number };
export interface CoastEventsView {
  phase: 'none' | 'offer' | 'active' | 'done' | 'quiet';
  def: CoastEventDef | null;
  step: number;
  steps: number;
  target: { x: number; z: number; r: number } | null;
  text: string;
  /** `stay`: 0..1 done. */
  hold: number;
}
const NO_VIEW: CoastEventsView = { phase: 'none', def: null, step: 0, steps: 0, target: null, text: '', hold: 0 };
const partOk = (p: CoastPart): boolean => (COAST_PARTS as readonly string[]).includes(p);

/** Pure: the activity on offer for this state at this hour, or null (one is running, the day is full, nothing fits the hour). */
export function coastOfferFor(s: CoastEventsSaved, w: CoastEventsWorld, defs: readonly CoastEventDef[] = COAST_EVENT_DEFS): CoastEventDef | null {
  if (s.active || !partOk(w.part)) return null;
  const done = s.day === w.day ? s.done : [], passed = s.day === w.day ? s.passed : [];
  if (done.length >= COAST_EVENTS_PER_DAY) return null;
  for (const id of coastEventOrder(w.day, defs)) {
    const def = defs.find((d) => d.id === id)!;
    if (!done.includes(id) && !passed.includes(id) && def.parts.includes(w.part)) return def;
  }
  return null;
}

/** The activities as they run: a saved state in, notes out. What outlives a reload is in `state()`; the timers are not. */
export class CoastEvents {
  private s: CoastEventsSaved;
  private dwell = 0;
  private hold = 0;
  private air = 0;
  private after: { def: CoastEventDef; kind: 'done' | 'quiet'; left: number } | null = null;
  private dirty = false;
  private last: { x: number; z: number } | null = null;

  constructor(saved: CoastEventsSaved = emptyCoastEvents(), private readonly defs: readonly CoastEventDef[] = COAST_EVENT_DEFS) {
    this.s = { day: saved.day, done: [...saved.done], passed: [...saved.passed], active: saved.active ? { ...saved.active } : null, helped: { ...saved.helped } };
  }

  state(): CoastEventsSaved { return { day: this.s.day, done: [...this.s.done], passed: [...this.s.passed], active: this.s.active ? { ...this.s.active } : null, helped: { ...this.s.helped } }; }
  takeDirty(): boolean { const d = this.dirty; this.dirty = false; return d; }
  helped(id: string): number { return this.s.helped[id] ?? 0; }
  private byId(id: string): CoastEventDef | undefined { return this.defs.find((d) => d.id === id); }

  step(i: CoastEventsInput): CoastEventsNote[] {
    const notes: CoastEventsNote[] = [];
    const dt = Number.isFinite(i.dt) ? Math.max(0, Math.min(1, i.dt)) : 0;
    if (!Number.isFinite(i.x) || !Number.isFinite(i.z) || !Number.isInteger(i.day)) return notes;
    if (i.day !== this.s.day) {
      // a new day: an activity left running ended quietly while you were away
      if (this.s.active) { notes.push({ type: 'expired', id: this.s.active.id }); const def = this.byId(this.s.active.id); if (def) this.after = { def, kind: 'quiet', left: COAST_EVENT_DONE_S }; }
      if (this.s.active || this.s.done.length || this.s.passed.length) this.dirty = true;
      this.s = { day: i.day, done: [], passed: [], active: null, helped: this.s.helped };
      this.dwell = 0; this.hold = 0;
    }
    if (this.after) { this.after.left -= dt; if (this.after.left <= 0) this.after = null; }
    this.air = i.grounded ? 0 : this.air + dt;
    const stopped = !!this.last && dt > 0 && Math.hypot(i.x - this.last.x, i.z - this.last.z) / dt < COAST_EVENT_STOP_MPS;
    this.last = { x: i.x, z: i.z };

    if (this.s.active) {
      const def = this.byId(this.s.active.id), st = def?.steps[this.s.active.step];
      if (!def || !st) { this.s.active = null; this.dirty = true; return notes; }
      const d = Math.hypot(i.x - st.at[0], i.z - st.at[1]);
      if (d > COAST_EVENT_LEAVE_M) {
        this.s.active = null; this.s.passed.push(def.id); this.hold = 0; this.dirty = true;
        this.after = { def, kind: 'quiet', left: COAST_EVENT_DONE_S };
        notes.push({ type: 'left', id: def.id });
        return notes;
      }
      let met = false;
      if (d <= st.r) {
        if (st.verb === 'go') met = true;
        else if (st.verb === 'jump') met = this.air >= COAST_EVENT_JUMP_AIR_S;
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
      this.s.helped[def.id] = Math.min(COAST_HELPED_MAX, (this.s.helped[def.id] ?? 0) + 1);
      this.after = { def, kind: 'done', left: COAST_EVENT_DONE_S };
      notes.push({ type: 'resolved', id: def.id });
      return notes;
    }

    const offer = coastOfferFor(this.s, i, this.defs);
    if (!offer) { this.dwell = 0; return notes; }
    if (stopped && Math.hypot(i.x - offer.start[0], i.z - offer.start[1]) <= offer.startR) {
      this.dwell += dt;
      if (this.dwell >= COAST_EVENT_START_DWELL_S) {
        this.dwell = 0; this.hold = 0; this.after = null; this.dirty = true;
        this.s.active = { id: offer.id, step: 0 };
        notes.push({ type: 'started', id: offer.id });
      }
    } else this.dwell = 0;
    return notes;
  }

  /** What to draw and say now. Asking changes nothing. */
  view(w: CoastEventsWorld): CoastEventsView {
    if (this.s.active && this.s.day === w.day) {
      const def = this.byId(this.s.active.id), st = def?.steps[this.s.active.step];
      if (def && st) return { phase: 'active', def, step: this.s.active.step, steps: def.steps.length, target: { x: st.at[0], z: st.at[1], r: st.r }, text: st.prompt, hold: st.verb === 'stay' ? Math.min(1, this.hold / (st.seconds ?? 1)) : 0 };
    }
    if (this.after) return { phase: this.after.kind, def: this.after.def, step: 0, steps: this.after.def.steps.length, target: null, text: this.after.kind === 'done' ? this.after.def.done : this.after.def.quiet, hold: 0 };
    const offer = coastOfferFor(this.s.day === w.day ? this.s : { ...this.s, done: [], passed: [] }, w, this.defs);
    if (!offer) return NO_VIEW;
    return { phase: 'offer', def: offer, step: 0, steps: offer.steps.length, target: { x: offer.start[0], z: offer.start[1], r: offer.startR }, text: this.helped(offer.id) > 0 ? offer.offerAgain : offer.offer, hold: 0 };
  }
}

// ── what the page shows: one small prompt ──────────────────────────────────────────────────────────────────────────────────

export interface CoastEventPrompt { id: string; phase: 'offer' | 'active' | 'done' | 'quiet'; kind: CoastEventKind; title: string; text: string; step: number; steps: number; meters: number | null; hold: number }
class CoastEventsUi {
  private prompt: CoastEventPrompt | null = null;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): CoastEventPrompt | null => this.prompt;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  set(p: CoastEventPrompt | null): void {
    const a = this.prompt;
    if (a === p || (a && p && a.id === p.id && a.phase === p.phase && a.text === p.text && a.step === p.step && a.meters === p.meters && Math.abs(a.hold - p.hold) < 0.1)) return;
    this.prompt = p;
    this.listeners.forEach((fn) => fn());
  }
}
/** Written by coastEventsView only while `coast.events` is on; the page reads it (app/play/coast/eventPrompt.tsx). */
export const coastEventsUi = new CoastEventsUi();

/** Pure: the prompt for a view and where the player is (the metres are rounded to 5 so the chip does not flicker). */
export function coastPromptFor(v: CoastEventsView, x: number, z: number): CoastEventPrompt | null {
  if (v.phase === 'none' || !v.def) return null;
  let meters: number | null = null;
  if (v.target) {
    const d = Math.hypot(x - v.target.x, z - v.target.z);
    if (v.phase === 'offer' && d > COAST_EVENT_NOTICE_M) return null;
    meters = d <= v.target.r ? null : Math.max(5, Math.round(d / 5) * 5);
  }
  return { id: v.def.id, phase: v.phase, kind: v.def.kind, title: v.def.title, text: v.text, step: v.step, steps: v.steps, meters, hold: v.hold };
}
