// quality pass 6, item #60, the proofs: a fixed set of meal phrases gives the expected foods and amounts; ring totals equal the
// sum of confirmed foods; a food the list does not know is shown for confirmation and never guessed.
import { describe, expect, it } from 'vitest';
import { FOODS, foodById, macrosFor } from './foods';
import { GRAMS_PER_OZ, PARTS_MAX, amountLine, confirmFood, parseMeal } from './parse';
import {
  NUTRITION_STORE_KEY, RING_IDS, ROWS_DAY_MAX, addConfirmed, emptyNutritionState, readNutritionState, removeRow, ringsFor, rowMacros, setTargets, totalsOf,
  writeNutritionState,
} from './rings';

const read = (phrase: string) => parseMeal(phrase).foods.map((f) => [f.foodId, f.qty, f.unit, f.grams]);
const TODAY = '2026-12-22';

describe('#60 THE PROOF: fixed meal phrases give the expected foods and amounts', () => {
  it.each([
    ['3 eggs, chicken breast, rice', [['egg', 3, 'each', 150], ['chicken-breast', 1, 'each', 120], ['white-rice', 1, 'cup', 158]]],
    ['2 slices of toast and a banana', [['bread', 2, 'slice', 56], ['banana', 1, 'each', 118]]],
    ['1 cup oatmeal with 2 tbsp peanut butter', [['oatmeal', 1, 'cup', 234], ['peanut-butter', 2, 'tbsp', 32]]],
    ['200g grilled chicken breast, 1/2 cup brown rice, broccoli', [['chicken-breast', 200, 'g', 200], ['brown-rice', 0.5, 'cup', 97.5], ['broccoli', 1, 'cup', 156]]],
    ['6 oz salmon; 1 sweet potato; half an avocado', [['salmon', 170, 'g', 170.1], ['sweet-potato', 1, 'each', 130], ['avocado', 0.5, 'each', 75]]],
    ['two scoops whey + 1 cup milk', [['whey', 2, 'scoop', 60], ['milk', 1, 'cup', 244]]],
    ['Greek yogurt\nblueberries\na handful of almonds', [['greek-yogurt', 1, 'each', 170], ['blueberries', 1, 'cup', 148], ['almonds', 1, 'handful', 28]]],
    ['1 1/2 cups pasta', [['pasta', 1.5, 'cup', 210]]],
    ['150g rice', [['white-rice', 150, 'g', 150]]],
    ['EGGS', [['egg', 1, 'each', 50]]],
    ['1 whole avocado, whole milk', [['avocado', 1, 'each', 150], ['milk', 1, 'cup', 244]]],
  ] as const)('"%s"', (phrase, want) => {
    const meal = parseMeal(phrase);
    expect(read(phrase)).toEqual(want);
    expect(meal.unmatched).toEqual([]);
  });

  it('the macros are the list\'s per-100 g figures times the grams, and an amount that was not typed says so', () => {
    const [eggs, chicken, rice] = parseMeal('3 eggs, chicken breast, rice').foods;
    expect(eggs.macros).toEqual(macrosFor(foodById('egg')!, 150));
    expect(eggs.macros).toEqual({ kcal: 215, proteinG: 18.9, carbG: 1, fatG: 14.3 });      // 150 g of 143 / 12.6 / 0.7 / 9.5 per 100 g
    expect([eggs.usualServing, chicken.usualServing, rice.usualServing]).toEqual([false, true, true]);
    expect(amountLine(eggs)).toBe('3 x Egg (about 150 g)');
    expect(amountLine(rice)).toBe('1 cup White rice (about 158 g), the usual serving');
    expect(amountLine(parseMeal('200g chicken').foods[0])).toBe('200 g Chicken breast');
    expect(GRAMS_PER_OZ).toBe(28.35);
  });
});

describe('#60 never guessed silently', () => {
  it.each([
    ['dragonfruit smoothie', 'unknown'],
    ['chicken sandwich', 'unknown'],          // "chicken" is on the list; a sandwich is not chicken
    ['fried rice', 'unknown'],                // "fried" changes the food
    ['rice pudding', 'unknown'],
    ['pizza', 'unknown'],
    ['2 cups of eggs', 'unit'],               // no weight for a cup of eggs
    ['2 rice', 'unit'],                       // two what?
    ['3 slices of banana', 'unit'],
    ['12x eggs', 'amount'],
    ['900 eggs', 'amount'],
    ['5000g rice', 'amount'],
    ['cup', 'unknown'],
  ] as const)('"%s" is shown for confirmation (%s), with nothing matched', (phrase, why) => {
    const meal = parseMeal(phrase);
    expect(meal.foods).toEqual([]);
    expect(meal.unmatched).toHaveLength(1);
    expect(meal.unmatched[0]).toMatchObject({ text: phrase, why });
    expect(meal.unmatched[0].line.length).toBeGreaterThan(10);
  });

  it('a mixed phrase: the known foods are read, the unknown one is listed, and every part is in exactly one of the two', () => {
    const meal = parseMeal('3 eggs, mystery stew, rice, 2 cups of eggs');
    expect(meal.foods.map((f) => f.foodId)).toEqual(['egg', 'white-rice']);
    expect(meal.unmatched.map((u) => [u.text, u.why])).toEqual([['mystery stew', 'unknown'], ['2 cups of eggs', 'unit']]);
    expect(meal.foods.length + meal.unmatched.length).toBe(4);
  });

  it('an unmatched part adds nothing until the athlete picks a food and an amount for it', () => {
    const meal = parseMeal('mystery stew');
    let s = addConfirmed(emptyNutritionState(), TODAY, meal.foods);
    expect(totalsOf(s.days[TODAY] ?? [])).toEqual({ kcal: 0, proteinG: 0, carbG: 0, fatG: 0 });
    const picked = confirmFood('mystery stew', 'black-beans', 1, 'cup')!;
    expect(picked).toMatchObject({ foodId: 'black-beans', qty: 1, unit: 'cup', grams: 172, usualServing: false, text: 'mystery stew' });
    s = addConfirmed(s, TODAY, [picked]);
    expect(totalsOf(s.days[TODAY])).toEqual(picked.macros);
    for (const bad of [confirmFood('x', 'nope', 1, 'cup'), confirmFood('x', 'egg', 1, 'cup'), confirmFood('x', 'egg', 0, 'each'), confirmFood('x', 'egg', 999, 'each'), confirmFood('x', 'egg', '2', 7)]) expect(bad).toBeNull();
  });

  it('empty and junk input reads as nothing; a very long list is cut at the cap', () => {
    for (const junk of ['', '   ', ',,,', null, undefined, 42]) expect(parseMeal(junk)).toEqual({ foods: [], unmatched: [] });
    const many = parseMeal(Array.from({ length: 40 }, () => 'egg').join(', '));
    expect(many.foods.length + many.unmatched.length).toBe(PARTS_MAX);
  });
});

describe('#60 the food list', () => {
  it('every food: a unique id, sane per-100 g figures whose calories agree with its macros, and a usual serving it has a weight for', () => {
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length);
    expect(FOODS.length).toBeGreaterThanOrEqual(40);
    for (const f of FOODS) {
      const { kcal, proteinG, carbG, fatG } = f.per100;
      expect(proteinG + carbG + fatG, f.id).toBeLessThanOrEqual(101);
      for (const v of [kcal, proteinG, carbG, fatG]) expect(v, f.id).toBeGreaterThanOrEqual(0);
      const fromMacros = proteinG * 4 + carbG * 4 + fatG * 9;
      expect(Math.abs(kcal - fromMacros), `${f.id}: ${kcal} kcal against ${fromMacros} from its macros`).toBeLessThanOrEqual(Math.max(25, kcal * 0.2));
      expect(f.grams[f.serving.unit], f.id).toBeGreaterThan(0);
      expect(f.aliases.length, f.id).toBeGreaterThan(0);
      for (const a of f.aliases) expect(a, f.id).toBe(a.toLowerCase());
    }
  });
  it('no two foods answer to the same name, and every food is found by each of its names', () => {
    const seen = new Map<string, string>();
    for (const f of FOODS) for (const a of f.aliases) { expect(seen.get(a), `"${a}" in ${f.id} and ${seen.get(a)}`).toBeUndefined(); seen.set(a, f.id); }
    for (const f of FOODS) for (const a of f.aliases) expect(parseMeal(a).foods.map((x) => x.foodId), a).toEqual([f.id]);
  });
});

describe('#60 THE PROOF: ring totals equal the sum of confirmed foods', () => {
  const sum = (rows: { foodId: string; grams: number }[]) => {
    const t = rows.map(rowMacros).reduce((a, m) => ({ kcal: a.kcal + m.kcal, proteinG: a.proteinG + m.proteinG, carbG: a.carbG + m.carbG, fatG: a.fatG + m.fatG }), { kcal: 0, proteinG: 0, carbG: 0, fatG: 0 });
    return { kcal: Math.round(t.kcal), proteinG: Math.round(t.proteinG * 10) / 10, carbG: Math.round(t.carbG * 10) / 10, fatG: Math.round(t.fatG * 10) / 10 };
  };
  it('each ring is exactly the sum of the confirmed rows, after every add and every remove', () => {
    let s = emptyNutritionState();
    for (const phrase of ['3 eggs, chicken breast, rice', '2 slices of toast and a banana', '1 cup oatmeal with 2 tbsp peanut butter', 'mystery stew, 6 oz salmon']) {
      s = addConfirmed(s, TODAY, parseMeal(phrase).foods);
      const rows = s.days[TODAY];
      const totals = totalsOf(rows);
      expect(totals).toEqual(sum(rows));
      expect(ringsFor(totals, null).map((r) => r.total)).toEqual(RING_IDS.map((id) => totals[id]));
    }
    expect(s.days[TODAY]).toHaveLength(8);                       // the stew is not there
    expect(totalsOf(s.days[TODAY])).toEqual({ kcal: 1575, proteinG: 118, carbG: 134.4, fatG: 61.9 });
    s = removeRow(s, TODAY, s.days[TODAY][0].id);
    expect(totalsOf(s.days[TODAY])).toEqual(sum(s.days[TODAY]));
    expect(s.days[TODAY]).toHaveLength(7);
  });
  it('the fixed day by hand: 3 eggs + chicken breast + rice', () => {
    const s = addConfirmed(emptyNutritionState(), TODAY, parseMeal('3 eggs, chicken breast, rice').foods);
    // eggs 150 g: 215 / 18.9 / 1 / 14.3   chicken 120 g: 198 / 37.2 / 0 / 4.3   rice 158 g: 205 / 4.3 / 44.6 / 0.5
    expect(totalsOf(s.days[TODAY])).toEqual({ kcal: 618, proteinG: 60.4, carbG: 45.6, fatG: 19.1 });
  });
  it('a ring fills against the athlete\'s OWN number only; with none it is a plain total, and FEL sets no target', () => {
    const totals = { kcal: 618, proteinG: 60.4, carbG: 45.7, fatG: 19.1 };
    expect(ringsFor(totals, null).every((r) => r.target === null && r.share === null)).toBe(true);
    expect(emptyNutritionState().targets).toBeNull();
    const withTargets = setTargets(emptyNutritionState(), { kcal: '2472', proteinG: 120.8, carbG: '', fatG: -4 });
    expect(withTargets.targets).toEqual({ kcal: 2472, proteinG: 121 });
    const rings = ringsFor(totals, withTargets.targets);
    expect(rings.find((r) => r.id === 'kcal')).toMatchObject({ total: 618, target: 2472, share: 0.25 });
    expect(rings.find((r) => r.id === 'carbG')).toMatchObject({ target: null, share: null });
    expect(ringsFor({ ...totals, kcal: 9000 }, { kcal: 2000 })[0].share).toBe(1);
    expect(setTargets(withTargets, {}).targets).toBeNull();
  });
  it('kept on the device under one key; the macros are worked out from the list on every read, never trusted from storage', () => {
    const m = new Map<string, string>();
    const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    const s = addConfirmed(emptyNutritionState(), TODAY, parseMeal('3 eggs').foods);
    writeNutritionState(s, st);
    expect([...m.keys()]).toEqual([NUTRITION_STORE_KEY]);
    expect(readNutritionState(st)).toEqual(s);
    expect(m.get(NUTRITION_STORE_KEY)).not.toMatch(/kcal|protein/);
    m.set(NUTRITION_STORE_KEY, JSON.stringify({ v: 1, days: { [TODAY]: [{ id: 'a', foodId: 'egg', grams: 50, label: 'Egg', macros: { kcal: 99999 } }, { id: 'b', foodId: 'ghost', grams: 50, label: 'x' }], 'not-a-day': [] }, targets: { kcal: 1e9 } }));
    const back = readNutritionState(st);
    expect(back.days[TODAY].map((r) => r.foodId)).toEqual(['egg']);
    expect(totalsOf(back.days[TODAY]).kcal).toBe(72);
    expect(back.targets).toBeNull();
    for (const raw of ['{', 'null', '[]', '{"v":2}']) expect(readNutritionState({ getItem: () => raw, setItem: () => {} })).toEqual(emptyNutritionState());
  });
  it('a day holds at most the cap, and a bad day or food adds nothing', () => {
    let s = emptyNutritionState();
    const egg = parseMeal('egg').foods;
    for (let i = 0; i < ROWS_DAY_MAX + 5; i++) s = addConfirmed(s, TODAY, egg);
    expect(s.days[TODAY]).toHaveLength(ROWS_DAY_MAX);
    expect(addConfirmed(s, 'yesterday', egg)).toBe(s);
    const e = emptyNutritionState();
    expect(addConfirmed(e, TODAY, [{ foodId: 'ghost', grams: 10, name: 'x' }, { foodId: 'egg', grams: 0, name: 'Egg' }])).toBe(e);
  });
});
