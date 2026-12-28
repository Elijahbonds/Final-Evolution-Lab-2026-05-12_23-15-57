/**
 * lib/kitchens/nutrition/parse.ts — quality pass 6, item #60: THE MEAL PARSER, in-house and pure.
 *
 * "3 eggs, chicken breast, rice" in; the foods and amounts out, matched against FEL's own list (./foods.ts). No outside service.
 *
 * HOW A PART IS READ. The text is split on commas, semicolons, new lines, "+", " and " and " with ". Each part is: an optional
 * amount (a number, a fraction, "a", "half", "two" ...), an optional unit (g, oz, cup, slice, tbsp, tsp, scoop, can, handful),
 * an optional "of", then the food. The food must be a name on the list once ordinary cooking and size words are set aside
 * ("grilled", "large", "cooked"). The longest name wins ("brown rice" before "rice").
 *
 * NEVER GUESSED SILENTLY. A part is UNMATCHED, and shown to the athlete to confirm or drop, when:
 *   'unknown'   no list name fits, or a word is left over that the list does not know ("chicken sandwich", "fried rice");
 *   'unit'      the food is known but the unit typed is not one it has a weight for ("2 cups of eggs");
 *   'amount'    the amount is not a number the parser reads, or is out of range.
 * An unmatched part adds NOTHING to any total until the athlete picks a food and an amount for it. A part with no amount gets the
 * food's usual serving, and the row says "usual serving" so it is not silent either.
 *
 * Pure: no DOM, no storage, no network (./no-network.test.ts).
 */
import { FOODS, macrosFor, type Food, type ServingUnit } from './foods';
import type { Macros } from '../types';

export interface ParsedFood {
  /** The part of the phrase this came from. */
  text: string;
  foodId: string;
  name: string;
  qty: number;
  unit: ServingUnit | 'g';
  grams: number;
  macros: Macros;
  /** True when no amount was typed and the food's usual serving was used. */
  usualServing: boolean;
}
export type UnmatchedWhy = 'unknown' | 'unit' | 'amount';
export interface Unmatched { text: string; why: UnmatchedWhy; line: string }
export interface ParsedMeal { foods: ParsedFood[]; unmatched: Unmatched[] }

export const UNMATCHED_LINE: Readonly<Record<UnmatchedWhy, string>> = {
  unknown: 'Not on the food list. Pick the closest food, or leave it out.',
  unit: 'That food has no weight for that measure. Pick an amount.',
  amount: 'The amount was not clear. Pick an amount.',
};

/** The longest phrase the log reads, and the most parts in it. */
export const PHRASE_MAX_CHARS = 400;
export const PARTS_MAX = 20;
/** One row's amount: more than this of any unit is a typo. */
export const QTY_MAX = 50;
export const GRAMS_MAX = 2000;
export const GRAMS_PER_OZ = 28.35;

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, half: 0.5, quarter: 0.25, couple: 2,
};
const UNIT_WORDS: Readonly<Record<string, ServingUnit | 'g' | 'oz'>> = {
  g: 'g', gram: 'g', grams: 'g', oz: 'oz', ounce: 'oz', ounces: 'oz',
  cup: 'cup', cups: 'cup', bowl: 'cup', bowls: 'cup', glass: 'cup', glasses: 'cup',
  slice: 'slice', slices: 'slice', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
  scoop: 'scoop', scoops: 'scoop', can: 'can', cans: 'can', handful: 'handful', handfuls: 'handful',
  piece: 'each', pieces: 'each',
};
/** Words set aside before the name is matched: how it was cooked plainly, and its size. Nothing that changes what the food is. */
const FILLER = new Set([
  'of', 'the', 'some', 'my', 'a', 'an', 'cooked', 'grilled', 'baked', 'boiled', 'steamed', 'roasted', 'scrambled', 'poached', 'hard', 'soft', 'raw', 'fresh', 'plain',
  'large', 'small', 'medium', 'big', 'sliced', 'chopped', 'diced', 'lean', 'skinless', 'boneless',
]);

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9./\s-]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();

/** Every name the list answers to, longest first, with its food. Plurals are added here ("egg" answers "eggs"). */
const NAMES: readonly { words: string[]; food: Food }[] = FOODS
  .flatMap((food) => food.aliases.flatMap((a) => {
    const w = a.split(' ');
    const last = w[w.length - 1];
    const plural = /(s|x|ch|sh)$/.test(last) ? `${last}es` : `${last}s`;
    return [{ words: w, food }, { words: [...w.slice(0, -1), plural], food }];
  }))
  .sort((a, b) => b.words.length - a.words.length || b.words.join(' ').length - a.words.join(' ').length);

function readNumber(tok: string): number | null {
  if (/^\d+(\.\d+)?$/.test(tok)) return Number(tok);
  const frac = /^(\d+)\/(\d+)$/.exec(tok);
  if (frac && Number(frac[2]) > 0) return Number(frac[1]) / Number(frac[2]);
  return tok in NUMBER_WORDS ? NUMBER_WORDS[tok] : null;
}

function parsePart(raw: string): ParsedFood | Unmatched {
  const miss = (why: UnmatchedWhy): Unmatched => ({ text: raw.trim(), why, line: UNMATCHED_LINE[why] });
  let toks = norm(raw).split(' ').filter(Boolean);
  // "150g" and "6oz" typed as one word
  toks = toks.flatMap((t) => { const m = /^(\d+(?:\.\d+)?)(g|oz)$/.exec(t); return m ? [m[1], m[2]] : [t]; });
  if (!toks.length) return miss('unknown');

  let qty: number | null = null;
  let i = 0;
  const first = readNumber(toks[0]);
  if (first !== null) {
    qty = first; i = 1;
    // "1 1/2 cups", "one and a half" is not read (it would be a guess): "1 1/2" is
    const second = toks[1] && /^\d+\/\d+$/.test(toks[1]) ? readNumber(toks[1]) : null;
    if (second !== null && Number.isInteger(first)) { qty = first + second; i = 2; }
  } else if (/^\d/.test(toks[0])) return miss('amount');
  let unit: ServingUnit | 'g' | 'oz' | null = null;
  if (toks[i] && toks[i] in UNIT_WORDS) { unit = UNIT_WORDS[toks[i]]; i++; }
  let rest = toks.slice(i).filter((t) => !FILLER.has(t));
  if (!rest.length) return miss('unknown');
  // the whole of what is left must be one name on the list
  const named = (words: string[]) => NAMES.find((n) => n.words.length === words.length && n.words.every((w, k) => w === words[k]));
  let hit = named(rest);
  // "1 whole avocado": "whole" is the measure, unless it is part of the food's own name ("whole milk")
  if (!hit && unit === null && rest[0] === 'whole' && rest.length > 1 && named(rest.slice(1))) { rest = rest.slice(1); unit = 'each'; hit = named(rest); }
  if (!hit) return miss('unknown');
  const food = hit.food;
  if (qty !== null && !(qty > 0 && qty <= (unit === 'g' ? GRAMS_MAX : QTY_MAX))) return miss('amount');

  let grams: number, outQty: number, outUnit: ServingUnit | 'g';
  const usualServing = qty === null && unit === null;
  if (unit === 'g' || unit === 'oz') {
    if (qty === null) return miss('amount');
    grams = unit === 'g' ? qty : qty * GRAMS_PER_OZ; outQty = Math.round(grams); outUnit = 'g';
  } else {
    outUnit = unit ?? (qty === null ? food.serving.unit : 'each');
    // a bare count ("3 eggs") is "each"; a food with no "each" weight ("2 rice") is not guessed: the athlete picks the amount
    const per = food.grams[outUnit];
    if (per === undefined) return miss('unit');
    outQty = qty ?? food.serving.qty;
    grams = outQty * per;
  }
  if (!(grams > 0 && grams <= GRAMS_MAX)) return miss('amount');
  grams = Math.round(grams * 10) / 10;
  return { text: raw.trim(), foodId: food.id, name: food.name, qty: outQty, unit: outUnit, grams, macros: macrosFor(food, grams), usualServing };
}

/** Read a meal phrase. Every part is either a food on the list with its amount, or unmatched with the reason. */
export function parseMeal(phrase: unknown): ParsedMeal {
  const out: ParsedMeal = { foods: [], unmatched: [] };
  if (typeof phrase !== 'string') return out;
  const parts = phrase.slice(0, PHRASE_MAX_CHARS).split(/[,;\n+]|\s+and\s+|\s+with\s+/i).map((p) => p.trim()).filter(Boolean).slice(0, PARTS_MAX);
  for (const p of parts) {
    const r = parsePart(p);
    if ('foodId' in r) out.foods.push(r); else out.unmatched.push(r);
  }
  return out;
}

/** The athlete's answer to an unmatched part: a food from the list and an amount in one of its own units. Null when it is not one. */
export function confirmFood(text: string, foodId: unknown, qty: unknown, unit: unknown): ParsedFood | null {
  const food = FOODS.find((x) => x.id === foodId);
  const q = Number(qty);
  if (!food || !(q > 0 && q <= QTY_MAX) || typeof unit !== 'string') return null;
  const per = food.grams[unit as ServingUnit];
  if (per === undefined) return null;
  const grams = Math.round(q * per * 10) / 10;
  if (!(grams > 0 && grams <= GRAMS_MAX)) return null;
  return { text, foodId: food.id, name: food.name, qty: q, unit: unit as ServingUnit, grams, macros: macrosFor(food, grams), usualServing: false };
}

const UNIT_SAY: Readonly<Record<ServingUnit | 'g', [string, string]>> = {
  each: ['', ''], cup: ['cup', 'cups'], slice: ['slice', 'slices'], tbsp: ['tbsp', 'tbsp'], tsp: ['tsp', 'tsp'], scoop: ['scoop', 'scoops'], can: ['can', 'cans'], handful: ['handful', 'handfuls'], g: ['g', 'g'],
};
/** "3 x Egg (about 150 g)", "1 cup White rice (about 158 g), the usual serving". */
export function amountLine(p: Pick<ParsedFood, 'qty' | 'unit' | 'name' | 'grams' | 'usualServing'>): string {
  const u = UNIT_SAY[p.unit][p.qty === 1 ? 0 : 1];
  const head = p.unit === 'g' ? `${p.qty} g ${p.name}` : p.unit === 'each' ? `${p.qty} x ${p.name}` : `${p.qty} ${u} ${p.name}`;
  const grams = p.unit === 'g' ? '' : ` (about ${Math.round(p.grams)} g)`;
  return `${head}${grams}${p.usualServing ? ', the usual serving' : ''}`;
}
