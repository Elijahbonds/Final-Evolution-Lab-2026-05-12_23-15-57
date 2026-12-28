// Quality pass 16: the eight skill trees as data. Valid (no cycles, a reachable capstone, sane costs), bounded (a fully bought tree
// keeps every modified value inside its stated band, read WITHOUT the resolver's clamp), and worded for kids (plain, no violent words).
import { describe, expect, it } from 'vitest';
import { ELEMENTS, type Element } from '../contracts';
import { IDENTITY_MODS, SKILL_BANDS, SKILL_STATS, combineEffects, inBand, rawProduct } from './mods';
import { buyBlocker, buySkill, spentInTree, type SkillBook } from './progress';
import {
  ELEMENT_LABEL, SKILL_NODES, SKILL_NODE_COUNT, SKILL_SLOTS, SKILL_TREES, TIER_SPEND_GATE, describeEffect, modsForOwned, treeCost,
  validateTrees, type SkillNode, type SkillTree,
} from './trees';

const all = (e: Element): string[] => SKILL_TREES[e].nodes.map((n) => n.id);

describe('skill trees: the data', () => {
  it('passes its own lint, and there is one tree of 8 to 10 nodes in 3 steps for each of the 8 elements', () => {
    expect(validateTrees()).toEqual([]);
    expect(ELEMENTS).toHaveLength(8);
    expect(Object.keys(SKILL_TREES).sort()).toEqual([...ELEMENTS].sort());
    for (const e of ELEMENTS) {
      const t = SKILL_TREES[e];
      expect(t.nodes.length).toBeGreaterThanOrEqual(8);
      expect(t.nodes.length).toBeLessThanOrEqual(10);
      expect(new Set(t.nodes.map((n) => n.tier))).toEqual(new Set([1, 2, 3]));
      expect(t.label).toBe(ELEMENT_LABEL[e]);
    }
    expect(SKILL_NODE_COUNT).toBe(8 * SKILL_SLOTS.length);
    expect(new Set([...SKILL_NODES.keys()]).size).toBe(SKILL_NODE_COUNT);
  });

  it('each tree has a core cast line of three, a reach line, a defensive line and one capstone that needs the cast line', () => {
    for (const e of ELEMENTS) {
      const t = SKILL_TREES[e];
      const line = (l: SkillNode['line']) => t.nodes.filter((n) => n.line === l);
      expect(line('cast').map((n) => n.tier)).toEqual([1, 2, 3]);
      expect(line('reach').length).toBeGreaterThanOrEqual(1);
      expect(line('guard').length).toBeGreaterThanOrEqual(1);
      const cap = line('capstone');
      expect(cap).toHaveLength(1);
      expect(cap[0].tier).toBe(3);
      expect(cap[0].requires).toContain(`${e}.core3`);
      // a guard node changes a defensive value, nothing else
      for (const g of line('guard')) for (const fx of g.effects) expect(['shieldStrength', 'shieldTime', 'insightTime']).toContain(fx.stat);
    }
  });

  it('costs are whole, small and the same shape in every tree (18 points for a whole tree)', () => {
    for (const e of ELEMENTS) {
      for (const n of SKILL_TREES[e].nodes) { expect(Number.isInteger(n.cost)).toBe(true); expect(n.cost).toBeGreaterThanOrEqual(1); expect(n.cost).toBeLessThanOrEqual(4); }
      expect(treeCost(e)).toBe(18);
      // a later step never costs less than an earlier one
      const by = (t: number) => SKILL_TREES[e].nodes.filter((n) => n.tier === t).map((n) => n.cost);
      expect(Math.min(...by(2))).toBeGreaterThanOrEqual(Math.max(...by(1)));
      expect(Math.min(...by(3))).toBeGreaterThanOrEqual(Math.max(...by(2)));
    }
  });

  it('every capstone can really be reached: buying in step order through the real rules owns the whole tree', () => {
    for (const e of ELEMENTS) {
      let book: SkillBook = { owned: [], earned: treeCost(e), open: [e] };
      // the capstone is refused at the start, and for the right reason
      expect(buyBlocker(book, `${e}.crown`)).toBe('requires');
      for (const n of SKILL_TREES[e].nodes) {
        const r = buySkill(book, n.id);
        expect(r.ok, `${n.id}: ${r.ok ? '' : r.reason}`).toBe(true);
        if (r.ok) book = { ...book, owned: r.owned };
      }
      expect(book.owned).toEqual(all(e));
      expect(spentInTree(book.owned, e)).toBe(treeCost(e));
    }
  });

  it('the lint catches a cycle, a missing capstone, a requirement from a later step and a tree that leaves its band', () => {
    const fire = SKILL_TREES.fire;
    const swap = (fn: (n: SkillNode) => SkillNode): Record<string, SkillTree> => ({ ...SKILL_TREES, fire: { ...fire, nodes: fire.nodes.map(fn) } });
    expect(validateTrees(swap((n) => (n.slot === 'core1' ? { ...n, tier: 2, requires: ['fire.core2'] } : n))).join('\n')).toMatch(/cycle/);
    expect(validateTrees(swap((n) => (n.slot === 'crown' ? { ...n, line: 'cast' } : n))).join('\n')).toMatch(/one capstone/);
    expect(validateTrees(swap((n) => (n.slot === 'reach1' ? { ...n, requires: ['fire.core3'] } : n))).join('\n')).toMatch(/later step/);
    expect(validateTrees(swap((n) => (n.slot === 'core3' ? { ...n, effects: [{ stat: 'power', mult: 1.14 }] } : n))).join('\n')).toMatch(/full tree puts power/);
    expect(validateTrees(swap((n) => (n.slot === 'core3' ? { ...n, effects: [{ stat: 'cooldown', mult: 0.5 }] } : n))).join('\n')).toMatch(/outside its band/);
    expect(validateTrees(swap((n) => (n.slot === 'core2' ? { ...n, cost: 0 } : n))).join('\n')).toMatch(/cost 0/);
  });
});

describe('skill trees: the bounds', () => {
  it('the stated bands are modest: no cooldown or charge time under 75%, no energy cost under 80%, no cast over 115% strength, nothing else past 125%', () => {
    expect(SKILL_BANDS.cooldown.min).toBeGreaterThanOrEqual(0.6);
    expect(SKILL_BANDS.castTime.min).toBeGreaterThanOrEqual(0.6);
    expect(SKILL_BANDS.power.max).toBeLessThanOrEqual(1.4);
    expect(SKILL_BANDS).toMatchObject({
      cooldown: { min: 0.75, max: 1 }, castTime: { min: 0.75, max: 1 }, energyCost: { min: 0.8, max: 1 }, power: { min: 1, max: 1.15 },
      focusDrain: { min: 0.8, max: 1 }, liftDrain: { min: 0.8, max: 1 },
    });
    for (const s of SKILL_STATS) { expect(SKILL_BANDS[s].min).toBeGreaterThanOrEqual(0.75); expect(SKILL_BANDS[s].max).toBeLessThanOrEqual(1.25); }
  });

  it('a fully bought tree keeps every value inside its band, read without the clamp; and so does every part of a tree', () => {
    for (const e of ELEMENTS) {
      const nodes = SKILL_TREES[e].nodes;
      const raw = rawProduct(nodes.flatMap((n) => n.effects));
      for (const s of SKILL_STATS) expect(inBand(s, raw[s]), `${e} ${s} = ${raw[s]}`).toBe(true);
      // every effect pushes its stat the helpful way, so any subset sits between identity and the full tree
      for (const n of nodes) for (const fx of n.effects) {
        const b = SKILL_BANDS[fx.stat];
        if (b.max === 1) expect(fx.mult).toBeLessThan(1); else expect(fx.mult).toBeGreaterThan(1);
      }
      // the clamp changes nothing for real data: the resolver's value is the data's own product
      const m = modsForOwned(e, nodes.map((n) => n.id));
      for (const s of SKILL_STATS) expect(m[s]).toBeCloseTo(raw[s], 12);
    }
  });

  it('even every node of all eight trees at once (which no save can afford) cannot leave a band: the resolver clamps', () => {
    const everything = [...SKILL_NODES.values()].flatMap((n) => n.effects);
    const m = combineEffects(everything);
    for (const s of SKILL_STATS) expect(inBand(s, m[s])).toBe(true);
    expect(combineEffects([{ stat: 'power', mult: 9 }, { stat: 'cooldown', mult: 0.01 }])).toMatchObject({ power: 1.15, cooldown: 0.75 });
  });

  it('a tree changes only its own element: another element reads the identity, and no nodes is the identity', () => {
    expect(modsForOwned('fire', [])).toEqual(IDENTITY_MODS);
    expect(modsForOwned('water', all('fire'))).toEqual(IDENTITY_MODS);
    expect(modsForOwned('fire', all('fire')).power).toBeGreaterThan(1);
    expect(modsForOwned('fire', ['fire.nope', 'junk'])).toEqual(IDENTITY_MODS);
  });

  it('the trees are different tempers, not one tree eight times', () => {
    const shapes = new Set(ELEMENTS.map((e) => JSON.stringify(modsForOwned(e, all(e)))));
    expect(shapes.size).toBe(8);
  });

  it('the step gates can be met from the steps before them', () => {
    expect(TIER_SPEND_GATE).toEqual({ 1: 0, 2: 2, 3: 7 });
  });
});

describe('skill trees: the words', () => {
  const texts = [...SKILL_NODES.values()].flatMap((n) => [n.name, n.description]);

  it('every node has a name and a description that says what it changes, by how much', () => {
    const names = new Set<string>();
    for (const n of SKILL_NODES.values()) {
      expect(n.name.length).toBeGreaterThan(2);
      expect(n.name.length).toBeLessThanOrEqual(18);
      expect(names.has(n.name), `two nodes named ${n.name}`).toBe(false);
      names.add(n.name);
      expect(n.description).toMatch(/\d+%/);
      expect(n.description).toContain(n.element);
      expect(n.description.split(/\s+/).length).toBeLessThanOrEqual(34);
      // the words come from the numbers: each effect's sentence is in the description
      for (const fx of n.effects) expect(n.description).toContain(describeEffect(n.element, fx));
    }
  });

  it('kid-safe: no violent word anywhere in a name or a description (foes are restored, never the other thing)', () => {
    const banned = /\b(kill\w*|blood\w*|gore|gory|dead|death|die[sd]?|dying|murder\w*|slay\w*|slain|destroy\w*|weapon\w*|gun\w*|shoot\w*|shot|stab\w*|wound\w*|hurt\w*|damage\w*|attack\w*|maim\w*|burn\w*|corpse\w*|execut\w*|assassin\w*|poison\w*|bleed\w*|pain\w*|hate\w*|war|enem\w+)\b/i;
    for (const t of texts) expect(banned.test(t), t).toBe(false);
  });

  it('plain words: no symbols, no jargon, no shouting', () => {
    const jargon = /\b(dps|aoe|buff\w*|debuff\w*|proc\w*|cooldown\w*|multiplier\w*|modifier\w*|stat|stats|hp|poise|knockback|nova)\b/i;
    for (const t of texts) {
      expect(jargon.test(t), t).toBe(false);
      expect(/[×*_<>{}\[\]]/.test(t), t).toBe(false);
      expect(t).not.toBe(t.toUpperCase());
    }
  });
});
