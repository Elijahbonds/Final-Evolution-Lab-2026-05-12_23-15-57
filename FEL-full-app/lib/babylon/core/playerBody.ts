// PLAYER BODY (lane/hero-closet, 2026-12-24; owner: "Are the new characters/models in all modes and the ones in the builder? Same model on
// your profile page and the same model demoing workouts?") — ONE answer to "which body does this player wear HERE". Every door that shows a
// player themself asks `bodyFor`: the modes (CharacterLibrary.spawn), the profile, the Closet, the Creator, the workouts, the motion lessons,
// the venue Studio's cast (it answers for the mode it previews) and the early download (lib/library/demoWarm.ts). No screen has a rule of its own, so no two can disagree:
// playerBody.test.ts fails if one is given one.
//
// The answer is: today's body (demoModels.planPlayerBody, unchanged), or the finished one where the PLACE has been checked with it
// (HERO_PLACES) and the whole of the player's look shows on it (heroOneWho.ts). `art.heroOne` 0 = today's body everywhere.
//
// No Babylon and no fetch here: the early download runs before either.

import { feel } from '../../feel-panel/feel';
import { NO_DEMO_MODEL_FLAGS, planPlayerBody, type DemoModelFlags, type PlayerBodyContext } from './demoModels';
import { HERO_ONE } from './heroOneSwitch';
import { canFor, heroOneFor, type HeroCan, type HeroVerdict } from './heroOneWho';
import type { HeroBodyKind } from './heroBody';
import type { PlayerIdentity } from './playerIdentity';
import { ownerOneUrl, readOwnerOne } from './ownerOne';

export { HERO_ONE } from './heroOneSwitch';
export const HERO_ONE_URL = '/models/players/hero-one/hero-one.glb';
export const HERO_ONE_MOBILE_URL = '/models/players/hero-one/hero-one.mobile.glb';
/** The finished woman (docs/CAST-ONE.md). */
export const HERO_WOMAN_URL = '/models/players/cast-one/cast-one.glb';
export const HERO_WOMAN_MOBILE_URL = '/models/players/cast-one/cast-one.mobile.glb';
/** The modes the preview value (1) reaches: the finished body as made, whoever plays. */
export const HERO_ONE_MODES: readonly string[] = ['onevone'];

/** 'on'  checked with the finished body: value 2 shows it there.
 *  'try' the door asks the rule, but the place has not been looked at and measured with it: only value 3 shows it there.
 *  'no'  something in the place does not fit it yet: today's body at every value. `needs` is what. */
export interface HeroPlace { state: 'on' | 'try' | 'no'; needs: string }
const on = (needs = ''): HeroPlace => ({ state: 'on', needs }), wait = (needs: string): HeroPlace => ({ state: 'try', needs }), no = (needs: string): HeroPlace => ({ state: 'no', needs });
const LOOK = 'the pictures and the phone rows, today and new';
const OUTFIT = 'its own outfit on this body: a basketball kit is wrong here';
const FROZEN = 'nothing: the Physics Arena stays as it is';
/** The modes the owner locked (the dunk contests 2026-12-28, Karate Endless 2026-12-29: "exactly as it is"): no finished body, player or opponent, at any value. */
export const LOCKED_MODES: readonly string[] = ['dunk', 'dunkduel', 'karate'];
const LOCKED = 'nothing: the owner locked it as it is';

/** The screens that show a player themself outside a match (a scene says which it is: `metadata.felPlace`). */
export const HERO_SCREENS = ['profile', 'closet', 'creator', 'workouts', 'lesson'] as const;
export type HeroScreen = (typeof HERO_SCREENS)[number];

/** Every screen and every mode of the registry (the doors test holds the list complete). docs/HERO-CLOSET.md section 6 is this table in words. */
export const HERO_PLACES: Readonly<Record<string, HeroPlace>> = {
  // (the Closet's paint and parts tools and the Muscles tab ask for today's body: they work on its bare skin)
  profile: on(), closet: on(), creator: on(), workouts: on(),
  lesson: wait(`${LOOK}; the move's hands and feet checked`),
  onevone: on(),
  threevthree: on(), threepoint: on(), dunk: no(LOCKED), dunkduel: no(LOCKED),
  carnival: wait(LOOK),
  venice_hub: wait(LOOK), city: wait(LOOK), adventure: wait(`${LOOK}; what he carries sits on today's measurements`), adventure_br: wait(`${LOOK}; what he carries sits on today's measurements`),
  coast_zone: wait(LOOK), sanctuary: wait(LOOK),
  karate: no(LOCKED), karate_vs: no(OUTFIT), 'karate-vs': no(OUTFIT), showdown: no(OUTFIT), duel: no(OUTFIT), mixedcombat: no(OUTFIT),
  football: no(OUTFIT), soccer: no(OUTFIT), penalty: no(OUTFIT), baseball: no(OUTFIT), derby: no(OUTFIT), tennis: no(OUTFIT), volleyball: no(OUTFIT), golf: no(OUTFIT),
  sprint: no(OUTFIT), freerun: no(OUTFIT), dance: no(OUTFIT), surf: no(OUTFIT), skateboard: no(OUTFIT), snowboard: no(OUTFIT), snowboard_slalom: no(OUTFIT), bigair: no(OUTFIT),
  aeroaces: no('a seat and a harness fitted to this body'), velocitykart: no('a seat and the wheel fitted to this body'),
  tiebreak: no(OUTFIT), who_scene_it: no('nothing: no body of yours in it'), brainbrawl: no('nothing: no body of yours in it'),
  physics_arena: no(FROZEN), physics_arena_3v3: no(FROZEN), physics_arena_soccer: no(FROZEN), physics_arena_soccer_3v3: no(FROZEN), physics_arena_3pt: no(FROZEN),
};

/** art.heroOne: the page's own ?art.heroOne=, else the panel's or the shipped value. */
export function readHeroOne(): number {
  try { const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('art.heroOne'); if (q && Number.isFinite(Number(q))) return Number(q); } catch { /* no address to read */ }
  return feel('art.heroOne', HERO_ONE);
}
/** Pure: is the finished body shown in this place at this value? */
export function heroOneHere(place: string | null | undefined, on: number): boolean {
  if (!(on >= 0.5) || !place || LOCKED_MODES.includes(place)) return false;
  if (on < 1.5) return HERO_ONE_MODES.includes(place);
  const s = Object.prototype.hasOwnProperty.call(HERO_PLACES, place) ? HERO_PLACES[place].state : 'no';
  return s === 'on' || (s === 'try' && on >= 2.5);
}
/** Pure: the finished body's file for this place and device, or null (knob off, another place). */
export function heroOneUrl(place: string | null | undefined, tier: string | null | undefined, on: number): string | null {
  return heroOneHere(place, on) ? (tier === 'mobile' ? HERO_ONE_MOBILE_URL : HERO_ONE_URL) : null;
}
export function isHeroOneUrl(url: string | null | undefined): boolean { return url === HERO_ONE_URL || url === HERO_ONE_MOBILE_URL; }

/** Where a scene is: the screen it says it is, else its mode. */
export function placeOf(scene: { metadata?: unknown } | null | undefined): string | null {
  const m = scene?.metadata as { felPlace?: unknown; felModeId?: unknown } | null | undefined;
  return typeof m?.felPlace === 'string' ? m.felPlace : typeof m?.felModeId === 'string' ? m.felModeId : null;
}

export interface BodyAsk {
  /** the player's look (null: not known) */
  id: PlayerIdentity | null;
  /** the server's word on the body, for a caller that has only that (the early download); `id` wins */
  kind?: HeroBodyKind | null;
  place: string | null | undefined;
  tier: string | null | undefined;
  /** art.heroOne (read here when left out) */
  on?: number;
  /** art.ownerOne (read here when left out) */
  own?: number;
  context?: PlayerBodyContext;
  flags?: DemoModelFlags;
  /** this device can recolour the finished body (heroOnePaint.canPaint) */
  paint?: boolean;
  /** the look is being edited: the finished body is put on ready to be changed, never "as made" */
  live?: boolean;
  /** today's body only: a second body in the player's look, or a look the finished body already turned down */
  today?: boolean;
  can?: HeroCan;
}
export interface BodyAnswer {
  /** the file to load (today's: the full file, the spawn applies the device's own; the finished one: the device's) */
  url: string;
  /** the file if that one will not load; null = nothing to fall back to */
  fallback: string | null;
  finished: boolean;
  /** how the finished body is worn; null on today's body */
  wear: HeroVerdict['wear'];
  /** why today's body, when the place could have shown the finished one */
  why: string[];
}

/** THE ANSWER. Pure for a given `on`. */
export function bodyFor(a: BodyAsk): BodyAnswer {
  const plan = planPlayerBody({ kind: a.id?.body ?? a.kind ?? 'kit-male', context: a.context ?? 'other', flags: a.flags ?? NO_DEMO_MODEL_FLAGS });
  const today: BodyAnswer = { url: plan.url, fallback: plan.fallback, finished: false, wear: null, why: [] };
  // lane/owner-one (art.ownerOne, 0 = never): the scan's own account, as made, in every place the scan stands but the Physics Arena
  const own = a.today || (a.context ?? 'other') !== 'other' ? null : ownerOneUrl(a.id?.body ?? a.kind, a.tier, a.own ?? readOwnerOne(), !!a.place && Object.prototype.hasOwnProperty.call(HERO_PLACES, a.place) && HERO_PLACES[a.place].needs === FROZEN);
  if (own) return { url: own, fallback: plan.url, finished: true, wear: 'own', why: [] };
  const v = a.on ?? readHeroOne(), one = a.today ? null : heroOneUrl(a.place, a.tier, v);
  if (!one) return today;
  if (v < 1.5) return { url: one, fallback: plan.url, finished: true, wear: 'own', why: [] };
  const can = a.can ?? canFor(a.id?.body), who = heroOneFor(a.id, can, { paint: a.paint });
  if (!who.wear) return { ...today, why: who.why };
  const url = can.sex === 'kit-female' ? (a.tier === 'mobile' ? HERO_WOMAN_MOBILE_URL : HERO_WOMAN_URL) : one;
  return { url, fallback: plan.url, finished: true, wear: a.live && a.paint !== false ? 'dress' : who.wear, why: [] };
}
