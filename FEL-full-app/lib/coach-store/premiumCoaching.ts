/**
 * lib/coach-store/premiumCoaching.ts — premium coaching's price and places, as DATA ONLY (owner, 2026-12-26).
 *
 * The owner's answers (docs/OWNER-DECISIONS.md "Fitness service card 2"):
 *   - where in the $149-300 a month range: "Around $199"
 *   - how many premium coaching clients the owner personally takes at launch: "Up to 25"
 *   - who can buy, and who coaches: "Adults only, you as first coach" (Fitness service card, same day)
 *
 * NOTHING IMPORTS THIS FILE. It is not in STORE_PRICES or STORE_OFFERS, so no page shows it and no checkout can sell
 * it. There is no Stripe price id here on purpose: the owner creates the Stripe price when the offer's words and the
 * reply-time promise are written (docs/SWITCH-ON-SESSION.md 3.4). `sellable` stays false until then.
 *
 * NOT DECIDED, the owner's call: how this sits beside Founders Coaching (./storeOffers: $129 a month, 10 spots, a
 * price locked for life). Whether the 25 places include the 10 Founders spots is not answered, so `placesLeft` takes
 * the number of places already held as an argument and leaves the counting to whoever wires it.
 *
 * The cap is the Founders cap's idea (./foundersCap) as a pure rule. The Founders cap's statuses are reused so that a
 * wired version counts a place the same way: a paused (disputed) membership still holds its place.
 *
 * Pure: no database, no Stripe, no DOM.
 */
import { FOUNDERS_HELD_STATUSES } from './foundersCap';

export const PREMIUM_COACHING = {
  key: 'premium-coaching',
  /** "Around $199" a month. assumption: exactly $199.00 until the owner sets the figure in Stripe. */
  priceCents: 19_900,
  billing: 'month',
  /** "Up to 25": the most clients the first coach holds at once. */
  places: 25,
  /** "Adults only": a verified adult buys for themself. */
  buyer: 'verified_adult',
  /** False until the owner writes the offer and creates the Stripe price. Nothing reads it yet. */
  sellable: false,
} as const;

/** Statuses that hold a premium place: the Founders cap's (ACTIVE, PAST_DUE, PAUSED). */
export const PREMIUM_HELD_STATUSES = FOUNDERS_HELD_STATUSES;

/** True when a membership row in this status holds a place. */
export function holdsPremiumPlace(status: string | null | undefined): boolean {
  return (PREMIUM_HELD_STATUSES as readonly string[]).includes(status ?? '');
}

/** A whole number of places, never negative. Anything else (NaN, a fraction, a negative) reads as the safe value given. */
function wholePlaces(n: unknown, whenBad: number): number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : whenBad;
}

/**
 * Places still open. `held` is how many places are taken now. A `held` that is not a whole number of 0 or more reads as
 * FULL (0 left): a bad count must never open a place. A `places` that is not a whole number reads as 0.
 */
export function premiumPlacesLeft(held: number, places: number = PREMIUM_COACHING.places): number {
  const cap = wholePlaces(places, 0);
  const taken = wholePlaces(held, cap);
  return Math.max(0, cap - taken);
}

/** May one more client be taken? Only while a place is open. */
export function canTakePremiumClient(held: number, places: number = PREMIUM_COACHING.places): boolean {
  return premiumPlacesLeft(held, places) > 0;
}
