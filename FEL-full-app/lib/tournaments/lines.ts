/**
 * lib/tournaments/lines.ts — quality pass 21: every word the solo tournament shows. Plain words, the same for every age. No line
 * names a prize, a fee or anything staked (there is none), and no line offers a way to reach another person (there is none).
 * Pure: no import.
 */

export type KindWords = 'single' | 'roundRobin' | 'ladder';

/** The game played at each city rival's venue, in a word or two (by RIVAL_CAST id). */
export const GAME_WORDS: Readonly<Record<string, string>> = {
  ace: '1v1', mako: '3v3', lux: 'Dunk', quill: 'Three-Point', grit: 'Karate', nyx: 'Mixed', halo: 'Tennis', dash: 'Soccer',
};

const nth = (n: number): string => {
  const k = Math.max(1, Math.floor(n));
  const tail = k % 100 >= 11 && k % 100 <= 13 ? 'th' : k % 10 === 1 ? 'st' : k % 10 === 2 ? 'nd' : k % 10 === 3 ? 'rd' : 'th';
  return `${k}${tail}`;
};
export const ordinal = nth;

export const TOURNEY_COPY = {
  title: 'Tournaments',
  sub: 'Play a bracket against city players. Nothing to pay and nothing to lose: you play for the title.',
  open: 'Open today',
  enter: 'Enter',
  bigGame: 'Big game today',
  you: 'You',
  format: { single: 'Knockout', roundRobin: 'Everyone plays everyone', ladder: 'Ladder day' } as Readonly<Record<KindWords, string>>,
  formatHow: {
    single: 'Win and you go through. Lose once and you are out.',
    roundRobin: 'You play everyone once. Most wins takes the title.',
    ladder: 'Win and you climb a rung. The top rung at the end takes the title.',
  } as Readonly<Record<KindWords, string>>,
  field: (n: number) => `${n} in the draw`,
  venueBracket: (venue: string, game: string) => `${venue.replace(/^The /, '')} ${game} Bracket`,
  yourGame: (opponent: string, round: string) => `Your game: ${opponent}, ${round}`,
  play: (venue: string) => `Play at ${venue}`,
  playHow: 'Your next finished game there counts as your game in the draw.',
  leave: 'Leave the tournament',
  leaveHow: 'Leaving forfeits the games you have not played. Nothing else changes.',
  bracket: 'The draw',
  table: 'The table',
  rungs: 'The ladder',
  past: 'Earlier',
  bye: 'Goes through',
  forfeit: 'Went through',
  toPlay: 'To play',
  waiting: 'To be decided',
  leftTag: 'left',
  youTag: 'you',
  record: (wins: number, losses: number) => `${wins} won, ${losses} lost`,
  champion: (name: string) => `${name} took the title.`,
  youChampion: (tournament: string) => `You won ${tournament}.`,
  finished: (place: number, of: number) => `You finished ${nth(place)} of ${of}.`,
  youLeft: 'You left this one.',
  noTitle: 'Nobody took the title this time.',
  wonGame: (opponent: string) => `You got past ${opponent}.`,
  lostGame: (opponent: string) => `${opponent} went through this time.`,
  nextUp: (opponent: string, round: string) => `Next: ${opponent}, ${round}.`,
  backToDraw: 'Back to the draw',
  pastLine: (tournament: string, place: number, of: number) => (place === 1 ? `${tournament}: you won it` : `${tournament}: ${nth(place)} of ${of}`),
  standIn: 'The name in the draw is who you are playing for in the bracket. The game picks who it puts in front of you.',
  onDevice: 'Kept on this device only.',
} as const;

/** A round's name. Knockout rounds are named from the end (the final is the last); the others are numbered. */
export function roundName(kind: KindWords, rounds: number, index: number): string {
  if (kind !== 'single') return `Round ${index + 1}`;
  const left = rounds - index;
  return left <= 1 ? 'the final' : left === 2 ? 'the semi-finals' : left === 3 ? 'the quarter-finals' : 'the first round';
}
const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** The same, as a heading. */
export const roundHeading = (kind: KindWords, rounds: number, index: number): string => cap(roundName(kind, rounds, index).replace(/^the /, ''));

/** Every line with sample values (the word tests read this). */
export function allTournamentLines(): string[] {
  const c = TOURNEY_COPY;
  return [
    c.title, c.sub, c.open, c.enter, c.bigGame, c.you, ...Object.values(c.format), ...Object.values(c.formatHow), c.field(8),
    c.venueBracket('The Commons Courts', '3v3'), c.yourGame('Mako', 'the final'), c.play('The Commons Courts'), c.playHow, c.leave, c.leaveHow,
    c.bracket, c.table, c.rungs, c.past, c.bye, c.forfeit, c.toPlay, c.waiting, c.leftTag, c.youTag, c.record(2, 1), c.champion('Mako'),
    c.youChampion('The Commons Cup'), c.finished(3, 8), c.youLeft, c.noTitle, c.wonGame('Ace'), c.lostGame('Ace'), c.nextUp('Lux', 'the final'),
    c.backToDraw, c.pastLine('The Commons Cup', 1, 8), c.pastLine('The Commons Cup', 4, 8), c.standIn, c.onDevice,
    ...(['single', 'roundRobin', 'ladder'] as const).flatMap((k) => [0, 1, 2, 3].map((i) => roundName(k, 4, i))),
  ];
}
