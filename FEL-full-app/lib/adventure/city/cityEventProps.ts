/**
 * WAVE 8 (docs/PASS-LEDGER.md, a loose end of pass 15) — THE WORLD EVENTS' PROPS, as data. Pass 15 left every step a bare
 * spot with a ring marker: the cones, the lanterns, the ball and the tournament set-up were only in the prompt's words. This
 * file says what stands at each step, and WHEN, as kit pieces (cityKitProps.ts draws them: at most two meshes, vertex colour,
 * no texture). Pure: no Babylon, no clock, no storage, no switch (cityEventsView.ts mounts it behind `city.worldEvents`).
 *
 * WHAT YOU SEE, BY EVENT (each thing appears when its step is done, and what was "carried" is not drawn in your hands):
 *   tourney-setup   on offer: a stack of three cones at the marker. Started: the stack is gone (you are carrying it) and two
 *                   bare banner poles stand by the bleacher. Step 1 done: three cones along the west end. Step 2: three along
 *                   the east end. Finished: the banners are on the poles and a score board (no words) stands beside them.
 *   dunk-coach      on offer: three dim marks down the run-up and a dim star at the take-off mark. Step 1 done (the walk):
 *                   the marks are bright. Step 2 (the jump): the star is bright. Finished: a pennant by the court's own
 *                   bench (the bench is the city's; no second one is drawn).
 *   runaway-ball    on offer and until you reach it: the ball where it rolled to. Picked up: gone (carried). Finished: the
 *                   ball back with the players, between two cones.
 *   lanterns        on offer: three lantern posts, dark. Each one lights as you reach it; finished: all three lit.
 * AFTER. An event finished today, or one you walked away from (its words say the crew finished the job), stays in its finished
 * state for the rest of the day, and is gone the next day (the machine's own day lists).
 *
 * STAND-INS, NOT FINAL ART. Every prop is the kit's boxes: a cone is a tapered box, the ball is a small orange block (the kit
 * has no round shape), a banner is a flat box on a pole, a sign has no words. No collider: you can walk through all of it.
 * assumption: every position, size and colour here. None was seen. The positions are held clear of solids, doors, walk-up
 * rings, stops and streets by cityKitProps.test.ts.
 */
import type { DressPiece, Pt } from './cityDressKit';
import type { PropLayer, PropRule } from './cityKitProps';
import { WORLD_EVENTS, worldEventById, type EventsSaved } from './cityEvents';

/** The props' own colours (keys of the layer's palette). */
export const EVENT_PROP_PALETTE: Readonly<Record<string, string>> = {
  cone: '#F2762E', post: '#3A3F4A', cap: '#2A2D34', lamp: '#FFD98A', lampOff: '#2E2A22',
  bannerA: '#FFC83D', bannerB: '#E0453A', board: '#23324A', band: '#FFC83D',
  mark: '#FFC83D', markDim: '#7C818B', ball: '#E8792B',
};

const o = (dx: number, dz: number): Pt => ({ x: ['mid', dx], z: ['mid', dz] });
const HERE = { at: o(0, 0) } as const;

/** A cone: a short tapered box. */
const cones = (spots: Extract<DressPiece, { kind: 'bollard' }>['spots']): DressPiece => ({ kind: 'bollard', spots, s: 0.42, h: 0.62, taper: 0.75, col: 'cone' });
/** A row of three cones across the court's end (along z). */
const coneRow: DressPiece = cones({ row: { from: o(0, -2.4), to: o(0, 2.4), n: 3, spread: 'ends' } });
/** A tight stack of three, waiting to be carried. */
const coneStack: DressPiece = cones({ row: { from: o(-0.5, 0), to: o(0.5, 0), n: 3, spread: 'ends' } });
const lantern = (lit: boolean): DressPiece => ({ kind: 'lantern', spots: HERE, pole: { t: 0.14, h: 2.2 }, lamp: { s: 0.4, h: 0.46 }, cap: { s: 0.5, h: 0.16 }, cols: { pole: 'post', lamp: lit ? 'lamp' : 'lampOff', cap: 'cap' } });
const NO_CAP = { cap: null } as const;
const pole = (banner: boolean): DressPiece => ({ kind: 'pole', spots: HERE, t: 0.16, h: 4.2, col: 'post', ...(banner ? { banner: { dx: 0.55, w: 0.9, d: 0.06, y0: 2.7, y1: 4.05, cols: ['bannerA', 'bannerB'] as const } } : {}) });
const board: DressPiece = { kind: 'sign', spots: HERE, post: { t: 0.16, h: 2.6 }, board: { w: 1.6, t: 0.1, y0: 1.5, y1: 2.5 }, band: { h: 0.16 }, cols: { post: 'post', board: 'board', band: 'band' } };
const mark = (col: string): DressPiece => ({ kind: 'paving', x: [['mid', -0.28], ['mid', 0.28]], z: [['mid', -0.28], ['mid', 0.28]], y: 0.045, col });
const star = (col: string): DressPiece => ({ kind: 'rays', angles: [0, 90, 180, 270], r0: 0.15, r1: 1.0, w0: 0.3, w1: 0.03, y: 0.047, col });
/** The ball's stand-in: a small block (the kit has no round shape). */
const ball: DressPiece = { kind: 'bollard', spots: HERE, s: 0.46, h: 0.46, taper: 0.3, col: 'ball' };

/** Where an event stands: `phase` offer (not started), active (`complete` steps done so far), or done (all of them). */
export interface EventPropStage { phase: 'offer' | 'active' | 'done'; complete: number }

const R = (x: number, z: number, piece: DressPiece, lite?: PropRule['lite']): PropRule => ({ at: [x, z], piece, ...(lite !== undefined ? { lite } : {}) });

type Maker = (s: EventPropStage) => PropRule[];
/** One maker per event id (the test holds this list equal to cityEvents.WORLD_EVENTS). The most important rule first. */
export const EVENT_PROPS: Readonly<Record<string, Maker>> = {
  // The Commons Courts' south court is x 306..334, z 35..50; its bleacher x 308..332, z 50.4..53.2; a hoop pole at x 305 and 335.
  'tourney-setup': (s) => {
    const done = s.phase === 'done', out: PropRule[] = [];
    if (s.phase === 'offer') return [R(316, 46, coneStack)];
    if (s.complete >= 1) out.push(R(307.2, 42.5, coneRow));
    if (s.complete >= 2) out.push(R(332.8, 42.5, coneRow));
    out.push(R(317, 50.1, pole(done)), R(323, 50.1, pole(done)));
    if (done) out.push(R(324.2, 50.1, board, false));
    return out;
  },
  // Blossom Park Court is x 242..270, z 88.5..103.5; its own bench x 254.5..257.5, z 105.5..106.1, people seated on it.
  'dunk-coach': (s) => {
    const done = s.phase === 'done', walked = done || s.complete >= 1, jumped = done || s.complete >= 2;
    const out: PropRule[] = [R(250, 96, star(jumped ? 'mark' : 'markDim'))];
    for (const x of [244, 246, 248]) out.push(R(x, 96, mark(walked ? 'mark' : 'markDim')));
    if (done) out.push(R(259, 104.4, pole(true)));
    return out;
  },
  // The square: the fountain is solid over x 601..615, z 1..15; people stand east of it at x 619, z 6..10.
  'runaway-ball': (s) => {
    if (s.phase === 'done') return [R(616, 13.4, ball), R(616, 14.2, cones({ pair: { at: o(0, 0), d: [0.7, 0], sides: [-1, 1] } }))];
    return s.phase === 'offer' || s.complete === 0 ? [R(608, 24.6, ball)] : [];   // picked up: carried, not drawn
  },
  // The strip between the two courts is z 29..35.
  lanterns: (s) => {
    const done = s.phase === 'done', lit = (n: number): boolean => done || s.complete >= n;
    return [R(306, 31.1, lantern(lit(1)), NO_CAP), R(334, 31.1, lantern(lit(2)), NO_CAP), R(320, 49.85, lantern(lit(3)), NO_CAP)];
  },
};

/** What the machine knows that the props read. */
export interface EventPropState {
  /** The event on offer now (not started), or null. */
  offer: string | null;
  /** The event started and the step to do next. */
  active: { id: string; step: number } | null;
  /** Finished today, and ended quietly today (someone else finished the job): both stay set up for the day. */
  done: readonly string[];
}
export const NO_EVENT_PROPS: EventPropState = { offer: null, active: null, done: [] };

/** From the machine's saved state and the event on offer: nothing of yesterday is kept. */
export function eventPropState(saved: Pick<EventsSaved, 'day' | 'done' | 'passed' | 'active'>, day: number, offer: string | null): EventPropState {
  const today = saved.day === day;
  return { offer, active: today && saved.active ? { ...saved.active } : null, done: today ? [...saved.done, ...saved.passed] : [] };
}
/** A short name for a state: the layer is rebuilt only when this changes. Null = nothing to draw. */
export function eventPropKey(s: EventPropState): string | null {
  if (!s.offer && !s.active && !s.done.length) return null;
  return `${s.offer ?? ''}|${s.active ? `${s.active.id}:${s.active.step}` : ''}|${s.done.join(',')}`;
}

/** Every prop rule for a state: the event you are in first, then the one on offer, then what is finished (the data's order). */
export function eventPropRules(s: EventPropState): PropRule[] {
  const out: PropRule[] = [], seen = new Set<string>();
  const add = (id: string | null | undefined, stage: EventPropStage): void => {
    if (!id || seen.has(id) || !worldEventById(id)) return;
    seen.add(id);
    out.push(...(EVENT_PROPS[id]?.(stage) ?? []));
  };
  if (s.active) add(s.active.id, { phase: 'active', complete: Math.max(0, Math.floor(s.active.step)) });
  add(s.offer, { phase: 'offer', complete: 0 });
  for (const e of WORLD_EVENTS) if (s.done.includes(e.id)) add(e.id, { phase: 'done', complete: e.steps.length });
  return out;
}
export const eventPropLayer = (s: EventPropState): PropLayer => ({ palette: EVENT_PROP_PALETTE, rules: eventPropRules(s) });
