// crowdLife — the court crowds that already exist react to the plays (lane/art-courts, art plan phase 5, 2026-12-04; knob
// `art.crowdReactions`, docs/PLAN-ART-10PHASE.md "Phase 5": "the crowd reacting on every make").
//
// Two crowds stand round the hoops courts today, and neither heard most plays:
//   · the STANDS (crowdStands: the Dunk's boardwalk and the 3-Point's bleacher — baked 3D fans on desktop, cards on a phone) heard
//     only the Game-Breaker meter (modeCrowd): any play was a "cheer" or a "groan" sized by its weight;
//   · the Venice RAIL (Onlookers, veniceBoardwalk: a few roster bodies on the boardwalk's inner edge, on every hoops mode at Venice)
//     heard nothing at all: "this is scenery", its own comment said.
// With the knob on, both are told what kind of play it was: a make, a dunk, a block, a buzzer (crowdReact.ts' four new reactions, built
// from the ten baked clips; no new art). The plays come from the one place every hoops mode already names them: its mic (ModeMic.say:
// 'game.make', 'game.dunk', 'game.block', 'three.buzzer', …), the same calls that start the commentary — so the stands move on the
// play the booth calls, and nothing in a mode file changed. The meter's reports are mapped the same way (modeCrowd).
//
// NO NEW WATCHERS. Whether people stand round the 1v1 and 3v3 courts is the owner's open question (card d1-watchers): this only
// makes the crowds that are already there react. Presentation only: nothing here reads or writes a score, a timer or a tuned number.
// The knob off: the registry still fills, and nothing is ever sent (the crowds are exactly as before).

import type { Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import type { MomentumEvent } from '../../core/MomentumBus';
import type { ReactionKind } from './crowdReact';

/** art.crowdReactions's shipped value: 1 = the eight reactions and the rail cheering; 0 = the crowds as before. */
export const CROWD_REACTIONS_ON = 1;

/** The knob, with a one-load URL override (`?art.crowdReactions=0`), as the look knobs have (QualityTier.urlLook). */
export function crowdReactionsOn(): boolean {
  let q: string | null = null;
  try { q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('art.crowdReactions'); } catch { q = null; }
  const v = q !== null && q !== '' && Number.isFinite(Number(q)) ? Number(q) : feel('art.crowdReactions', CROWD_REACTIONS_ON);
  return v >= 0.5;
}

export interface CourtReaction { kind: ReactionKind; strength: number }

/** A mic moment → what the crowd does (null: not a play the stands answer). Pure. `tier` is the call's own size (dunk.make 0..2).
 *  A moment's own sub-kinds fall back to it, most specific first, as the mic's lines do ('game.three.corner' → 'game.three'). */
export function reactionForMoment(moment: string, tier = 0): CourtReaction | null {
  const parts = moment.split('.');
  for (let n = parts.length; n >= 2; n--) { const r = reactionForId(parts.slice(0, n).join('.'), tier); if (r) return r; }
  return null;
}

function reactionForId(moment: string, tier: number): CourtReaction | null {
  switch (moment) {
    case 'game.make': case 'game.layup': case 'three.make': case 'game.assist':
      return { kind: 'make', strength: 0.5 };
    case 'game.three': case 'game.andone': case 'three.make.money':
      return { kind: 'make', strength: 0.9 };
    case 'game.dunk': case 'dunk.make':
      return { kind: 'dunk', strength: Math.min(1, 0.7 + 0.15 * Math.max(0, tier)) };
    case 'game.poster': case 'game.alleyoop': case 'dunk.fifty':
      return { kind: 'dunk', strength: 1 };
    case 'game.block': case 'game.blocked':
      return { kind: 'block', strength: 0.8 };
    case 'three.buzzer': case 'game.win': case 'dunk.win': case 'three.champion':
      return { kind: 'buzzer', strength: 1 };
    default:
      return null;
  }
}

/** The meter's reports with the knob on: the same sizes as modeCrowd.reactionFor, but the kind of play named. Pure. */
export function reactionForEvent(e: Pick<MomentumEvent, 'kind' | 'weight'>, weight: number): CourtReaction | null {
  if (!Number.isFinite(weight)) return null;
  if (e.kind === 'posterize' || e.kind === 'highlight_dunk') return { kind: 'dunk', strength: Math.min(1, weight / 20) };
  if (e.kind === 'block') return { kind: 'block', strength: Math.min(1, weight / 20) };
  if (e.kind === 'big_make') return { kind: 'make', strength: Math.min(1, weight / 12) };
  if (weight >= 6) return { kind: 'cheer', strength: Math.min(1, weight / 20) };
  if (weight <= -6) return { kind: 'groan', strength: Math.min(1, -weight / 14) };
  return null;
}

/** How long the rail's bodies cheer for each reaction (Onlookers.cheer's 0..1: a bigger moment cheers longer). A groan: nothing. */
export const RAIL_CHEER: Readonly<Partial<Record<ReactionKind, number>>> = { make: 0.35, cheer: 0.5, block: 0.6, dunk: 1, stand: 1, buzzer: 1, finish: 1 };

export interface StandsLike { react(kind: ReactionKind, strength?: number): void }
export interface WatchersLike { cheer(strength?: number): void }

interface Reg { stands: Set<StandsLike>; watchers: Set<WatchersLike>; sent: number }
const REG = new WeakMap<Scene, Reg>();
const regOf = (scene: Scene): Reg => { let r = REG.get(scene); if (!r) { r = { stands: new Set(), watchers: new Set(), sent: 0 }; REG.set(scene, r); } return r; };

/** The stands of this scene (modeCrowd registers them). Returns the unregister. */
export function registerStands(scene: Scene, s: StandsLike): () => void { const r = regOf(scene); r.stands.add(s); return () => { r.stands.delete(s); }; }
/** The rail's watchers of this scene (veniceBoardwalk registers them). Returns the unregister. */
export function registerWatchers(scene: Scene, w: WatchersLike): () => void { const r = regOf(scene); r.watchers.add(w); return () => { r.watchers.delete(w); }; }

/** Send one reaction to every crowd of the scene (the knob is the caller's). Returns how many crowds heard it. */
export function crowdReact(scene: Scene, r: CourtReaction): number {
  const reg = REG.get(scene);
  if (!reg) return 0;
  let n = 0;
  for (const s of reg.stands) { try { s.react(r.kind, r.strength); n++; } catch { /* a crowd never breaks a play */ } }
  const cheer = RAIL_CHEER[r.kind];
  if (cheer) for (const w of reg.watchers) { try { w.cheer(cheer * Math.max(0.4, r.strength)); n++; } catch { /* scenery */ } }
  if (n) reg.sent++;
  return n;
}

/** lane/players-cc0: who else hears the booth's calls (the players' faces, faceLife.ts) — told the play whatever the crowd knob says. */
const listeners = new WeakMap<Scene, Set<(r: CourtReaction) => void>>();
/** Hear every play the booth calls on this scene (its kind and size, as the crowd gets it). Returns the unregister. */
export function onCourtMoment(scene: Scene, fn: (r: CourtReaction) => void): () => void {
  const s = listeners.get(scene) ?? new Set(); listeners.set(scene, s); s.add(fn);
  return () => { s.delete(fn); };
}

/** A mic moment was called on this scene (ModeMic.say). With the knob on, the crowds answer the play it names. */
export function crowdMoment(scene: Scene | null | undefined, moment: string, tier?: number): void {
  if (!scene) return;
  const heard = listeners.get(scene);
  if (heard?.size) { const r = reactionForMoment(moment, tier); if (r) for (const fn of heard) { try { fn(r); } catch { /* a face never breaks a play */ } } }
  if (!crowdReactionsOn()) return;
  const r = reactionForMoment(moment, tier);
  if (r) crowdReact(scene, r);
}

/** What the registry holds for a scene (the probes and the tests). */
export function crowdLifeState(scene: Scene): { stands: number; watchers: number; sent: number } {
  const r = REG.get(scene);
  return { stands: r?.stands.size ?? 0, watchers: r?.watchers.size ?? 0, sent: r?.sent ?? 0 };
}
