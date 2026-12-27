/**
 * Quality pass 16: the one place the magic system and the pause screen meet the skill trees.
 *
 *   skillMods(element, casterId?)   what magic/index.ts reads for every cast. It returns `IDENTITY_MODS` (the same frozen
 *                                   object, every multiplier exactly 1) unless ALL of these hold: `advSkills.trees` is on, a
 *                                   story is bound (below), the caster is that story's player, and the element is one. So with
 *                                   the switch at 0, and in the test yard and the Battle Royale (which never bind), a cast is
 *                                   the cast it was before this pass: a number times 1 is the same number, bit for bit.
 *   bindSkillStory(binding | null)  the story mode hands over its live save when it mounts and takes it back when it closes.
 *   skillStory                      the pause screen's store (useSyncExternalStore): the book, a buy, give-everything-back.
 *
 * WRITES. Only `buy` and `refundAll` write, only with the switch on, and only `save.player.skills` on the bound save, which
 * the story then stores through its own path (the device save, and the account copy where the save policy allows). Binding
 * reads and never writes: a stored list that no longer passes the rules is repaired in memory only.
 *
 * Per cast, not per frame: `skillMods` is two checks and a Map.get; nothing is allocated after the first read of an element.
 */

import type { ActorId, AdventureSave, Element } from '../contracts';
import { IDENTITY_MODS, type SkillMods } from './mods';
import { buySkill, openElementsOf, refundAllSkills, repairOwned, skillPointsEarned, type SkillBlock, type SkillBook } from './progress';
import { skillTreesOn } from './switches';
import { modsForOwned } from './trees';

export interface SkillBinding {
  /** The story's live save: `player.skills` is written here on a buy or a refund. */
  save: AdventureSave;
  /** The save with the session's progress folded in (the live level, XP and bond): what points are counted from. */
  progress?: () => AdventureSave;
  /** Store the save now (the story's own writer). */
  store?: () => void;
  /** The story's player: only this actor's casts read the trees. Absent = any caster while bound. */
  playerId?: ActorId;
}

export interface SkillSnapshot extends SkillBook {
  /** A story is mounted and its save is in hand. */
  bound: boolean;
  /** The player's own element (their partner's): the tree the mind powers read. */
  partnerElement: Element | null;
}

const UNBOUND: SkillSnapshot = Object.freeze({ bound: false, owned: Object.freeze([]) as readonly string[], earned: 0, open: Object.freeze([]) as readonly Element[], partnerElement: null });

let binding: SkillBinding | null = null;
let snap: SkillSnapshot = UNBOUND;
let cache = new Map<Element, SkillMods>();
const subs = new Set<() => void>();

function view(): AdventureSave | null {
  if (!binding) return null;
  try { return binding.progress ? binding.progress() : binding.save; } catch { return binding.save; }
}

function recompute(ownedNow?: readonly string[]): void {
  const v = view();
  if (!binding || !v) { snap = UNBOUND; cache = new Map(); return; }
  const earned = skillPointsEarned(v), open = openElementsOf(v);
  const owned = repairOwned(ownedNow ?? binding.save.player.skills, earned, open);
  const same = snap.bound && snap.earned === earned && snap.partnerElement === (v.partner?.element ?? null)
    && snap.owned.join() === owned.join() && snap.open.join() === open.join();
  if (same) return;
  snap = Object.freeze({ bound: true, owned: Object.freeze(owned), earned, open: Object.freeze(open), partnerElement: v.partner?.element ?? null });
  cache = new Map();
}

function notify(): void { for (const fn of [...subs]) { try { fn(); } catch { /* a listener's bug is its own */ } } }

/** The story mode binds its save on mount and passes null on close. */
export function bindSkillStory(b: SkillBinding | null): void {
  binding = b;
  snap = UNBOUND;
  recompute();
  notify();
}

/**
 * The modifiers for a cast in `element` by `casterId`. Identity unless the switch is on, a story is bound, the caster is its
 * player and the element is real.
 */
export function skillMods(element: Element | null, casterId?: ActorId): SkillMods {
  if (binding === null || element === null || !skillTreesOn()) return IDENTITY_MODS;
  if (binding.playerId !== undefined && casterId !== undefined && casterId !== binding.playerId) return IDENTITY_MODS;
  let m = cache.get(element);
  if (!m) { m = snap.owned.length ? modsForOwned(element, snap.owned) : IDENTITY_MODS; cache.set(element, m); }
  return m;
}

export type SkillActionResult = { ok: true } | { ok: false; reason: SkillBlock | 'off' | 'unbound' };

function write(owned: string[]): void {
  if (!binding) return;
  if (owned.length) binding.save.player.skills = owned;
  else delete binding.save.player.skills;
  recompute(owned);
  try { binding.store?.(); } catch { /* best-effort: the device store */ }
  notify();
}

/** The pause screen's store. */
export const skillStory = {
  getSnapshot: (): SkillSnapshot => snap,
  getServerSnapshot: (): SkillSnapshot => UNBOUND,
  subscribe: (fn: () => void): (() => void) => { subs.add(fn); return () => { subs.delete(fn); }; },
  /** Count the points again (the level and the bond move while playing); the screen calls it when it opens. */
  refresh(): void { const before = snap; recompute(); if (snap !== before) notify(); },
  buy(id: string): SkillActionResult {
    if (!skillTreesOn()) return { ok: false, reason: 'off' };
    if (!binding) return { ok: false, reason: 'unbound' };
    recompute();
    const r = buySkill(snap, id);
    if (!r.ok) return r;
    write(r.owned);
    return { ok: true };
  },
  refundAll(): SkillActionResult {
    if (!skillTreesOn()) return { ok: false, reason: 'off' };
    if (!binding) return { ok: false, reason: 'unbound' };
    write(refundAllSkills());
    return { ok: true };
  },
};
