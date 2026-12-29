// A creator card's colour: its rarity, worked out from what the player did in games. prq.coachSignals 1: the old stored PRQ has no part in it, on a card
// saved before that too (every route that reads a card row goes through withColour). 0 = the stored colour, as it was.
import { prqCoachSignalsOn } from '@/lib/prq-real/knob';
import { deriveRarity, rarityFromGames, type CardRarity } from './card-core';

export const rarityNow = (s: { prq: number; wins: number; topScore: number }): CardRarity => (prqCoachSignalsOn() ? rarityFromGames(s) : deriveRarity(s));
export const withColour = <T extends { wins: number; topScore: number; rarity: string }>(card: T): T => (prqCoachSignalsOn() ? { ...card, rarity: rarityFromGames(card) } : card);
