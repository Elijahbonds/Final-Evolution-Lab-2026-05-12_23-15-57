/**
 * Quality pass 16 (audit Phase 13: "Elemental skill trees for the 8 elements"): the trees, as data.
 *
 * ONE SHAPE, EIGHT TEMPERS. Every element's tree has the same nine places in three steps, so a player who has read one tree
 * can read them all; what differs is WHAT each place changes (fire leans on strength, wind on speed, earth on weight…):
 *
 *   step 1   core1 (the cast line)      reach1 (travel and reach)      guard1 (the defence line)
 *   step 2   core2 ← core1              reach2 ← reach1                guard2 ← guard1          focus ← core1
 *   step 3   core3 ← core2              crown ← core3 + focus (the capstone)
 *
 * A step opens once enough points are spent in that tree (`TIER_SPEND_GATE`), and a node needs every node it names.
 * A node's effect is a short list of multipliers on values the magic code already has (mods.ts), each small; a fully bought
 * tree stays inside `SKILL_BANDS` (trees.test.ts).
 *
 * WHICH CASTS A TREE TOUCHES (skills/resolver.ts and magic/index.ts): a cast in that element (its bolt, and the partner's
 * casts while the partner is that element); and, for the mind powers (the barrier, foresight, slow-time, the lift), the tree
 * of the player's own element, which is their partner's. So a guard or focus node only does something while your partner is
 * that element; the node's description says so.
 *
 * NAMES. `assumption:` every node name here is the agent's DRAFT (the screen shows a DRAFT NAMES tag); the owner names
 * things in this game (story/names.ts). The descriptions are written from the numbers by `describeEffect`, so the words cannot
 * drift from what a node does. The mind powers are called by the owner's names (SPELL_NAMES).
 *
 * `assumption:` every cost, every multiplier and both gates are guesses: nothing here has been played.
 * Pure: contracts and names only.
 */

import { ELEMENTS, type Element } from '../contracts';
import { SPELL_NAMES } from '../story/names';
import { IDENTITY_MODS, combineEffects, rawProduct, inBand, SKILL_STATS, type SkillEffect, type SkillMods, type SkillStat } from './mods';

export const SKILL_SLOTS = ['core1', 'reach1', 'guard1', 'core2', 'reach2', 'guard2', 'focus', 'core3', 'crown'] as const;
export type SkillSlot = (typeof SKILL_SLOTS)[number];
export type SkillTier = 1 | 2 | 3;
export type SkillLine = 'cast' | 'reach' | 'guard' | 'focus' | 'capstone';

export interface SkillNode {
  /** `<element>.<slot>`: what the save keeps. */
  id: string;
  element: Element;
  slot: SkillSlot;
  tier: SkillTier;
  line: SkillLine;
  name: string;
  description: string;
  /** Skill points. */
  cost: number;
  /** Node ids, all needed. */
  requires: readonly string[];
  effects: readonly SkillEffect[];
}

export interface SkillTree { element: Element; label: string; nodes: readonly SkillNode[] }

/** The shape every tree shares. `assumption:` the costs (1 / 2 / 3, the capstone 4: a whole tree is 18 points). */
const SHAPE: Readonly<Record<SkillSlot, { tier: SkillTier; line: SkillLine; cost: number; requires: readonly SkillSlot[] }>> = {
  core1: { tier: 1, line: 'cast', cost: 1, requires: [] },
  reach1: { tier: 1, line: 'reach', cost: 1, requires: [] },
  guard1: { tier: 1, line: 'guard', cost: 1, requires: [] },
  core2: { tier: 2, line: 'cast', cost: 2, requires: ['core1'] },
  reach2: { tier: 2, line: 'reach', cost: 2, requires: ['reach1'] },
  guard2: { tier: 2, line: 'guard', cost: 2, requires: ['guard1'] },
  focus: { tier: 2, line: 'focus', cost: 2, requires: ['core1'] },
  core3: { tier: 3, line: 'cast', cost: 3, requires: ['core2'] },
  crown: { tier: 3, line: 'capstone', cost: 4, requires: ['core3', 'focus'] },
};

/** Points that must already be spent IN THE SAME TREE before a step opens. `assumption:` 0 / 2 / 7. */
export const TIER_SPEND_GATE: Readonly<Record<SkillTier, number>> = { 1: 0, 2: 2, 3: 7 };

/** The tab and sentence word for each element. */
export const ELEMENT_LABEL: Readonly<Record<Element, string>> = {
  fire: 'Fire', water: 'Water', earth: 'Earth', wind: 'Wind', lightning: 'Lightning', ice: 'Ice', light: 'Light', shadow: 'Shadow',
};

export const LINE_LABEL: Readonly<Record<SkillLine, string>> = {
  cast: 'Cast', reach: 'Reach', guard: 'Guard', focus: 'Focus', capstone: 'Capstone',
};

const pct = (mult: number): number => Math.round(Math.abs(mult - 1) * 100);
const BARRIER = SPELL_NAMES['mind.barrier'], FORESIGHT = SPELL_NAMES['mind.foresight'];
const SLOW = SPELL_NAMES['mind.slowTime'], LIFT = SPELL_NAMES['mind.telekinesis'];

/** One effect in plain words, written from the number. */
export function describeEffect(element: Element, e: SkillEffect): string {
  const el = element, p = pct(e.mult);
  switch (e.stat) {
    case 'cooldown': return `Your ${el} casts are ready again ${p}% sooner.`;
    case 'castTime': return `Your ${el} casts take ${p}% less time to charge.`;
    case 'energyCost': return `Your ${el} casts use ${p}% less energy.`;
    case 'power': return `Your ${el} casts are ${p}% stronger.`;
    case 'boltSpeed': return `Your ${el} bolts fly ${p}% faster.`;
    case 'boltSize': return `Your ${el} bolts are ${p}% bigger, so they are easier to land.`;
    case 'range': return `Your ${el} casts reach ${p}% farther.`;
    case 'stagger': return `Foes touched by your ${el} casts stay off balance ${p}% longer.`;
    case 'knockback': return `Your ${el} casts push foes back ${p}% farther.`;
    case 'shieldStrength': return `With a ${el} partner, ${BARRIER} holds back ${p}% more.`;
    case 'shieldTime': return `With a ${el} partner, ${BARRIER} stays up ${p}% longer.`;
    case 'insightTime': return `With a ${el} partner, ${FORESIGHT} lasts ${p}% longer.`;
    case 'focusDrain': return `With a ${el} partner, ${SLOW} uses energy ${p}% slower.`;
    case 'liftDrain': return `With a ${el} partner, holding with ${LIFT} uses energy ${p}% slower.`;
    default: return '';
  }
}

type Fx = readonly [SkillStat, number] | readonly [SkillStat, number, SkillStat, number];
type TreeSpec = Readonly<Record<SkillSlot, { name: string; fx: Fx }>>;

/**
 * The eight tempers. `assumption:` every name (a draft) and every number.
 * Each row: the node's draft name, then its effect(s) as stat, multiplier.
 */
const SPECS: Readonly<Record<Element, TreeSpec>> = {
  // fire: strength first
  fire: {
    core1: { name: 'Warm Up', fx: ['power', 1.04] },
    reach1: { name: 'Wide Flame', fx: ['boltSize', 1.1] },
    guard1: { name: 'Warm Guard', fx: ['shieldStrength', 1.08] },
    core2: { name: 'Quick Spark', fx: ['castTime', 0.94] },
    reach2: { name: 'Long Reach', fx: ['range', 1.1] },
    guard2: { name: 'Steady Glow', fx: ['shieldTime', 1.1] },
    focus: { name: 'Easy Breath', fx: ['energyCost', 0.95] },
    core3: { name: 'Heat Check', fx: ['power', 1.05] },
    crown: { name: 'Full Blaze', fx: ['power', 1.04, 'knockback', 1.1] },
  },
  // water: cheap and steady
  water: {
    core1: { name: 'Easy Flow', fx: ['energyCost', 0.95] },
    reach1: { name: 'Long Stream', fx: ['range', 1.1] },
    guard1: { name: 'Calm Pool', fx: ['shieldTime', 1.1] },
    core2: { name: 'Quick Refill', fx: ['cooldown', 0.94] },
    reach2: { name: 'Fast Current', fx: ['boltSpeed', 1.1] },
    guard2: { name: 'Tide Wall', fx: ['shieldStrength', 1.1] },
    focus: { name: 'Still Water', fx: ['focusDrain', 0.9] },
    core3: { name: 'Deep Well', fx: ['energyCost', 0.93] },
    crown: { name: 'High Tide', fx: ['cooldown', 0.93, 'power', 1.04] },
  },
  // earth: weight
  earth: {
    core1: { name: 'Firm Footing', fx: ['stagger', 1.08] },
    reach1: { name: 'Big Boulder', fx: ['boltSize', 1.12] },
    guard1: { name: 'Rock Guard', fx: ['shieldStrength', 1.1] },
    core2: { name: 'Solid Push', fx: ['knockback', 1.1] },
    reach2: { name: 'Bigger Boulder', fx: ['boltSize', 1.08] },
    guard2: { name: 'Bedrock', fx: ['shieldStrength', 1.1] },
    focus: { name: 'Light Lift', fx: ['liftDrain', 0.88] },
    core3: { name: 'Stone Strength', fx: ['power', 1.05] },
    crown: { name: 'Mountain Heart', fx: ['stagger', 1.1, 'power', 1.04] },
  },
  // wind: speed
  wind: {
    core1: { name: 'Quick Breath', fx: ['castTime', 0.93] },
    reach1: { name: 'Jet Stream', fx: ['boltSpeed', 1.1] },
    guard1: { name: 'Clear Sight', fx: ['insightTime', 1.1] },
    core2: { name: 'Tailwind', fx: ['boltSpeed', 1.1] },
    reach2: { name: 'Far Gust', fx: ['range', 1.12] },
    guard2: { name: 'Air Cushion', fx: ['shieldTime', 1.1] },
    focus: { name: 'Light Touch', fx: ['energyCost', 0.94] },
    core3: { name: 'Fast Break', fx: ['castTime', 0.9] },
    crown: { name: 'Second Wind', fx: ['cooldown', 0.9, 'range', 1.08] },
  },
  // lightning: tempo
  lightning: {
    core1: { name: 'Quick Charge', fx: ['cooldown', 0.94] },
    reach1: { name: 'Bright Streak', fx: ['boltSpeed', 1.12] },
    guard1: { name: 'Sharp Eyes', fx: ['insightTime', 1.12] },
    core2: { name: 'Fast Hands', fx: ['castTime', 0.93] },
    reach2: { name: 'Brighter Streak', fx: ['boltSpeed', 1.08] },
    guard2: { name: 'Static Guard', fx: ['shieldStrength', 1.08] },
    focus: { name: 'Steady Pulse', fx: ['focusDrain', 0.92] },
    core3: { name: 'Rapid Rhythm', fx: ['cooldown', 0.92] },
    crown: { name: 'Storm Tempo', fx: ['cooldown', 0.92, 'stagger', 1.08] },
  },
  // ice: holding foes in place
  ice: {
    core1: { name: 'Cool Touch', fx: ['stagger', 1.1] },
    reach1: { name: 'Long Frost', fx: ['range', 1.1] },
    guard1: { name: 'Frost Guard', fx: ['shieldStrength', 1.1] },
    core2: { name: 'Cool Head', fx: ['energyCost', 0.95] },
    reach2: { name: 'Snowball', fx: ['boltSize', 1.1] },
    guard2: { name: 'Winter Coat', fx: ['shieldTime', 1.12] },
    focus: { name: 'Slow Snow', fx: ['focusDrain', 0.9] },
    core3: { name: 'Deep Chill', fx: ['stagger', 1.1] },
    crown: { name: 'Glacier Heart', fx: ['power', 1.05, 'shieldStrength', 1.08] },
  },
  // light: protecting and seeing
  light: {
    core1: { name: 'Ready Glow', fx: ['castTime', 0.95] },
    reach1: { name: 'Swift Ray', fx: ['boltSpeed', 1.1] },
    guard1: { name: 'Lasting Shine', fx: ['shieldTime', 1.12] },
    core2: { name: 'Bright Beam', fx: ['power', 1.04] },
    reach2: { name: 'Gentle Glow', fx: ['energyCost', 0.94] },
    guard2: { name: 'Clear View', fx: ['insightTime', 1.15] },
    focus: { name: 'Helping Hand', fx: ['liftDrain', 0.9] },
    core3: { name: 'Far Light', fx: ['range', 1.1] },
    crown: { name: 'Lighthouse', fx: ['shieldTime', 1.1, 'power', 1.05] },
  },
  // shadow: reach and a calm head
  shadow: {
    core1: { name: 'Long Shade', fx: ['range', 1.08] },
    reach1: { name: 'Swift Shade', fx: ['boltSpeed', 1.08] },
    guard1: { name: 'Sharp Sense', fx: ['insightTime', 1.12] },
    core2: { name: 'Quick Fade', fx: ['cooldown', 0.94] },
    reach2: { name: 'Far Shade', fx: ['range', 1.1] },
    guard2: { name: 'Sixth Sense', fx: ['insightTime', 1.1] },
    focus: { name: 'Quiet Mind', fx: ['focusDrain', 0.88] },
    core3: { name: 'Deep Dusk', fx: ['power', 1.05] },
    crown: { name: 'Midnight Calm', fx: ['focusDrain', 0.92, 'energyCost', 0.94] },
  },
};

/** The node names are the agent's drafts until the owner names them (the screen says so). */
export const SKILL_NAMES_ARE_DRAFT = true;

const fxList = (fx: Fx): SkillEffect[] => {
  const out: SkillEffect[] = [{ stat: fx[0], mult: fx[1] }];
  if (fx.length === 4) out.push({ stat: fx[2], mult: fx[3] });
  return out;
};

export const skillNodeId = (element: Element, slot: SkillSlot): string => `${element}.${slot}`;

function buildTree(element: Element): SkillTree {
  const nodes = SKILL_SLOTS.map((slot): SkillNode => {
    const shape = SHAPE[slot], spec = SPECS[element][slot];
    const effects = fxList(spec.fx);
    return Object.freeze({
      id: skillNodeId(element, slot), element, slot, tier: shape.tier, line: shape.line, name: spec.name,
      description: effects.map((e) => describeEffect(element, e)).join(' '),
      cost: shape.cost, requires: Object.freeze(shape.requires.map((s) => skillNodeId(element, s))), effects: Object.freeze(effects),
    });
  });
  return Object.freeze({ element, label: ELEMENT_LABEL[element], nodes: Object.freeze(nodes) });
}

export const SKILL_TREES: Readonly<Record<Element, SkillTree>> = Object.freeze(
  Object.fromEntries(ELEMENTS.map((e) => [e, buildTree(e)])) as Record<Element, SkillTree>,
);

export const SKILL_NODES: ReadonlyMap<string, SkillNode> = new Map(ELEMENTS.flatMap((e) => SKILL_TREES[e].nodes.map((n) => [n.id, n] as const)));
export const SKILL_NODE_COUNT = SKILL_NODES.size;

export const treeCost = (element: Element): number => SKILL_TREES[element].nodes.reduce((n, x) => n + x.cost, 0);

/** The modifiers of a set of owned nodes of ONE element (other elements' ids are ignored), clamped into the bands. */
export function modsForOwned(element: Element, owned: Iterable<string>): SkillMods {
  const fx: SkillEffect[] = [];
  for (const id of owned) {
    const n = SKILL_NODES.get(id);
    if (n && n.element === element) fx.push(...n.effects);
  }
  return fx.length ? combineEffects(fx) : IDENTITY_MODS;   // nothing owned here: the identity object itself
}

/** Authoring lint for a set of trees. Empty = valid. */
export function validateTrees(trees: Readonly<Record<string, SkillTree>> = SKILL_TREES): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const e of ELEMENTS) {
    const t = trees[e];
    if (!t) { errs.push(`${e}: no tree`); continue; }
    const by = new Map(t.nodes.map((n) => [n.id, n]));
    if (t.nodes.length < 8 || t.nodes.length > 10) errs.push(`${e}: ${t.nodes.length} nodes (8 to 10)`);
    for (const n of t.nodes) {
      if (ids.has(n.id)) errs.push(`${n.id}: duplicate id`);
      ids.add(n.id);
      if (n.element !== e || !n.id.startsWith(`${e}.`)) errs.push(`${n.id}: wrong element`);
      if (!/^[a-z]+\.[a-z0-9]+$/.test(n.id)) errs.push(`${n.id}: id shape`);
      if (!n.name.trim() || !n.description.trim()) errs.push(`${n.id}: needs a name and a description`);
      if (!Number.isInteger(n.cost) || n.cost < 1 || n.cost > 5) errs.push(`${n.id}: cost ${n.cost}`);
      if (![1, 2, 3].includes(n.tier)) errs.push(`${n.id}: tier ${n.tier}`);
      if (n.effects.length < 1) errs.push(`${n.id}: no effect`);
      for (const fx of n.effects) {
        if (!SKILL_STATS.includes(fx.stat)) errs.push(`${n.id}: unknown stat ${fx.stat}`);
        if (!inBand(fx.stat, fx.mult) || fx.mult === 1) errs.push(`${n.id}: ${fx.stat} × ${fx.mult} is outside its band or does nothing`);
      }
      for (const r of n.requires) {
        const p = by.get(r);
        if (!p) errs.push(`${n.id}: needs ${r}, which is not in this tree`);
        else if (p.tier > n.tier) errs.push(`${n.id}: needs ${r} from a later step`);
        else if (p === n) errs.push(`${n.id}: needs itself`);
      }
      if (n.tier === 1 && n.requires.length) errs.push(`${n.id}: a first-step node needs nothing`);
    }
    // no cycles: every node's requirement chain ends
    const seen = new Set<string>();
    const walk = (id: string, path: string[]): void => {
      if (path.includes(id)) { errs.push(`${id}: cycle ${[...path, id].join(' > ')}`); return; }
      if (seen.has(id)) return;
      for (const r of by.get(id)?.requires ?? []) walk(r, [...path, id]);
      seen.add(id);
    };
    for (const n of t.nodes) walk(n.id, []);
    const caps = t.nodes.filter((n) => n.line === 'capstone');
    if (caps.length !== 1 || caps[0].tier !== 3) errs.push(`${e}: one capstone, on step 3`);
    for (const line of ['cast', 'reach', 'guard'] as const) if (!t.nodes.some((n) => n.line === line)) errs.push(`${e}: no ${line} node`);
    // the whole tree stays inside the bands (read without the clamp)
    const raw = rawProduct(t.nodes.flatMap((n) => n.effects));
    for (const s of SKILL_STATS) if (!inBand(s, raw[s])) errs.push(`${e}: a full tree puts ${s} at ${raw[s].toFixed(4)}, outside its band`);
    // each step's gate can be met from the steps before it
    for (const tier of [2, 3] as const) {
      const below = t.nodes.filter((n) => n.tier < tier).reduce((n, x) => n + x.cost, 0);
      if (below < TIER_SPEND_GATE[tier]) errs.push(`${e}: step ${tier} needs ${TIER_SPEND_GATE[tier]} spent but only ${below} can be`);
    }
  }
  return errs;
}
