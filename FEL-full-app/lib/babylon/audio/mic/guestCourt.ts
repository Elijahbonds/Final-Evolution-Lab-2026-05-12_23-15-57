// A GUEST MC NEVER NAMES ITS HOME COURT (2026-12-27, with the three courts of nexus/courtSets.ts).
//
// Every MC's script is written for one court: Boardwalk's lines say "Venice", "the pier", "sand on the court"; Velvet's say
// "rooftop" and "skyline". The rec gym, the car-park court and the night court have no MC of their own yet (a script and a voice
// bank each is the mic lane's work), so they borrow one (cast.ts MC_BY_COURT). A borrowed MC keeps every line that could be said
// anywhere and drops the ones that name the place it is not in; a moment whose every line names the place (the welcome) is simply
// not said. On an MC's own court nothing is dropped: the same array comes back.
// MEASURED on the shipped scripts (387 lines each): kept away from home — Uncle June 319 (2 moments silent), Velvet 329 (4),
// Nova 246 (8), Moss 227 (14), Boardwalk 183 (18). So the two daytime courts borrow Uncle June and the night court Velvet.
import type { MicLine } from './MicDirector';

/** Each MC's own court (cast.ts: the `court` of the five MCs). */
export const MC_HOME: Readonly<Record<string, string>> = { boardwalk: 'venice', unclejune: 'blossom', nova: 'orbit', moss: 'canopy', velvet: 'rooftop' };

/** The words that put a line in the MC's home. Whole words, any case. (Boardwalk's own name is not one: "the boardwalk" is.) */
export const HOME_WORDS: Readonly<Record<string, RegExp>> = {
  boardwalk: /\b(venice|beach|pier|sand|sandy|ocean|sea|seaside|waves?|surf|surfers?|tides?|dogtown|drum circle|skaters?|tourists?|sunsets?|sun|pacific|water|breeze|gulls?|seagulls?|palms?|shore|coast|lifeguards?|the boardwalk|outside|outdoors?|sky)\b/i,
  unclejune: /\b(blossoms?|petals?|park|trees?|cherry|garden|spring|benches|picnic|birds?|grass|pond|outside|outdoors?|sky|sun)\b/i,
  nova: /\b(orbit|space|stars?|planets?|gravity|zero-g|zero g|station|shuttle|rocket|launch|moon|galaxy|cosmic|astronauts?|mission)\b/i,
  moss: /\b(forest|trees?|leaves|leaf|canopy|roots?|branch(es)?|woods?|moss|treetops?|birds?|outside|outdoors?|sky|sun)\b/i,
  velvet: /\b(roofs?|rooftops?|skyline|towers?|elevators?|stairs|ledge|stars?|moon|breeze|string lights|up here|sky|outside|outdoors?)\b/i,
};

/** Courts in daylight: a borrowed MC's lines about the night are dropped there too. */
export const DAY_COURTS: ReadonlySet<string> = new Set(['lot']);
export const NIGHT_WORDS = /\b(night|nights|tonight|midnight|evening|dark|late)\b/i;

/** Pure: the lines an MC may say on `court`. The MC's own court, an MC with no home, or no court: the same array back. */
export function guestLines<T extends Pick<MicLine, 'text'>>(mc: string, court: string | null | undefined, lines: readonly T[]): readonly T[] {
  const home = MC_HOME[mc], words = HOME_WORDS[mc];
  if (!home || !words || !court || court === home) return lines;
  const day = DAY_COURTS.has(court);
  return lines.filter((l) => !words.test(l.text) && !(day && NIGHT_WORDS.test(l.text)));
}
