/**
 * lib/reputation/lines.ts — quality pass 14: every word Reputation and Rivalries can show or a rival can say. Pure data.
 *
 * THE TONE RULES (docs/DESIGN-REPUTATION-RIVALRIES-HYPE-EVENTS.md, "The rules all four follow"). A rival is a good sport: they
 * remember the last game, they want the next one, and win or lose they are glad you played. No insult, no threat, no shame for
 * losing or for being away, nothing about who the player is (no name, no place they live, no age). Plain words a ten-year-old
 * reads at a glance. lines.test.ts sweeps every string here against a banned-word list.
 *
 * assumption: every line is a first draft for the owner to rewrite (the design doc's open question 1).
 */

/** A rival's heat as the player sees it: 0 (just met) to 5. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4 | 5;
export const HEAT_NAMES: readonly string[] = ['Just met', 'Friendly', 'Warming up', 'Heating up', 'Hot', 'Red hot'];

type ByHeat = readonly [readonly string[], readonly string[], readonly string[], readonly string[], readonly string[], readonly string[]];

/** What the rival says after a game, by heat. `playerWon`: the player won; `rivalWon`: the rival did. */
export const RIVAL_AFTER: Readonly<Record<'playerWon' | 'rivalWon', ByHeat>> = {
  playerWon: [
    ['Good game.', 'Nice playing with you.'],
    ['Good game. You earned that one.', 'That was fun. Same time again?'],
    ['You got me today. I will be ready next time.', 'Good win. I saw what you did there.'],
    ['That was close. I want that one back.', 'Great game. I have been working on something for you.'],
    ['You keep making me better. Rematch soon?', 'Every game with you is a good one. The next one is mine.'],
    ['Best game I have played all week. Run it back?', 'We bring out the best in each other. Again soon.'],
  ],
  rivalWon: [
    ['Good game.', 'Thanks for the game.'],
    ['Good game. You made me work for it.', 'Close in spots. Come back any time.'],
    ['I got this one. You are getting quicker.', 'Good effort to the end. See you next time.'],
    ['That one went my way. It will not be easy next time.', 'You pushed me the whole way. Rematch?'],
    ['I needed everything I had for that. Great game.', 'You nearly had me. The next one could be yours.'],
    ['What a game. Nobody pushes me like you do.', 'That could have gone either way. Same place, soon?'],
  ],
};

/** The rival offering the next game, by heat. `{venue}` is the place's name. */
export const RIVAL_REMATCH: ByHeat = [
  ['Want a game at {venue} some time?', 'I am at {venue} most days. Come play.'],
  ['Up for another game at {venue}?', 'Good game last time. Again at {venue}?'],
  ['Rematch at {venue}? I have been practicing.', 'Meet me at {venue}. I want another go.'],
  ['Rematch at {venue}. I have something new to show you.', 'Come to {venue}. That last game is still on my mind.'],
  ['{venue}, whenever you are ready. I will be warmed up.', 'Our next game at {venue} is going to be a good one.'],
  ['{venue}. You and me. People are already asking when.', 'The whole place wants our next game at {venue}. So do I.'],
];

/** One-off lines. */
export const RIVAL_SPECIAL = {
  /** The player has won five in a row: the rivalry settles, with respect. */
  settled: ['You have my number. Respect. I will keep working.', 'Five in a row. You are the real thing. I will be back when I am ready.'],
  /** The rival has won five in a row: they ease off and offer a tip, they never rub it in. */
  eased: ['Tough run. Want a tip? Pick one thing to get right, and do just that.', 'You are closer than it looks. Take your time on the first move and watch what I do.'],
  /** A cooled rivalry, when you come back. */
  welcomeBack: ['Been a while. Good to see you.', 'You are back. I kept your spot.'],
} as const;

/** The card and the end-of-run note. */
export const REP_COPY = {
  title: 'Your reputation',
  city: 'Around the city',
  /** `{tier}` is the step name. */
  tierLine: (tier: string) => `You are: ${tier}`,
  toNext: {
    start: (next: string) => `A good start on the way to ${next}.`,
    half: (next: string) => `About halfway to ${next}.`,
    close: (next: string) => `Close to ${next}.`,
    top: 'People here know you well. That stays with you.',
  },
  how: 'Play, train and help out around the city, and places get to know you. Losing never costs you anything.',
  places: 'Where people know you',
  noPlaces: 'Play a game or finish a training session and the place will start to know you.',
  findGame: 'Find a game',
  away: 'Been a while. Good to see you.',
  rivals: 'Your rivals',
  noRivals: 'No rival yet. Play the same game a few times and someone will step up.',
  /** `You 3, Ace 2`. */
  record: (wins: number, name: string, losses: number) => `You ${wins}, ${name} ${losses}`,
  lastWon: 'You won the last one.',
  lastLost: (name: string) => `${name} won the last one.`,
  rematch: (venue: string) => `Rematch at ${venue}`,
  /** The end-of-run note when a place moves up a step. */
  stepUp: (place: string, tier: string) => `${place}: you are ${tier} now.`,
  onDevice: 'Kept on this device. It changes what the city says, never your stats or what you earn.',
} as const;

/** A whole number from a string, the same every time (FNV-1a). */
export function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
const clampHeat = (h: number): HeatLevel => Math.min(5, Math.max(0, Math.floor(Number.isFinite(h) ? h : 0))) as HeatLevel;
const pick = (pool: readonly string[], seed: string): string => pool[seedOf(seed) % pool.length];

/** The rival's line after a game. The same rival, day and heat always say the same line. */
export function afterGameLine(playerWon: boolean, heat: number, seed: string): string {
  const h = clampHeat(heat);
  return pick(RIVAL_AFTER[playerWon ? 'playerWon' : 'rivalWon'][h], `after:${seed}:${h}`);
}
/** The rival's rematch offer, with the venue's name in it. */
export function rematchLine(heat: number, venue: string, seed: string): string {
  const h = clampHeat(heat);
  return pick(RIVAL_REMATCH[h], `rematch:${seed}:${h}`).replace('{venue}', venue);
}
export const specialLine = (which: keyof typeof RIVAL_SPECIAL, seed: string): string => pick(RIVAL_SPECIAL[which], `${which}:${seed}`);

/** Every string a player can read from this file (the tone sweep reads this). */
export function allLines(): string[] {
  const sample = 'The Commons Courts';
  return [
    ...HEAT_NAMES,
    ...RIVAL_AFTER.playerWon.flat(), ...RIVAL_AFTER.rivalWon.flat(), ...RIVAL_REMATCH.flat(),
    ...RIVAL_SPECIAL.settled, ...RIVAL_SPECIAL.eased, ...RIVAL_SPECIAL.welcomeBack,
    REP_COPY.title, REP_COPY.city, REP_COPY.tierLine('Regular'), REP_COPY.toNext.start('Known'), REP_COPY.toNext.half('Known'),
    REP_COPY.toNext.close('Known'), REP_COPY.toNext.top, REP_COPY.how, REP_COPY.places, REP_COPY.noPlaces, REP_COPY.findGame, REP_COPY.away, REP_COPY.rivals,
    REP_COPY.noRivals, REP_COPY.record(3, 'Ace', 2), REP_COPY.lastWon, REP_COPY.lastLost('Ace'), REP_COPY.rematch(sample),
    REP_COPY.stepUp(sample, 'Regular'), REP_COPY.onDevice,
  ];
}
