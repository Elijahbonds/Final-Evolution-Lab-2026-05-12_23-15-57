import { isP7PlainWordsOn } from './switches';

export function p7Copy(plain: string, legacy: string): string {
  return isP7PlainWordsOn() ? plain : legacy;
}

export const P7_CANONICAL_CURRENCIES = {
  labCredits: 'Lab Credits',
  coins: 'Coins',
  shards: 'Shards',
} as const;

export const P7_FAMILY_BLURBS: Readonly<Record<string, string>> = {
  hoops: 'Basketball games: dunk contests, 1v1, 3v3, and 3-point shootouts.',
  combat: 'Action fighting games: wave battles, 1v1 duels, and tournaments.',
  board: 'Skateboarding, snowboarding, surfing, and big-air trick runs.',
  racing: 'Kart racing, plane flying, parkour runs, and sprints.',
  field: 'Football, soccer, baseball, tennis, volleyball, and golf challenges.',
  party: 'Group games for friends and family on one screen or phones.',
  craft: 'Dance, music rhythm, and acting challenges.',
};

export function p7FamilyBlurb(id: string, legacyBlurb: string): string {
  const plain = P7_FAMILY_BLURBS[id];
  return plain ? p7Copy(plain, legacyBlurb) : legacyBlurb;
}

export function p7CurrencyUnit(): string {
  return p7Copy(P7_CANONICAL_CURRENCIES.labCredits, 'LC');
}

export function p7ArenaWonForfeit(): string {
  return p7Copy('Won (no-show win)', 'Won by forfeit');
}

export function p7ArenaExpiredForfeit(): string {
  return p7Copy('Expired — missed deadline', 'Expired — forfeited');
}

export function p7ArenaPosted(fee: number): string {
  return p7Copy(
    `Duel posted — ${fee} Lab Credits entry. Waiting for a challenger.`,
    `Duel posted — ${fee} LC entered. Waiting for a challenger.`,
  );
}

export function p7ArenaRivalAccepts(rivalName: string, fee: number): string {
  return p7Copy(
    `${rivalName} accepts — ${fee} Lab Credits entry.`,
    `${rivalName} accepts — ${fee} LC entered.`,
  );
}

export function p7ArenaRefunded(fee: number): string {
  return p7Copy(
    `Nobody played before the deadline — your ${fee} Lab Credits entry came back in full.`,
    `Nobody played before the deadline — your ${fee} LC stake came back in full.`,
  );
}

export function p7ArenaWonNoShow(opponent: string): string {
  return p7Copy(
    `${opponent} didn't play before the deadline — you won the prize (no-show win).`,
    `${opponent} didn't play before the deadline — you took the pot by forfeit.`,
  );
}

export function p7ArenaMissedNoRefund(fee: number): string {
  return p7Copy(
    `You didn't play before the deadline — your ${fee} Lab Credits entry was not refunded.`,
    `You didn't play before the deadline — the ${fee} LC stake went to the house.`,
  );
}

export function p7ArenaOpponentWonNoShow(opponent: string): string {
  return p7Copy(
    `You didn't play before the deadline — ${opponent} played and won the prize (no-show win).`,
    `You didn't play before the deadline — ${opponent} played and took the pot by forfeit.`,
  );
}

export function p7ArenaExpiredHelp(): string {
  return p7Copy(
    `This duel passed its deadline and can't be played. Unplayed entries are refunded; the player who played gets a no-show win.`,
    `This duel passed its deadline and can't be played. Unplayed stakes are refunded; a side that played wins by forfeit.`,
  );
}

export function p7PrqHeading(): string {
  return p7Copy('Your performance score & data rights', 'PRQ data rights');
}
