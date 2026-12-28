/**
 * QUALITY PASS 13 — what the city's people say (`city.peopleGreetLines`, ships 0). A small bank, plain words, kind only.
 *
 *   rules   the design doc's (docs/DESIGN-REPUTATION-RIVALRIES-HYPE-EVENTS.md): people talk about what you DID, never who you are
 *           (no name, no place you live, no age); nobody is cold, afraid or cross; being away is never held against you ("been a
 *           while, good to see you"); no health words, no promise about your body, no money, no dare.
 *   shape   an opener by how well they know you (cityMemory's tier), then, from a familiar face up, one clause about the last thing
 *           they saw you do and when. A stranger remembers nothing, so says nothing about before.
 *   pure    the same ask gives the same line (the roll is handed in).
 */

import type { MemoryTier, SawKind } from './cityMemory';

/** Openers by tier: stranger, familiar face, knows you, friend. */
export const OPENERS: Readonly<Record<MemoryTier, readonly string[]>> = {
  0: ['Hey there.', 'Hi. Nice to meet you.', 'Hello. Good to see a new face.'],
  1: ['Back again.', 'Hey, you are back.', 'Good to see you again.'],
  2: ['Hey, good to see you.', 'There you are.', 'Glad you came by.'],
  3: ['My friend. Good to see you.', 'Always good to see you.', 'Hey, friend. Glad you are here.'],
};
/** A stranger who has heard of you (the reputation step handed in is Regular or more): still no name, still kind. */
export const HEARD_OF_YOU: readonly string[] = ['Hey. I hear good things about your game.', 'Hi. People here speak well of you.'];
/** After a week or more away (a familiar face and up): glad, never a telling-off. */
export const BEEN_A_WHILE: readonly string[] = ['Been a while. Good to see you.', 'It has been a while. Welcome back.'];
/** The last thing they saw you do; `{when}` is filled from WHEN. A plain visit has no clause. */
export const SAW_LINES: Readonly<Record<SawKind, readonly string[]>> = {
  visit: [],
  run: ['You were moving fast {when}.', 'Saw you fly past {when}.'],
  hello: ['Thanks for stopping by {when}.'],
  ride: ['Saw you ride by {when}.', 'Nice riding {when}.'],
  jump: ['Saw that jump {when}.', 'Nice jump {when}.'],
  game: ['Good game {when}.', 'Saw you play {when}.'],
};
/** How long ago, in words: today, one day, a few days, a week or more. */
export const WHEN = ['earlier', 'yesterday', 'the other day', 'a while back'] as const;
/** Said with a cheer (a jump or a game near them). */
export const CHEER_LINES: readonly string[] = ['Nice one!', 'Whoa, nice!', 'That was great!'];

/** assumption: a week away is "a while". */
export const AWAY_DAYS = 7;
export const whenOf = (daysAgo: number): string => WHEN[daysAgo <= 0 ? 0 : daysAgo === 1 ? 1 : daysAgo < AWAY_DAYS ? 2 : 3];

const pick = <T,>(list: readonly T[], roll: number): T => list[Math.min(list.length - 1, Math.max(0, Math.floor(roll * list.length)))];

export interface LineAsk {
  /** How well they knew you when the city loaded. */
  tier: MemoryTier;
  /** The last thing they saw (null: nothing remembered). */
  saw: SawKind | null;
  /** Whole days since they last met you (null: never). */
  daysAgo: number | null;
  /** The reputation step handed in (0 New here … 4 Local legend). */
  rep: number;
  /** 0..1, from the reaction's own seeded roll. */
  roll: number;
}

/** The greeting for this person now. Pure. */
export function greetingLine(a: LineAsk): string {
  const roll2 = (a.roll * 7.31) % 1;
  if (a.tier === 0) return a.rep >= 2 ? pick(HEARD_OF_YOU, a.roll) : pick(OPENERS[0], a.roll);
  const days = a.daysAgo ?? 0;
  const open = days >= AWAY_DAYS ? pick(BEEN_A_WHILE, a.roll) : pick(OPENERS[a.tier], a.roll);
  const saw = a.saw ? SAW_LINES[a.saw] : [];
  return saw.length ? `${open} ${pick(saw, roll2).replace('{when}', whenOf(days))}` : open;
}

export const cheerLine = (roll: number): string => pick(CHEER_LINES, roll);

// quality pass 15: AN OPTIONAL HOOK. Another system (a finished World Event's thanks, Tournament Hype's talk; connected in
// cityRepLink.ts) may offer the line for one greeting or cheer. Absent, or answering nothing, the bank above speaks as before.
/** What is asked: the reaction, the door the person's stand belongs to ('' the square), and the reaction's own 0..1 roll. */
export interface CityLineAsk { kind: 'greet' | 'cheer'; door: string; roll: number }
export type CityLineHook = (ask: CityLineAsk) => string | null | undefined;
/** The longest line a hook may hand in (the bank's own limit). */
export const HOOK_LINE_MAX = 72;
let lineHook: CityLineHook | null = null;
export function setCityLineHook(hook: CityLineHook | null): void { lineHook = hook; }
/** The hook's line for this ask, or null: no hook, nothing to say, a throw, or something that is not a short line. */
export function hookedLine(ask: CityLineAsk): string | null {
  if (!lineHook) return null;
  try { const s = lineHook(ask); return typeof s === 'string' && s.length > 0 && s.length <= HOOK_LINE_MAX ? s : null; } catch { return null; }
}

/** Every line the bank can say (the tests sweep these for words that do not belong). */
export function allLines(): string[] {
  const out = new Set<string>([...HEARD_OF_YOU, ...CHEER_LINES, ...OPENERS[0]]);
  for (const tier of [1, 2, 3] as const) for (const open of [...OPENERS[tier], ...BEEN_A_WHILE]) {
    out.add(open);
    for (const list of Object.values(SAW_LINES)) for (const l of list) for (const w of WHEN) out.add(`${open} ${l.replace('{when}', w)}`);
  }
  return [...out];
}
