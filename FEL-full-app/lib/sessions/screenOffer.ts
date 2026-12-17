// SCREEN-OFFER-1 (FE PM 2026-12-12; Elijah's own pick, 10:34 AM PT: "Book a private session (paid in shards)"): ONE offer
// at the end of an adult's Quick Screen results, in the slot "Train with Elijah" uses today (results-view.tsx).
//
//   · OFF by default: SCREEN_OFFER_ENABLED unset → null, and the results render exactly as before.
//   · It points at the private 1-on-1 booking that already exists on /sessions (the page that posts to
//     /api/v1/sessions/book). No new checkout, no new payment path, no write from the card.
//   · That booking section is on /sessions only while COACH_STORE_ENABLED is off (with the store on, /sessions hands
//     private 1-on-1s to the store), so the card shows only while the store switch is off. With the store on, the
//     results keep today's "Train with Elijah" link.
//   · Adults only, two ways: the server passes an offer only for a verified adult (DB birth year, canWriteHealthData,
//     the same check the book route makes), and the results view draws it only when the screen's age answer is 18 or
//     older (!isKid). Under 18, under 13 and "rather not say" keep KidResults unchanged: no card, no link, no price.
//   · It shows only while private booking is open (privateBookingAvailable), so it never leads to a closed section.
//   · The shard price comes from SESSION_PRICING (lib/sessions/schedule.ts), the number /sessions shows on the slot;
//     screenOffer.test.ts pins it to the wallet catalog's price, which is what the book route charges. No price there
//     → no number on the card. A balance short of it links to the existing wallet page (/wallet).
//   · It lives here, not under lib/screen, the same way "Train with Elijah" does (adult-train.tsx): the screen's own
//     files hold no coach or session link (copy.test.ts A3-1); the server adds one for a verified adult only.
//   · No wallet catalog import: the catalog pulls in lib/cards/boosts.ts, whose off-site URLs would join the screen's
//     import graph (offsite.test.ts).
//
// Server-only use (adult-train.tsx, with the balance from lib/sessions/screenOfferServer.ts). The client gets the plain
// ScreenOffer object; the screen's client code makes no network call (no-save.test.ts), so it cannot ask after its answer.
import { isCoachStoreEnabled, isScreenOfferEnabled } from '@/lib/flags';
import { SESSION_PRICING } from '@/lib/sessions/schedule';

/** THE offer shown at the end of a screen: Elijah's pick, a private 1-on-1 paid in shards (the book route's SKU). */
export const SCREEN_OFFER_KEY = 'private_1on1' as const;
/** The existing page whose private 1-on-1 section books through /api/v1/sessions/book. */
export const SCREEN_OFFER_HREF = '/sessions';
/** The existing wallet page (shard pack, coin exchange, ways to earn); the same link /sessions shows a short player. */
export const SCREEN_OFFER_TOP_UP_HREF = '/wallet';
export const SCREEN_OFFER_TITLE = 'Book a private session with Elijah';

/** What the results card needs, plain and serialisable (server → client). */
export interface ScreenOffer {
  key: typeof SCREEN_OFFER_KEY;
  title: string;
  /** From the catalog only; null → the card shows no number. */
  priceShards: number | null;
  href: string;
  /** Shards still needed, when the balance was read and is short; else null. */
  shortShards: number | null;
  /** The wallet link, only when shortShards is set. */
  topUpHref: string | null;
}

/** The shard price /sessions shows for a private 1-on-1, or null when there is none. */
export function privateSessionPriceShards(): number | null {
  const p = (SESSION_PRICING as Record<string, number | undefined>)[SCREEN_OFFER_KEY];
  return typeof p === 'number' && Number.isFinite(p) && p > 0 ? p : null;
}

/**
 * The offer for this viewer, or null. `adult` is the server's verified-adult answer; `privateOpen` is whether private
 * booking is open now; `shards` is the viewer's balance, or null when it could not be read (then no shortfall line;
 * the book route still checks the balance before any shard moves).
 */
export function screenOfferFor({ adult, privateOpen, shards }: { adult: boolean; privateOpen: boolean; shards: number | null }): ScreenOffer | null {
  if (!isScreenOfferEnabled() || isCoachStoreEnabled() || adult !== true || privateOpen !== true) return null;
  const priceShards = privateSessionPriceShards();
  const short = priceShards !== null && typeof shards === 'number' && Number.isFinite(shards) ? Math.max(0, priceShards - shards) : 0;
  return {
    key: SCREEN_OFFER_KEY, title: SCREEN_OFFER_TITLE, priceShards, href: SCREEN_OFFER_HREF,
    shortShards: short > 0 ? short : null, topUpHref: short > 0 ? SCREEN_OFFER_TOP_UP_HREF : null,
  };
}
