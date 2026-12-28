/**
 * lib/kitchens/nutrition/foods.ts — quality pass 6, item #60: THE FOOD LIST KEPT IN FEL.
 *
 * The meal log (./parse.ts) matches what the athlete types against THIS list and nothing else. There is no outside nutrition
 * service: no lookup, no search, no request of any kind (./no-network.test.ts reads this folder for one).
 *
 * EVERY ROW: the names it answers to, energy and macros per 100 g, and the serving sizes it knows in grams ("each" = one egg, one
 * banana, one fillet). `serving` is the size used when no amount is typed, and the log says so on the row ("1 cup, the usual
 * serving") so it is never a silent guess.
 *
 * assumption: the per-100 g figures and the serving weights are ordinary reference values for plain, cooked-where-noted foods,
 * rounded and written from general knowledge for this pass. They are estimates for a training log, shown with the word "about".
 * THE OWNER (OR A DIETITIAN THE OWNER NAMES) SHOULD CHECK EVERY ROW BEFORE mirrorLoop.nutritionLog IS TURNED ON.
 *
 * Pure data. A food that is not here is not matched; it is shown to the athlete to confirm (./parse.ts).
 */
import type { Macros } from '../types';

export type ServingUnit = 'each' | 'cup' | 'slice' | 'tbsp' | 'tsp' | 'scoop' | 'can' | 'handful';

export interface Food {
  id: string;
  /** How the log shows it. */
  name: string;
  /** Lower-case names it answers to, singular. The parser also tries each with a plural "s"/"es". */
  aliases: readonly string[];
  /** Per 100 g. */
  per100: Macros;
  /** Grams in one of each unit this food knows. */
  grams: Partial<Record<ServingUnit, number>>;
  /** The serving used when no amount is typed. */
  serving: { qty: number; unit: ServingUnit };
}

const f = (id: string, name: string, aliases: string[], kcal: number, proteinG: number, carbG: number, fatG: number, grams: Food['grams'], unit: ServingUnit, qty = 1): Food =>
  ({ id, name, aliases, per100: { kcal, proteinG, carbG, fatG }, grams, serving: { qty, unit } });

export const FOODS: readonly Food[] = [
  f('egg', 'Egg', ['egg', 'whole egg'], 143, 12.6, 0.7, 9.5, { each: 50 }, 'each'),
  f('egg-white', 'Egg white', ['egg white'], 52, 10.9, 0.7, 0.2, { each: 33, cup: 243 }, 'each'),
  f('chicken-breast', 'Chicken breast', ['chicken breast', 'chicken'], 165, 31, 0, 3.6, { each: 120, cup: 140 }, 'each'),
  f('chicken-thigh', 'Chicken thigh', ['chicken thigh'], 209, 26, 0, 10.9, { each: 110 }, 'each'),
  f('ground-beef', 'Ground beef', ['ground beef', 'beef patty', 'burger patty'], 217, 26.1, 0, 11.8, { each: 113, cup: 150 }, 'each'),
  f('steak', 'Steak', ['steak', 'sirloin'], 206, 27, 0, 10, { each: 170 }, 'each'),
  f('salmon', 'Salmon', ['salmon', 'salmon fillet'], 206, 22, 0, 12.4, { each: 150 }, 'each'),
  f('tuna', 'Tuna (canned in water)', ['tuna', 'canned tuna'], 116, 25.5, 0, 0.8, { can: 140, each: 140 }, 'can'),
  f('turkey-breast', 'Turkey breast', ['turkey breast', 'turkey', 'sliced turkey'], 135, 30, 0, 1, { slice: 28, each: 28 }, 'slice', 3),
  f('shrimp', 'Shrimp', ['shrimp', 'prawn'], 99, 24, 0.2, 0.3, { each: 6, cup: 145 }, 'cup'),
  f('tofu', 'Tofu (firm)', ['tofu', 'firm tofu'], 144, 17.3, 2.8, 8.7, { cup: 252, each: 100 }, 'each'),
  f('white-rice', 'White rice', ['rice', 'white rice'], 130, 2.7, 28.2, 0.3, { cup: 158 }, 'cup'),
  f('brown-rice', 'Brown rice', ['brown rice'], 123, 2.7, 25.6, 1, { cup: 195 }, 'cup'),
  f('quinoa', 'Quinoa', ['quinoa'], 120, 4.4, 21.3, 1.9, { cup: 185 }, 'cup'),
  f('pasta', 'Pasta', ['pasta', 'spaghetti', 'noodle'], 158, 5.8, 30.9, 0.9, { cup: 140 }, 'cup'),
  f('oats', 'Oats (dry)', ['oat', 'rolled oat', 'dry oat'], 389, 16.9, 66.3, 6.9, { cup: 81 }, 'cup', 0.5),
  f('oatmeal', 'Oatmeal (cooked)', ['oatmeal', 'porridge'], 71, 2.5, 12, 1.5, { cup: 234 }, 'cup'),
  f('bread', 'Bread', ['bread', 'toast', 'slice of bread'], 265, 9, 49, 3.2, { slice: 28, each: 28 }, 'slice'),
  f('tortilla', 'Flour tortilla', ['tortilla', 'flour tortilla', 'wrap'], 312, 8, 52, 8, { each: 45 }, 'each'),
  f('bagel', 'Bagel', ['bagel'], 257, 10, 50, 1.6, { each: 100 }, 'each'),
  f('potato', 'Potato (baked)', ['potato', 'baked potato'], 93, 2.5, 21, 0.1, { each: 173, cup: 122 }, 'each'),
  f('sweet-potato', 'Sweet potato (baked)', ['sweet potato', 'yam'], 90, 2, 20.7, 0.2, { each: 130, cup: 200 }, 'each'),
  f('banana', 'Banana', ['banana'], 89, 1.1, 22.8, 0.3, { each: 118 }, 'each'),
  f('apple', 'Apple', ['apple'], 52, 0.3, 13.8, 0.2, { each: 182 }, 'each'),
  f('orange', 'Orange', ['orange'], 47, 0.9, 11.8, 0.1, { each: 131 }, 'each'),
  f('blueberries', 'Blueberries', ['blueberry', 'blueberrie'], 57, 0.7, 14.5, 0.3, { cup: 148, handful: 40 }, 'cup'),
  f('strawberries', 'Strawberries', ['strawberry', 'strawberrie'], 32, 0.7, 7.7, 0.3, { cup: 152, each: 12, handful: 60 }, 'cup'),
  f('broccoli', 'Broccoli', ['broccoli'], 35, 2.4, 7.2, 0.4, { cup: 156 }, 'cup'),
  f('spinach', 'Spinach', ['spinach'], 23, 2.9, 3.6, 0.4, { cup: 30, handful: 30 }, 'cup'),
  f('avocado', 'Avocado', ['avocado'], 160, 2, 8.5, 14.7, { each: 150 }, 'each', 0.5),
  f('black-beans', 'Black beans', ['black bean', 'bean'], 132, 8.9, 23.7, 0.5, { cup: 172, can: 240 }, 'cup', 0.5),
  f('lentils', 'Lentils', ['lentil'], 116, 9, 20.1, 0.4, { cup: 198 }, 'cup', 0.5),
  f('milk', 'Milk (whole)', ['milk', 'whole milk', 'glass of milk'], 61, 3.2, 4.8, 3.3, { cup: 244 }, 'cup'),
  f('greek-yogurt', 'Greek yogurt (plain, nonfat)', ['greek yogurt', 'yogurt', 'yoghurt', 'greek yoghurt'], 59, 10.2, 3.6, 0.4, { cup: 245, each: 170 }, 'each'),
  f('cottage-cheese', 'Cottage cheese', ['cottage cheese'], 98, 11.1, 3.4, 4.3, { cup: 226 }, 'cup', 0.5),
  f('cheddar', 'Cheddar cheese', ['cheese', 'cheddar', 'cheddar cheese'], 403, 24.9, 1.3, 33.1, { slice: 28, each: 28, cup: 113 }, 'slice'),
  f('peanut-butter', 'Peanut butter', ['peanut butter', 'pb'], 588, 25, 20, 50, { tbsp: 16, tsp: 5.3 }, 'tbsp', 2),
  f('almonds', 'Almonds', ['almond'], 579, 21.2, 21.6, 49.9, { handful: 28, each: 1.2, cup: 143 }, 'handful'),
  f('olive-oil', 'Olive oil', ['olive oil', 'oil'], 884, 0, 0, 100, { tbsp: 13.5, tsp: 4.5 }, 'tbsp'),
  f('butter', 'Butter', ['butter'], 717, 0.9, 0.1, 81, { tbsp: 14, tsp: 4.7 }, 'tbsp'),
  f('honey', 'Honey', ['honey'], 304, 0.3, 82.4, 0, { tbsp: 21, tsp: 7 }, 'tbsp'),
  f('whey', 'Whey protein', ['whey', 'whey protein', 'protein powder', 'protein shake'], 400, 80, 8, 6, { scoop: 30, each: 30 }, 'scoop'),
  f('orange-juice', 'Orange juice', ['orange juice', 'oj'], 45, 0.7, 10.4, 0.2, { cup: 248 }, 'cup'),
];

export const foodById = (id: string): Food | null => FOODS.find((x) => x.id === id) ?? null;

/** The macros of `grams` of a food, rounded to one decimal (kcal to a whole number). */
export function macrosFor(food: Food, grams: number): Macros {
  const k = grams / 100;
  const r1 = (v: number) => Math.round(v * k * 10) / 10;
  return { kcal: Math.round(food.per100.kcal * k), proteinG: r1(food.per100.proteinG), carbG: r1(food.per100.carbG), fatG: r1(food.per100.fatG) };
}
