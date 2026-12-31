// courtWatchers — a handful of people watching the 1v1 and 3v3 courts from the sidelines (lane/watchers, 2026-12-05).
//
// Owner, card 2026-12-05 02:39 UTC: "People watching around the 1v1 and 3v3 courts" → "Yes, add watchers" ("Living courts: a handful
// of animated watchers at the sidelines (not the stands removed in September). Kept inside each court's phone limits.") — and "Keep"
// for the crowd reactions (art.crowdReactions), so they answer the same plays the Dunk's and 3-Point's stands do.
//
// NOT STANDS. The owner took the baseline stands off every basketball court on 2026-09-05: the dark stepped stand read as a black bar
// behind the hoop in every frame (venueSpecs basketball_dunk). These are a few people on their feet, in twos and threes, at the far
// sideline and the baseline corners — never behind the board, never on the side the play camera stands on, never on the court.
//
// THE BODIES are the crowd's own (crowdBake: the Meshy spectators, baked into a vertex-animation texture, one thin-instanced draw a
// watcher) on every tier — a phone too: the owner's Venice answer (2026-11-18) was "phones get 4–6 real 3D watchers, not cut-outs".
// Each watcher is its own block (its own draw), so one can be put away on its own: the LENS GUARD hides a watcher the moment the
// camera stands in it or looks at the play through it (a replay's side angle, the follow camera a player can switch to), and shows it
// again when the view is clear. Nobody here is pickable, casts a shadow, wears the ink, or is seen by the camera's occlusion probe
// (crowdStands' quarantine): the ball, the players and the camera never meet them.
//
// THE PLAYS come the way the stands hear them (modeCrowd): the Game-Breaker meter's reports, named (a dunk, a block, a make) with
// art.crowdReactions on, and the mic's calls through crowdLife's registry ('game.make', 'game.dunk', 'game.block', 'game.win' …).
// The end of the game brings them up applauding until the mode is torn down.
//
// Knobs (0 = the courts exactly as they were: nothing is built): `art.courtWatchers` (on/off), `art.courtWatchersDesktop` (how many on
// desktop and TV), `art.courtWatchersPhone` (how many on a phone), `art.courtWatchersPhoneBodies` (how many bodies, and draws, on a
// phone). Presentation only: nothing here reads or writes a score, a timer, a
// rule, a body or a camera; it reads where the camera is and hides its own meshes.

import { Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Observer, Scene } from '@babylonjs/core';
import type { ModeContext } from '../../core/ModeHarness';
import { feel } from '../../../feel-panel/feel';
import { motionPolicy } from '../../../a11y/reducedMotion';
import { crowdShareVatOn, mountCrowd, CROWD_MESH, type CrowdHandle } from './crowdStands';
import type { CrowdVenue, Seat } from './crowdLayout';
import { rand01 } from './crowdLayout';
import { crowdReactionsOn, reactionForEvent, registerStands } from './crowdLife';
import { EVENT_WEIGHT, reactionFor, reactionForTier } from './modeCrowd';

/** `art.courtWatchers`: 1 = the watchers round the 1v1 and 3v3 courts (owner card 2026-12-05: "Yes, add watchers"); 0 = the empty courts. */
export const COURT_WATCHERS = 1;
/** `art.courtWatchersDesktop`: how many stand round the court on desktop and TV (new look number; the art plan's bar: ≥ 8). */
export const COURT_WATCHERS_DESKTOP = 8;
/** `art.courtWatchersPhone`: how many on a phone (new look number; the art plan's bar ≥ 3, the Venice answer 4–6). On a phone they are
 *  drawn as COURT_WATCHERS_PHONE_BODIES blocks (one draw and one active mesh each); the bake's maps are ~3 MB of the row's texture
 *  memory — measured against both phone rows. */
export const COURT_WATCHERS_PHONE = 4;
/** The most spots a court has (the knobs' max). */
export const MAX_WATCHERS = 10;

export type CourtKind = 'onevone' | 'threevthree';

/** A watcher's spot, in the mode's own court frame (the rim at (0, 3.05, −0.6), the play out along +z). */
export interface WatcherSpot { x: number; z: number }

/**
 * The court each mode plays, and what stands round it (read off the modes and the dressing, then checked on the rig):
 *  - 1v1: OneVOneMode clamps every body to |x| ≤ 7.2, z ≤ 14.5 (COURT_HALF_WIDTH / COURT_DEPTH); the baseline is 1.575 m behind the rim.
 *  - 3v3: ThreeVThreeMode clamps to |x| ≤ 8, z 0.5..15, and the streetball cage stands at |x| 9.6, z −2.7..17.8 (streetballDressing CAGE):
 *    its watchers stand outside the wire.
 *  - Both: the high view (HighSidelineCam, ships on in both) stands off the +x sideline, behind the play (+z): the watchers keep to the
 *    FAR (−x) sideline and the two baseline corners, so the lens never has one between it and the court. At Venice the boardwalk rail
 *    already stands on the +x apron (veniceBoardwalk).
 */
export const COURT_LINES: Record<CourtKind, { halfW: number; zNear: number; zFar: number; baselineZ: number }> = {
  onevone: { halfW: 7.2, zNear: -2.175, zFar: 14.5, baselineZ: -2.175 },
  threevthree: { halfW: 8, zNear: 0.5, zFar: 15, baselineZ: -2.175 },
};
/** Where everyone looks: the top of the key (the play's middle). */
export const WATCH_FOCUS: WatcherSpot = { x: 0, z: 4.5 };

/**
 * The spots, in the order they are filled (a phone takes the first few): a pair at the far sideline by the key, a corner behind the
 * far baseline (|x| ≥ 6: seen from the high view a board's width and more off the backboard, never over it — measured on the first
 * 3v3 picture at |x| 5.2–6.2 they read close beside it), the far sideline's middle, the near baseline corner, then each group's partner and the far sideline deep. Each spot is
 * ≥ 2.2 m from every location's trees (courtLocations COURT_TREE_SPOTS, Canopy's ×1.25), lamps and the 3v3 cage's poles, and on ground
 * at every location that has ground there (Venice's apron reaches |x| 11; Blossom and Canopy lay a disc; the rooftop's slab is ±13).
 */
export const WATCHER_SPOTS: Record<CourtKind, readonly WatcherSpot[]> = {
  onevone: [
    { x: -9.8, z: 1.6 }, { x: -7.0, z: -3.7 }, { x: -9.9, z: 7.8 }, { x: 6.6, z: -3.8 },
    { x: -10.3, z: 1.0 }, { x: -6.1, z: -4.2 }, { x: -10.4, z: 8.5 }, { x: -9.8, z: 11.8 },
    { x: 7.4, z: -4.4 }, { x: -10.2, z: 12.6 },
  ],
  threevthree: [
    { x: -10.7, z: 1.2 }, { x: -7.0, z: -3.8 }, { x: -10.7, z: 6.8 }, { x: 6.6, z: -3.9 },
    { x: -11.2, z: 0.6 }, { x: -6.1, z: -4.3 }, { x: -11.2, z: 7.5 }, { x: -10.7, z: 14.8 },
    { x: 7.4, z: -4.5 }, { x: -11.1, z: 15.6 },
  ],
};

/** Locations with no ground off the court (Orbit's court floats in space): no watchers there. `assumption:` people standing on the
 *  starfield would read as a bug, not a crowd. */
export const NO_GROUND_LOCATIONS: ReadonlySet<string> = new Set(['orbit']);

/** Pure: how many watchers a court gets, from the knobs, the tier and the location (0 = none: the court as before). */
export function watcherCount(tier: string | undefined, location: string | undefined, knobs: { on: number; desktop: number; phone: number }): number {
  if (!(knobs.on >= 0.5)) return 0;
  if (location && NO_GROUND_LOCATIONS.has(location)) return 0;
  const n = tier === 'mobile' ? knobs.phone : knobs.desktop;
  return Math.max(0, Math.min(MAX_WATCHERS, Math.floor(Number.isFinite(n) ? n : 0)));
}

/** The knobs as the panel holds them now. */
export function watcherKnobs(): { on: number; desktop: number; phone: number } {
  return {
    on: feel('art.courtWatchers', COURT_WATCHERS),
    desktop: feel('art.courtWatchersDesktop', COURT_WATCHERS_DESKTOP),
    phone: feel('art.courtWatchersPhone', COURT_WATCHERS_PHONE),
  };
}

/** `art.courtWatchersPhoneBodies`: on a phone the watchers wear this many bodies and are drawn as that many blocks (one draw each),
 *  the bodies alternating spot by spot so no two neighbours are the same figure. Measured: 3v3's sideways worst frame was 208 draws of
 *  its 208 with four blocks (204 without the watchers); with two it holds two in hand. New perf number. Desktop and TV: a block each. */
export const COURT_WATCHERS_PHONE_BODIES = 2;

/** The stand id a block is drawn under (`__crowd_<id>_<body>`): one block, one draw — one watcher, or on a phone one body's watchers. */
export const watcherStand = (i: number): string => `cw${i}`;
const STAND_RE = new RegExp(`^${CROWD_MESH}cw(\\d+)_`);
/** Which block a crowd mesh draws (null: not a watcher's). */
export function watcherOfMesh(name: string): number | null { const m = STAND_RE.exec(name); return m ? Number(m[1]) : null; }

/** Pure: the first `n` watchers of a court as crowd seats — standing, turned most of the way toward the play with a person's own angle.
 *  `bodies` absent (desktop, TV): each its own body in turn and its own block. `bodies` k (a phone): the bodies 0..k−1 alternate spot by
 *  spot and each body's watchers share one block. The bake loads only the bodies worn. Deterministic. */
export function watcherSeats(kind: CourtKind, n: number, bodies?: number): Seat[] {
  const spots = WATCHER_SPOTS[kind].slice(0, Math.max(0, Math.min(MAX_WATCHERS, n)));
  const k = bodies === undefined ? undefined : Math.max(1, Math.min(5, Math.floor(Number.isFinite(bodies) ? bodies : 1)));
  return spots.map((s, i) => {
    const toFocus = Math.atan2(WATCH_FOCUS.x - s.x, WATCH_FOCUS.z - s.z);
    const yaw = toFocus + (rand01(37, i + 1) - 0.5) * 0.5;   // a person's own angle, ±0.25 rad
    const body = k === undefined ? i % 5 : i % k;
    return {
      stand: watcherStand(k === undefined ? i : body), pos: [s.x, 0, s.z], yaw, posture: 'standing', row: 0, along: spots.length > 1 ? i / (spots.length - 1) : 0,
      body, phase: rand01(41, i + 1), dist: 0,
    };
  });
}

/** The crowd venue the watchers are mounted with: no stands (the seats are laid here), the play's middle as the focus. */
export function watcherVenue(): CrowdVenue {
  return { stands: [], focus: [WATCH_FOCUS.x, 1, WATCH_FOCUS.z], eye: [6, 6.8, 13], camera: { at: [0, 0, -1e6], into: [0, 1], margin: 0 } };
}

// ── the lens guard ──────────────────────────────────────────────────────────────────────────────────────────────────────

export interface P3 { x: number; y: number; z: number }
/** A watcher as the guard sees it: a standing body, a vertical capsule this wide and tall over its spot. */
export const WATCHER_BODY = { radius: 0.45, height: 2.0 } as const;
/** The camera this close to a watcher (horizontally, below head height + 1 m) is in the crowd: the watcher is put away. */
export const LENS_NEAR_M = 2.2;
/** A hidden watcher comes back once the camera is this much further off / the view this much clearer (no flicker at the edge). */
export const LENS_HYSTERESIS_M = 0.4;

/** Pure: does a watcher at `w` stand in the camera's way — the eye inside the crowd, or the line from the eye to what it looks at passing
 *  through the watcher's body? `pad` widens the body (the hysteresis: a hidden watcher needs a clearer view to come back). */
export function blocksView(eye: P3, target: P3, w: WatcherSpot, pad = 0): boolean {
  const r = WATCHER_BODY.radius + pad, h = WATCHER_BODY.height + pad;
  if (Math.hypot(eye.x - w.x, eye.z - w.z) < LENS_NEAR_M + pad && eye.y < h + 1) return true;
  const N = 24;
  for (let i = 1; i < N; i++) {
    const t = i / N;
    const x = eye.x + (target.x - eye.x) * t, y = eye.y + (target.y - eye.y) * t, z = eye.z + (target.z - eye.z) * t;
    if (y >= 0 && y <= h && Math.hypot(x - w.x, z - w.z) < r) return true;
  }
  return false;
}

// ── the mount ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const FORWARD = new Vector3(0, 0, 1);

export interface CourtWatchers {
  readonly kind: CourtKind;
  readonly count: number;
  readonly crowd: CrowdHandle;
  /** How many are put away by the lens guard right now. */
  hidden(): number;
  dispose(): void;
}

/** Mount the watchers round a court (hoopsCourt, in the mode's load()). Null when the knobs, the tier or the location give none — and
 *  then nothing at all is built (the court exactly as before). A crowd that cannot build never takes the mode down. */
export function mountCourtWatchers(ctx: Pick<ModeContext, 'scene' | 'momentum' | 'phase'> & { location?: string }, kind: CourtKind, minX = -Infinity): CourtWatchers | null {
  const scene: Scene = ctx.scene;
  const tier = (scene.metadata as { felTier?: string } | null)?.felTier;
  const n = watcherCount(tier, ctx.location, watcherKnobs());
  if (n <= 0) return null;
  const phone = tier === 'mobile';
  const seats = watcherSeats(kind, n, phone ? feel('art.courtWatchersPhoneBodies', COURT_WATCHERS_PHONE_BODIES) : undefined);
  for (const st of seats) st.pos[0] = Math.max(st.pos[0], minX);   // lane/rich-venice: that court's fence stands at x -11.3 (absent: nobody moves)
  let crowd: CrowdHandle;
  // tier 'desktop' on every device: real baked bodies on a phone too (the owner's "not cut-outs"); a handful costs one draw each
  try { crowd = mountCrowd(scene, watcherVenue(), { seats, tier: 'desktop', bodies: Math.min(5, new Set(seats.map((x) => x.body)).size), reduced: () => motionPolicy().reduced, shareVat: crowdShareVatOn() }); }   // lane/perf-carry: crowd.shareVat
  catch (e) { console.warn('[FEL-WATCHERS] not mounted', (e as Error)?.message ?? e); return null; }

  // the plays: the meter's reports (named with art.crowdReactions on), its rise to ON FIRE, the mic's calls (the registry), the end
  const offReport = ctx.momentum?.onReport?.((e) => {
    const r = crowdReactionsOn() ? reactionForEvent(e, e.weight ?? EVENT_WEIGHT[e.kind]) : reactionFor(e);
    if (r) crowd.react(r.kind, r.strength);
  }) ?? (() => {});
  const offTier = ctx.momentum?.onTierChange?.((next, prev) => { const r = reactionForTier(next, prev); if (r) crowd.react(r.kind, r.strength); }) ?? (() => {});
  const offLife = registerStands(scene, crowd);
  const endWatch: Observer<Scene> | null = typeof ctx.phase === 'function' ? scene.onBeforeRenderObservable.add(() => {
    if (ctx.phase() !== 'ended') return;
    crowd.react('finish', 0.5);
    scene.onBeforeRenderObservable.remove(endWatch);
  }) : null;

  let disposed = false;
  // the lens guard: once the blocks have landed, each frame after the camera has moved and before the meshes are picked
  const blocks: { mesh: AbstractMesh; spots: WatcherSpot[]; hidden: boolean }[] = [];
  let guard: Observer<Scene> | null = null;
  void crowd.ready.then((ok) => {
    if (!ok || disposed) return;
    for (const m of crowd.meshes()) {
      const g = watcherOfMesh(m.name);
      if (g === null) continue;
      const spots = seats.filter((st) => st.stand === watcherStand(g)).map((st) => ({ x: st.pos[0], z: st.pos[2] }));
      if (spots.length) blocks.push({ mesh: m, spots, hidden: false });
    }
    const eye: P3 = { x: 0, y: 0, z: 0 }, at: P3 = { x: 0, y: 0, z: 0 };
    guard = scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
      const cam = scene.activeCamera;
      if (!cam) return;
      const p = cam.globalPosition ?? cam.position;
      eye.x = p.x; eye.y = p.y; eye.z = p.z;
      const t = (cam as unknown as { getTarget?: () => P3 }).getTarget?.();
      if (t) { at.x = t.x; at.y = t.y; at.z = t.z; }
      else { const f = cam.getDirection(FORWARD); at.x = eye.x + f.x * 10; at.y = eye.y + f.y * 10; at.z = eye.z + f.z * 10; }
      for (const b of blocks) {
        const pad = b.hidden ? LENS_HYSTERESIS_M : 0;
        const hide = b.spots.some((w) => blocksView(eye, at, w, pad));   // a phone's block puts its watchers away together
        if (hide === b.hidden) continue;
        b.hidden = hide;
        b.mesh.setEnabled(!hide);
      }
    });
  });
  if (process.env.NODE_ENV === 'development') (scene.metadata ??= {}).felWatchers = crowd;   // the capture rig stages reactions through it

  return {
    kind, count: seats.length, crowd,
    hidden: () => blocks.filter((b) => b.hidden).length,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      offReport(); offTier(); offLife();
      if (endWatch) scene.onBeforeRenderObservable.remove(endWatch);
      if (guard) scene.onBeforeActiveMeshesEvaluationObservable.remove(guard);
      crowd.dispose();
      const md = scene.metadata as { felWatchers?: unknown } | null;
      if (md?.felWatchers === crowd) delete md.felWatchers;
    },
  };
}
