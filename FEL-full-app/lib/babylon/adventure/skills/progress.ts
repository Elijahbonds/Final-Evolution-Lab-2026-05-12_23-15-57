/**
 * Quality pass 16: skill points and what is owned. Pure rules over plain data.
 *
 * NO NEW CURRENCY. Skill points are not stored: they are COUNTED, every time, from four things the story's save already
 * keeps, so nothing can be farmed, lost or duplicated, and an old save has its points the moment the switch goes on:
 *
 *   the Adventure level   save.player.level (stats/level.ts; its XP is paid per restored foe and per story beat)
 *   chapters finished     save.story.flags `chapter.<id>.done`
 *   bosses restored       save.story.clearedBosses
 *   the partner bond      save.partner.bond, 0..100
 *
 * The save has no count of restored foes of its own; the Adventure level is that count's stand-in (each one pays XP).
 * `assumption:` every rate below and the cap.
 *
 * WHAT IS KEPT is only the list of owned node ids (`save.player.skills`, an optional field: a save without it is a save with
 * no nodes). Spending never takes anything from the save, so giving every point back is free and complete: the list is emptied.
 *
 * WHICH TREES ARE OPEN. A tree can be bought into once the player can cast that element: it is their partner's element, or
 * they have learned that element's bolt in the story (save.player.spells.known). The others can be read but not bought.
 */

import { ELEMENTS, type AdventureSave, type Element } from '../contracts';
import { SKILL_NODES, SKILL_NODE_COUNT, TIER_SPEND_GATE, type SkillNode } from './trees';

/** `assumption:` one point per Adventure level after the first. */
export const POINTS_PER_LEVEL = 1;
/** `assumption:` three points per finished chapter. */
export const POINTS_PER_CHAPTER = 3;
/** `assumption:` two points per restored boss. */
export const POINTS_PER_BOSS = 2;
/** `assumption:` one point per 10 bond with the partner (10 at a full bond). */
export const BOND_PER_POINT = 10;
/** `assumption:` the most points a save can have: about four and a half whole trees of the eight (a tree is 18), so a choice stays a choice. */
export const SKILL_POINTS_MAX = 80;

export interface SkillSources { level: number; chaptersDone: number; bossesRestored: number; bond: number }

type SaveView = Pick<AdventureSave, 'player' | 'story' | 'partner'>;
const fin = (v: unknown, fb = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

export function skillSourcesOf(save: SaveView): SkillSources {
  const flags = save.story?.flags ?? {};
  let chaptersDone = 0;
  for (const [k, v] of Object.entries(flags)) if (v === true && /^chapter\..+\.done$/.test(k)) chaptersDone++;
  return {
    level: Math.max(1, Math.floor(fin(save.player?.level, 1))),
    chaptersDone,
    bossesRestored: Array.isArray(save.story?.clearedBosses) ? new Set(save.story.clearedBosses).size : 0,
    bond: Math.max(0, Math.min(100, fin(save.partner?.bond))),
  };
}

/** Each source's points, for the screen ("where your points come from"). */
export function skillPointBreakdown(src: SkillSources): { level: number; chapters: number; bosses: number; bond: number; total: number } {
  const level = (src.level - 1) * POINTS_PER_LEVEL;
  const chapters = src.chaptersDone * POINTS_PER_CHAPTER;
  const bosses = src.bossesRestored * POINTS_PER_BOSS;
  const bond = Math.floor(src.bond / BOND_PER_POINT);
  return { level, chapters, bosses, bond, total: Math.min(SKILL_POINTS_MAX, level + chapters + bosses + bond) };
}

/** All the points this save has earned, spent or not. */
export const skillPointsEarned = (save: SaveView): number => skillPointBreakdown(skillSourcesOf(save)).total;

/** The elements whose trees this save may buy into. */
export function openElementsOf(save: SaveView): Element[] {
  const known = new Set(save.player?.spells?.known ?? []);
  const mine = save.partner?.element ?? null;
  return ELEMENTS.filter((e) => e === mine || known.has(`bolt.${e}`));
}

/** A stored list as node ids: known nodes only, each once, in the order given. Anything else is dropped. */
export function sanitizeOwnedSkills(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (typeof x === 'string' && SKILL_NODES.has(x) && !out.includes(x)) out.push(x);
    if (out.length >= SKILL_NODE_COUNT) break;
  }
  return out;
}

export const spentPoints = (owned: readonly string[]): number => owned.reduce((n, id) => n + (SKILL_NODES.get(id)?.cost ?? 0), 0);
export const spentInTree = (owned: readonly string[], element: Element): number =>
  owned.reduce((n, id) => { const x = SKILL_NODES.get(id); return n + (x && x.element === element ? x.cost : 0); }, 0);
export const pointsLeft = (earned: number, owned: readonly string[]): number => Math.max(0, earned - spentPoints(owned));

export type SkillBlock = 'unknown' | 'owned' | 'element' | 'requires' | 'step' | 'points';
export type SkillStatus = 'owned' | 'available' | 'locked';

export interface SkillBook { owned: readonly string[]; earned: number; open: readonly Element[] }

/** Why this node cannot be bought right now, or null when it can. Checked in the order a player would fix them. */
export function buyBlocker(book: SkillBook, id: string): SkillBlock | null {
  const n = SKILL_NODES.get(id);
  if (!n) return 'unknown';
  if (book.owned.includes(id)) return 'owned';
  if (!book.open.includes(n.element)) return 'element';
  if (n.requires.some((r) => !book.owned.includes(r))) return 'requires';
  if (spentInTree(book.owned, n.element) < TIER_SPEND_GATE[n.tier]) return 'step';
  if (pointsLeft(book.earned, book.owned) < n.cost) return 'points';
  return null;
}

export function skillStatus(book: SkillBook, id: string): SkillStatus {
  const b = buyBlocker(book, id);
  return b === 'owned' ? 'owned' : b === null ? 'available' : 'locked';
}

/** What a locked node is waiting for, in plain words (null for an owned or available one). */
export function blockLine(book: SkillBook, node: SkillNode): string | null {
  const b = buyBlocker(book, node.id);
  if (b === null || b === 'owned' || b === 'unknown') return null;
  if (b === 'element') return `Learn a ${node.element} cast in the story, or travel with a ${node.element} partner, to open this tree.`;
  if (b === 'requires') {
    const need = node.requires.filter((r) => !book.owned.includes(r)).map((r) => SKILL_NODES.get(r)?.name ?? r);
    return `Get ${need.join(' and ')} first.`;
  }
  if (b === 'step') {
    const more = TIER_SPEND_GATE[node.tier] - spentInTree(book.owned, node.element);
    return `Spend ${more} more ${more === 1 ? 'point' : 'points'} in this tree to open step ${node.tier}.`;
  }
  const short = node.cost - pointsLeft(book.earned, book.owned);
  return `You need ${short} more ${short === 1 ? 'point' : 'points'}. Points come from levels, chapters, restored bosses and your partner bond.`;
}

export type BuyResult = { ok: true; owned: string[] } | { ok: false; reason: SkillBlock };

/** Buy one node. A refused buy changes nothing. */
export function buySkill(book: SkillBook, id: string): BuyResult {
  const b = buyBlocker(book, id);
  return b ? { ok: false, reason: b } : { ok: true, owned: [...book.owned, id] };
}

/** Give every point back: nothing is owned, every earned point is free again. Costs nothing, any time. */
export const refundAllSkills = (): string[] => [];

/**
 * A stored list made valid for this save: every node replayed in order through the same rules as a buy, and one that no
 * longer passes (a hand-edited list, a rule that changed) is left out, its points simply unspent. Kept nodes keep their
 * order. Runs until nothing more can be placed, so the stored order does not matter.
 */
export function repairOwned(stored: unknown, earned: number, open: readonly Element[]): string[] {
  let pending = sanitizeOwnedSkills(stored);
  const owned: string[] = [];
  for (let moved = true; moved && pending.length;) {
    moved = false;
    const rest: string[] = [];
    for (const id of pending) {
      if (buyBlocker({ owned, earned, open }, id) === null) { owned.push(id); moved = true; } else rest.push(id);
    }
    pending = rest;
  }
  return owned;
}

/** The book of a save as it stands: its earned points, its open trees and its (repaired) owned nodes. */
export function skillBookOf(save: SaveView): SkillBook {
  const earned = skillPointsEarned(save), open = openElementsOf(save);
  return { earned, open, owned: repairOwned(save.player?.skills, earned, open) };
}
