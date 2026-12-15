// RULE CARDS — one random house rule a game, shown before the tip (lane/hoops-powers, owner queue "beat the 3v3 streetball benchmark",
// item 2). Original names; nothing borrowed from another game's rules, names or cards.
//
// THE CARD IS SEEDED. `ruleCardFor(seed, round)` is a pure function of a number, so every page that knows the seed draws the same card;
// online the running page draws it and sends its id on the HUD stream (`ruleCard`), so the others never draw at all (host-authoritative).
// A bracket draws one card a ROUND from the bracket's seed (`round` 1, 2, …): the hook the bracket lane (lane/hoops-online, "Last Form
// Standing") can call without this file knowing about brackets.
//
// OFF SWITCHES. The knob `hoops.ruleCardsOn` (0 = the game before), the player's own setting on the READY screen (`readRuleCardsPick`,
// remembered on this device), and every score-settled run (a stake, a challenge, the ladder: evolutions.scoreSettledRun) — those play the
// game as it shipped.
//
// Pure: no Babylon, no DOM except the setting's storage (guarded).
import { feel } from '../../feel-panel/feel';
import { scoreSettledRun } from './evolutions';

/** 1 = a house rule a game in 1v1 and 3v3 (the player can turn it off on the READY screen); 0 = no cards. Knob `hoops.ruleCardsOn`. */
export const RULE_CARDS_ON = 1;
export const ruleCardsOn = (): boolean => feel('hoops.ruleCardsOn', RULE_CARDS_ON) >= 0.5;

export const RULE_CARD_IDS = ['longRange', 'rimQuake', 'onesAndTwos', 'shortGame', 'evoSurge', 'primordial', 'lockdownNight', 'standard'] as const;
export type RuleCardId = (typeof RULE_CARD_IDS)[number];

export interface RuleCard {
  id: RuleCardId;
  title: string;
  /** The one line under the title. */
  line: string;
  /** Points for a make beyond the arc (3 today). */
  three: number;
  /** Points for a make inside it (2 today). */
  two: number;
  /** Points for a dunk (2 today). */
  dunk: number;
  /** The game's target × this (rounded): 1v1's 11 and 3v3's 21. */
  targetK: number;
  /** × every evolution charge. */
  chargeK: number;
  /** × the charge a block, a steal or a drawn charge gives. */
  stopChargeK: number;
  /** Every player starts with a full meter. */
  startFull: boolean;
  /** Draw weight. */
  weight: number;
}

const BASE = { three: 3, two: 2, dunk: 2, targetK: 1, chargeK: 1, stopChargeK: 1, startFull: false, weight: 1 };
export const RULE_CARDS: Readonly<Record<RuleCardId, RuleCard>> = {
  longRange: { ...BASE, id: 'longRange', title: 'LONG RANGE', line: 'Threes are worth 4', three: 4 },
  rimQuake: { ...BASE, id: 'rimQuake', title: 'RIM QUAKE', line: 'Dunks count double — 4 points', dunk: 4 },
  onesAndTwos: { ...BASE, id: 'onesAndTwos', title: 'ONES AND TWOS', line: 'Inside 1, outside 2 — a short race', three: 2, two: 1, dunk: 1, targetK: 15 / 21 },
  shortGame: { ...BASE, id: 'shortGame', title: 'SHORT GAME', line: 'First to two-thirds the usual score', targetK: 2 / 3 },
  evoSurge: { ...BASE, id: 'evoSurge', title: 'EVOLUTION SURGE', line: 'Evolutions charge twice as fast', chargeK: 2 },
  primordial: { ...BASE, id: 'primordial', title: 'PRIMORDIAL START', line: 'Everyone tips off ready to evolve', startFull: true },
  lockdownNight: { ...BASE, id: 'lockdownNight', title: 'LOCKDOWN NIGHT', line: 'Blocks and steals charge three times as fast', stopChargeK: 3 },
  standard: { ...BASE, id: 'standard', title: 'HOUSE RULES', line: 'The game as it is', weight: 0.5 },
};

/** The same seed and round always draw the same card (a 32-bit mix; no Math.random). `only` limits the deck (a mode with no evolutions
 *  leaves the evolution cards out). */
export function ruleCardFor(seed: number, round = 0, only: readonly RuleCardId[] = RULE_CARD_IDS): RuleCard {
  const deck = only.length ? only : RULE_CARD_IDS;
  let h = (Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(round + 1, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x846ca68b) >>> 0; h ^= h >>> 16;
  const u = (h >>> 0) / 4294967296;
  const total = deck.reduce((s, id) => s + RULE_CARDS[id].weight, 0);
  let x = u * total;
  for (const id of deck) { x -= RULE_CARDS[id].weight; if (x < 0) return RULE_CARDS[id]; }
  return RULE_CARDS[deck[deck.length - 1]];
}

/** A seed from a string (a room code, a bracket id): every client that knows the string gets the same number. */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** The deck a mode deals from: without evolutions, the cards about them are left out. */
export function deckFor(evolutions: boolean): RuleCardId[] {
  return RULE_CARD_IDS.filter((id) => evolutions || !['evoSurge', 'primordial', 'lockdownNight'].includes(id));
}

/** Points for a make under a card: a dunk, else a three or a two. Without a card, today's 2 / 3. */
export function cardPoints(card: RuleCard | null, made: { three: boolean; dunk?: boolean }): number {
  if (!card) return made.three ? 3 : 2;
  if (made.dunk) return card.dunk;
  return made.three ? card.three : card.two;
}
/** A card's points for a make the mode already priced (2 or 3): the same make under the card. */
export const cardPointsFor = (card: RuleCard | null, base: number, dunk = false): number => (card ? cardPoints(card, { three: base >= 3, dunk }) : base);
/** The game's target under a card (at least 5). */
export const cardTarget = (card: RuleCard | null, base: number): number => (card ? Math.max(5, Math.round(base * card.targetK)) : base);

// ── the player's setting (the READY screen's switch; remembered on this device) ───────────────────────────────────────────────────
export const RULE_CARDS_KEY = 'fel.hoops.ruleCards';
export function readRuleCardsPick(): boolean {
  try { return typeof localStorage === 'undefined' || localStorage.getItem(RULE_CARDS_KEY) !== '0'; } catch { return true; }
}
export function writeRuleCardsPick(on: boolean): void {
  try { localStorage.setItem(RULE_CARDS_KEY, on ? '1' : '0'); } catch { /* private mode: the default stands */ }
}
/** Does this run deal a card? The knob, the player's setting, and not a score-settled run. */
export function ruleCardsRun(search: string | URLSearchParams | null | undefined, picked: boolean = readRuleCardsPick()): boolean {
  return ruleCardsOn() && picked && !scoreSettledRun(search);
}
/** A run's seed: `?seed=` when the page names one (a rig, a replay), else the room's (`?net=`) so every page of an online game agrees,
 *  else a fresh one. */
export function runSeed(search: string | URLSearchParams | null | undefined, fresh: () => number = () => Math.floor(Math.random() * 2 ** 31)): number {
  const q = typeof search === 'string' || search == null ? new URLSearchParams(search ?? '') : search;
  const s = q.get('seed');
  if (s && Number.isFinite(Number(s))) return Number(s) >>> 0;
  const room = q.get('net');
  if (room) return seedOf(room);
  return fresh() >>> 0;
}
