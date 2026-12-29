// PLAY HERE, EDIT WHILE PLAYING, AND THUMB-SIZED HANDLES (finish pass phase 9; docs/NEXUS-ROADMAP.md §2.4–§2.5,
// docs/NEXUS-STUDIO.md §16). Pure: no Babylon, no DOM. What it decides:
//
//   - whether this page has the phase-9 Studio at all (two knobs, both 0 = today's Studio; `/studio?live=1` turns both on for
//     one page, which is how the owner tries it on his phone: the feel panel is mounted under /play only, so a knob cannot be
//     flipped on /studio from the panel);
//   - what an edit does to a round that is running: which presentation layers swap into it on the next frame, and which edits
//     the mode cannot take live and so restart the round (said on screen, `RESTART_COPY`);
//   - the routes an editor play must never reach (`NEVER_IN_STUDIO_PLAY`, held by playHere.test.ts and the rig);
//   - the gizmo's size on a touch screen.

import { feel } from '../feel-panel/feel';
import type { StudioVenueExport } from './exportVenue';

/** Knob `studio.playHere` (lib/feel-panel/knobs.ts). 0 = today: the Studio has Play-test only (a new tab or the game's own page). */
export const STUDIO_PLAY_HERE = 0;
/** Knob `studio.touchGizmo`. 0 = today: Babylon's gizmo at its mouse size on every screen. */
export const STUDIO_TOUCH_GIZMO = 0;

/**
 * The gizmo on a touch screen (NEW numbers, flagged; measured on the rig at 390 × 844, docs/NEXUS-STUDIO.md §16.3). Babylon's
 * gizmo keeps a constant size on screen; `scaleRatio` multiplies it (1 = today), the manager's `thickness` widens every handle's
 * grab collider (2 = today's), and the position gizmo's plane handles let a thumb drag a thing along the ground in one go.
 */
export const TOUCH_GIZMO_SCALE = 2;
export const TOUCH_GIZMO_THICKNESS = 4;
/**
 * Thumb pads (measured on the rig: at scale 2 and thickness 4 Babylon's own grab colliders leave a thumb 9–18 px squares, since
 * the manager's thickness widens a collider by a third at most; widening the colliders themselves made them bury each other at
 * the centre). So each handle gets its own invisible pad, apart from the others, in the gizmo's own units (it keeps its size
 * on screen): a ball of radius `TOUCH_PAD_R` at the centre that drags along the ground, one past the up arrow's tip
 * (`TOUCH_TIP_AT` up), a ball on the uniform-scale handle, and a rotate ring `TOUCH_RING_WIDEN` times as thick. The x and z
 * arrows step aside on touch: pads past their tips measured 30–54 px, the z arrow (pointing at the camera) foreshortened and
 * cut by the phone's short 3D view; the ground pad moves along both, and the phone bar's nudge buttons step along one.
 */
export const TOUCH_PAD_R = 0.056;
export const TOUCH_TIP_AT = 0.17;
export const TOUCH_RING_WIDEN = 2;
export const TOUCH_UNIFORM_PAD = 0.06;
/** A thumb's target (WCAG 2.5.5 and the phone bar's own 44 px buttons): the rig holds every touch handle at least this wide. */
export const THUMB_PX = 44;

export interface Phase9Flags { playHere: boolean; touchGizmo: boolean }

/** Which phase-9 features this page has. `?live=1` turns both on for this page only; otherwise each knob decides (0 = off). */
export function phase9Flags(search: string | null | undefined): Phase9Flags {
  let page = false;
  try { page = new URLSearchParams(search ?? '').get('live') === '1'; } catch { page = false; }
  return {
    playHere: page || feel('studio.playHere', STUDIO_PLAY_HERE) >= 1,
    touchGizmo: page || feel('studio.touchGizmo', STUDIO_TOUCH_GIZMO) >= 1,
  };
}

/** The gizmo's two numbers for this screen: touch-sized only with the knob on AND a touch screen (or the phone layout). */
export interface GizmoSize { scaleRatio: number; thickness: number; planar: boolean; padR: number; tipAt: number; ringWiden: number; uniformPad: number }
export function gizmoSize(o: { touchGizmo: boolean; touch: boolean }): GizmoSize {
  return o.touchGizmo && o.touch
    ? { scaleRatio: TOUCH_GIZMO_SCALE, thickness: TOUCH_GIZMO_THICKNESS, planar: true, padR: TOUCH_PAD_R, tipAt: TOUCH_TIP_AT, ringWiden: TOUCH_RING_WIDEN, uniformPad: TOUCH_UNIFORM_PAD }
    : { scaleRatio: 1, thickness: 2, planar: false, padR: 0, tipAt: 0, ringWiden: 1, uniformPad: 0 };
}

// ── edit while playing ────────────────────────────────────────────────────────────────────────────────────────────────

/** The presentation layers a running round takes on its next frame (runtime.ts mountStudioExtras' `swap`). */
export type LiveLayer = 'meshy' | 'fixtures' | 'decals' | 'crowd' | 'weather' | 'scripts' | 'buildings';
export const LIVE_LAYERS: readonly LiveLayer[] = ['meshy', 'fixtures', 'decals', 'crowd', 'weather', 'scripts', 'buildings'];

/**
 * Why a running round restarts. Each is something the MODE built once, at the start of the round:
 *   mood   the light rig, the post chain and the sky light are built from the mood when the round mounts (NEXUS-STUDIO §4.3);
 *   court  a different spec or target is a different mode or court;
 *   look   the sky, ground, surround and dressing are the venue the mode mounted and may hold (the cage glass, the court lines);
 *   cast   the cast is the hero's look, seated before the hero spawns (RIG-ADJACENT: a re-spawn is a new body on the rig).
 */
export type RestartWhy = 'mood' | 'court' | 'look' | 'cast';

/** What the Studio says over the game when it restarts the round (one line; the round is the mode's own word for a run). */
export const RESTART_COPY: Readonly<Record<RestartWhy, string>> = {
  mood: 'New mood: the round restarted, because the light is built when a round starts.',
  court: 'New court: the round restarted.',
  look: 'New sky, ground or dressing: the round restarted, because the mode builds its venue when a round starts.',
  cast: 'New player look: the round restarted, so the player is dressed from the start.',
};

export interface LivePlan {
  /** Swap these into the running round (none: nothing it draws changed). */
  swap: LiveLayer[];
  /** Restart the round instead (and say why); null = it plays on. */
  restart: RestartWhy | null;
  /** Taken at the next round's start, not now (the intro has already played; replays read the angles when they cut). */
  later: Array<'intro' | 'replayAngles'>;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Pure: what `next` does to a round running `prev`. The same per-layer diff the editor's viewport uses (viewport.ts
 *  changedLayers), plus the scripts, which only a running mode runs. */
export function livePlan(prev: StudioVenueExport, next: StudioVenueExport): LivePlan {
  const later: LivePlan['later'] = [];
  if (prev.intro !== next.intro) later.push('intro');
  if (!same(prev.replayAngles, next.replayAngles)) later.push('replayAngles');
  if (prev.spec !== next.spec || prev.target !== next.target) return { swap: [], restart: 'court', later };
  if (prev.mood !== next.mood) return { swap: [], restart: 'mood', later };
  // the glossy floor is the floor's look (GlossyFloor reads it when the venue is captured, at the round's start)
  if (!same([prev.look, prev.baseDressing, prev.kit, prev.glossyFloor], [next.look, next.baseDressing, next.kit, next.glossyFloor])) return { swap: [], restart: 'look', later };
  if (!same(prev.cast ?? null, next.cast ?? null)) return { swap: [], restart: 'cast', later };
  const swap = new Set<LiveLayer>();
  if (!same(prev.meshy, next.meshy)) swap.add('meshy');
  if (!same(prev.fixtures, next.fixtures)) swap.add('fixtures');
  if (!same(prev.decals, next.decals)) swap.add('decals');
  if (!same(prev.crowd, next.crowd)) swap.add('crowd');
  if (!same(prev.weather, next.weather)) swap.add('weather');
  if (!same(prev.buildings ?? [], next.buildings ?? [])) swap.add('buildings');   // lane/homes-cities
  if (!same(prev.scripts ?? [], next.scripts ?? [])) swap.add('scripts');
  // the subject mark centres the fixtures' lights: a fixtures re-capture takes it
  if (!same(prev.subject, next.subject)) swap.add('fixtures');
  return { swap: LIVE_LAYERS.filter((l) => swap.has(l)), restart: null, later };
}

// ── never a real session ───────────────────────────────────────────────────────────────────────────────────────────

/**
 * Routes an editor play must never reach (the roadmap's "never a real session": no session, no arena, no wallet, no score, no PRQ).
 * The rig fails the session on any request matching one; playHere.test.ts holds the play path's imports off every module that
 * posts to them.
 */
export const NEVER_IN_STUDIO_PLAY: readonly RegExp[] = [
  /\/api\/sessions(\/|\?|$)/, /\/api\/arena(\/|\?|$)/, /\/api\/wallet/, /\/api\/[^?]*score/i, /\/api\/challenge\//,
  /\/api\/signature(\/|\?|$)/, /\/api\/v1\/mp\//, /\/api\/story\/complete/, /\/api\/prq/i, /\/api\/leaderboard/i,
];

/** Does `url` hit a route an editor play must never reach? */
export function forbiddenInStudioPlay(url: string): boolean {
  let path = url;
  try { path = new URL(url, 'http://x').pathname + new URL(url, 'http://x').search; } catch { /* a bare path */ }
  return NEVER_IN_STUDIO_PLAY.some((re) => re.test(path));
}

/** Is this page the Studio (the only page that may hand a mode an in-memory venue)? */
export function isStudioPath(pathname: string | null | undefined): boolean {
  const p = (pathname ?? '').replace(/\/+$/, '');
  return p === '/studio' || p.startsWith('/studio/');
}
