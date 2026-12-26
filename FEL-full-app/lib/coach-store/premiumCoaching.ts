/**
 * lib/coach-store/premiumCoaching.ts — premium coaching's places and prices, as DATA ONLY (owner, 2026-12-26).
 *
 * The owner's answers (docs/OWNER-DECISIONS.md "Fitness service card 2" and "Fitness service card 3"):
 *   - premium coaching: "Around $199" a month, "Up to 25" clients, "Adults only, you as first coach";
 *   - how Founders Coaching relates: "Founders = first 10 of the 25, at $129 locked".
 *
 * So there is ONE roster of 25 places. The first 10 clients ever taken are Founders at $129 a month, locked for as long
 * as they stay. Places 11 to 25 are $199 a month.
 *
 * ONE SOURCE OF TRUTH. The Founders price and the number of Founders places are ./storeOffers' own constants
 * (FOUNDERS_PRICE_CENTS, FOUNDERS_SPOTS), read here and never repeated. The total (25) and the premium price live here.
 *
 * NOTHING IMPORTS THIS FILE. It is not in STORE_PRICES or STORE_OFFERS, no page shows it and no checkout sells it.
 * There is no Stripe id here on purpose. `sellable` stays false until the owner writes the offer and creates the price
 * (docs/SWITCH-ON-SESSION.md 3.4).
 *
 * assumption: A FOUNDER WHO LEAVES FREES A PREMIUM PLACE, NOT A FOUNDER PLACE. "First 10" is read as the first ten
 * clients ever taken, so the $129 price is offered ten times in all and never again. That is why the rule below takes
 * `foundersEver` (how many Founders places have ever been given), not how many Founders are members today.
 * FLAG: the wired Founders cap (./foundersCap, behind FOUNDERS_CAP_ENABLED, off) counts places HELD NOW, so under it a
 * founder who cancels reopens a $129 place (a PM ruling of 2026-11-10). The two disagree. That file was not changed:
 * it is money code with its own review. Whoever wires this rule settles it with the owner first.
 *
 * Pure: no database, no Stripe, no DOM.
 */
import { FOUNDERS_HELD_STATUSES } from './foundersCap';
import { FOUNDERS_PRICE_CENTS, FOUNDERS_SPOTS } from './storeOffers';

export const PREMIUM_COACHING = {
  key: 'premium-coaching',
  /** "Around $199" a month, for places 11 to 25. assumption: exactly $199.00 until the owner sets the figure in Stripe. */
  priceCents: 19_900,
  billing: 'month',
  /** "Up to 25": every place, the Founders' ten included. */
  places: 25,
  /** The first ten places, at the Founders price. Both numbers are ./storeOffers' own. */
  foundersPlaces: FOUNDERS_SPOTS,
  foundersPriceCents: FOUNDERS_PRICE_CENTS,
  /** "Adults only": a verified adult buys for themself. */
  buyer: 'verified_adult',
  /** False until the owner writes the offer and creates the Stripe price. Nothing reads it yet. */
  sellable: false,
} as const;

/** Statuses that hold a place: the Founders cap's (ACTIVE, PAST_DUE, PAUSED). */
export const PREMIUM_HELD_STATUSES = FOUNDERS_HELD_STATUSES;

/** True when a membership row in this status holds a place. */
export function holdsPremiumPlace(status: string | null | undefined): boolean {
  return (PREMIUM_HELD_STATUSES as readonly string[]).includes(status ?? '');
}

const count = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/**
 * Places still open. `held` is how many places are taken now, Founders included. A `held` that is not a whole number of
 * 0 or more reads as FULL (0 left): a bad count must never open a place. A `places` that is not a whole number reads as 0.
 */
export function premiumPlacesLeft(held: number, places: number = PREMIUM_COACHING.places): number {
  const cap = count(places) ? places : 0;
  const taken = count(held) ? held : cap;
  return Math.max(0, cap - taken);
}

/** May one more client be taken? Only while a place is open. */
export function canTakePremiumClient(held: number, places: number = PREMIUM_COACHING.places): boolean {
  return premiumPlacesLeft(held, places) > 0;
}

export interface RosterCounts {
  /** Places held now, Founders and premium together. */
  held: number;
  /** Founders places EVER given, whether or not those people are still members. Only goes up. */
  foundersEver: number;
}

export type NewClientOffer =
  | { offer: 'founders'; priceCents: number; locked: true; placesLeft: number; foundersLeft: number }
  | { offer: 'premium'; priceCents: number; locked: false; placesLeft: number; foundersLeft: 0 }
  | { offer: 'full'; placesLeft: 0; foundersLeft: number };

/**
 * What the next new client is offered.
 *   - no place open (25 held): full, whatever else is true;
 *   - fewer than 10 Founders places ever given: the Founders price, locked;
 *   - otherwise: the premium price.
 * A count that cannot be trusted reads against the buyer's discount and against opening a place: a bad `held` is full,
 * a bad `foundersEver` is "all ten given".
 */
export function offerForNewClient(c: RosterCounts): NewClientOffer {
  const placesLeft = premiumPlacesLeft(c?.held);
  const given = count(c?.foundersEver) ? c.foundersEver : PREMIUM_COACHING.foundersPlaces;
  const foundersLeft = Math.max(0, PREMIUM_COACHING.foundersPlaces - given);
  if (placesLeft <= 0) return { offer: 'full', placesLeft: 0, foundersLeft };
  if (foundersLeft > 0) return { offer: 'founders', priceCents: PREMIUM_COACHING.foundersPriceCents, locked: true, placesLeft, foundersLeft };
  return { offer: 'premium', priceCents: PREMIUM_COACHING.priceCents, locked: false, placesLeft, foundersLeft: 0 };
}

/** The counts after a client is taken on that offer. A 'full' offer changes nothing. */
export function afterJoin(c: RosterCounts, o: NewClientOffer): RosterCounts {
  if (o.offer === 'full') return c;
  return { held: c.held + 1, foundersEver: c.foundersEver + (o.offer === 'founders' ? 1 : 0) };
}

/** The counts after any client leaves, a founder or not: one place opens, and the Founders tally does not go back. */
export function afterLeave(c: RosterCounts): RosterCounts {
  return { held: Math.max(0, c.held - 1), foundersEver: c.foundersEver };
}
