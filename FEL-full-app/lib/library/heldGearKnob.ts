// lane/workout-moves (2026-12-28): the switch of the gear in an exercise demo's hands, on its own so the page can ask without loading Babylon.
import { feel } from '../feel-panel/feel';

/** What the hands hold is drawn: no, as before (0) / yes (1). Knob `library.heldGear`. The hands close either way. Owner, 2026-12-29: yes. */
export const HELD_GEAR_ON = 1;
export const heldGearOn = (): boolean => feel('library.heldGear', HELD_GEAR_ON) >= 0.5;

/** Exercises whose own weight is not the one the loop would draw (a rope, a V-bar, one weight in both hands, a bell in one hand only, a dumbbell
 *  stood on): nothing is drawn for them, never a wrong one. By the variation's name; `*` is any loop. */
const OTHER_GEAR: readonly { bases: RegExp; gear?: string; why: string }[] = [
  { bases: /(^|-)rop(-|$)/, why: 'a rope, not a bar' },
  { bases: /(^|-)v-bar(-|$)/, why: 'a V-bar, not a straight one' },
  { bases: /^(stand-tricep-extension|db-overhead-ext|overhead-tricep-extension|seat-tricep-press)$/, why: 'one weight held in both hands' },
  { bases: /^calf-rais$/, gear: 'dumbbell', why: 'the dumbbell is stood on' },
  { bases: /^(sumo-dl|offset-kb|suitcase|split-squat|front)$/, gear: 'kettlebell', why: 'one kettlebell, the loop holds two' },
  { bases: /^(thrust-db|seated-db)$/, why: 'one dumbbell laid across the hips or stood on the knees' },
  { bases: /^good-morning$/, why: 'one weight at the chest; the loop holds a bar on the back' },
  { bases: /^(rack-reverse-lunge|goblet-reverse-lunge)$/, why: 'held at the chest, the loop holds them at the sides' },
];
/** The equipment the demo's stage may draw in the hands: the exercise's own, or none. */
export function handGear(e: { variation: string; equipment: readonly string[] }): readonly string[] {
  const [base, ...mods] = e.variation.split('+');
  if (mods.some((m) => m === 'offset' || (m === 'neutral-grip' && e.equipment.includes('cable')))) return [];
  if (e.equipment.includes('machine') && /(^|-)smith-|^lung-sprint$/.test(base)) return [...e.equipment, 'barbell'];   // a guided bar is a bar
  return OTHER_GEAR.some((o) => o.bases.test(base) && (!o.gear || e.equipment.includes(o.gear))) ? [] : e.equipment;
}
