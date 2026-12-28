/**
 * lib/hype/lines.ts — quality pass 15: every word Tournament Hype shows or puts in a city person's mouth. Pure.
 *
 *   rules   the design doc's: no fee, no prize, nothing staked; nobody is scolded for resting or for staying away; no name, no age,
 *           nothing about who the player is; plain words a young reader can follow; no digits in a line a person says.
 *   pools   a card line and a poster line per stage (`{name}`, `{venue}`, `{when}` filled in), and what people at the venue say
 *           per stage (`{short}`, `{when}`): the lines handed to pass 13's line bank through its hook.
 * assumption: every line is a first draft, unread on a screen.
 */
import { HYPE_STAGES, type HypeRead, type HypeStage } from './hype';

/** The stage in plain words (the card's chip). */
export const STAGE_WORDS: Readonly<Record<HypeStage, string>> = {
  quiet: 'Nothing coming up yet',
  posted: 'The poster is up',
  building: 'Word is getting round',
  high: 'The city is buzzing',
  today: 'It is today',
  after: 'Winding down',
};

export const HYPE_COPY = {
  title: 'Coming up in the city',
  playThere: (venue: string): string => `Play at ${venue}`,
  how: 'Hype builds by itself as the day gets closer, and more when the venue knows you. It is for fun, and it costs nothing.',
} as const;

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen'] as const;
/** Days to go in words: "today", "tomorrow", "in three days", "soon" past what the words cover. */
export function whenWords(daysUntil: number | null): string {
  if (daysUntil === null || !Number.isFinite(daysUntil)) return 'soon';
  const d = Math.max(0, Math.floor(daysUntil));
  return d === 0 ? 'today' : d === 1 ? 'tomorrow' : d < NUMBER_WORDS.length ? `in ${NUMBER_WORDS[d]} days` : 'soon';
}

/** The reputation card's line per stage (quiet has none: the card stays as it was). */
export const CARD_LINES: Readonly<Record<Exclude<HypeStage, 'quiet'>, string>> = {
  posted: '{name} is {when} at {venue}. The poster just went up.',
  building: '{name} is {when} at {venue}. People are starting to talk about it.',
  high: '{name} is {when} at {venue}. The whole street is looking forward to it.',
  today: '{name} is today at {venue}. The stands are filling up.',
  after: '{name} is done at {venue}. Thanks for being part of it. See you at the next one.',
};
/** The poster's words at the venue (the city page shows it while you are in the venue's district). */
export const POSTER_LINES: Readonly<Record<Exclude<HypeStage, 'quiet'>, string>> = {
  posted: '{name}, {when}.',
  building: '{name}, {when}. Come and watch, or come and play.',
  high: '{name}, {when}. Banners are up along the street.',
  today: '{name}, today. Everyone is welcome.',
  after: '{name}: thank you, everyone. See you at the next one.',
};
/** What people at the venue say (pass 13's greeting chip). No digits, no names, kind only. */
export const PEOPLE_LINES: Readonly<Record<Exclude<HypeStage, 'quiet' | 'posted'>, readonly string[]>> = {
  building: ['The poster is up. It is {when}, you know.', 'People keep asking about {short}. It is {when}.'],
  high: ['Everyone is talking about {short}. It is {when}.', 'The banners are up. It is {when}, you know.', 'Hope to see you at {short}. It is {when}.'],
  today: ['It is today. Good luck out there.', 'Big day. We will be cheering for you.', 'The stands are full. Have fun out there.'],
  after: ['That was a great day. See you at the next one.', 'Thanks for coming out. That was fun to watch.'],
};

const fill = (line: string, r: Pick<HypeRead, 'name' | 'short' | 'venue' | 'daysUntil'>): string =>
  line.replace('{name}', r.name).replace('{short}', r.short).replace('{venue}', r.venue).replace('{when}', whenWords(r.daysUntil));
const pick = <T,>(list: readonly T[], roll: number): T => list[Math.min(list.length - 1, Math.max(0, Math.floor((Number.isFinite(roll) ? roll : 0) * list.length)))];

/** The card's line for one event, or null while nothing is coming up. */
export const cardLine = (r: HypeRead): string | null => (r.stage === 'quiet' ? null : fill(CARD_LINES[r.stage], r));
/** The poster's line, or null with no poster and no banner up. */
export const posterLine = (r: HypeRead): string | null => (r.stage === 'quiet' || (!r.poster && !r.banner) ? null : fill(POSTER_LINES[r.stage], r));
/** What a person at the venue says about it, or null while there is nothing to say yet. `roll` is 0..1. */
export function peopleLine(r: HypeRead, roll: number): string | null {
  if (r.stage === 'quiet' || r.stage === 'posted') return null;
  return fill(pick(PEOPLE_LINES[r.stage], roll), r);
}

/** Every line this file can produce for these events, on every day of a lead-up (the tests sweep them). */
export function allHypeLines(events: ReadonlyArray<Pick<HypeRead, 'name' | 'short' | 'venue'>>, maxDays = 14): string[] {
  const out = new Set<string>([HYPE_COPY.title, HYPE_COPY.how, ...HYPE_STAGES.map((s) => STAGE_WORDS[s])]);
  for (const e of events) {
    out.add(HYPE_COPY.playThere(e.venue));
    for (let d = 0; d <= maxDays; d++) {
      const r = { ...e, daysUntil: d };
      for (const l of Object.values(CARD_LINES)) out.add(fill(l, r));
      for (const l of Object.values(POSTER_LINES)) out.add(fill(l, r));
      for (const pool of Object.values(PEOPLE_LINES)) for (const l of pool) out.add(fill(l, r));
    }
  }
  return [...out];
}
