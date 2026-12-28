// THE BODY RATING IN ONE NUMBER, for the places that printed the old PRQ: the top bar, a game's header, the ladder, Fuel and the quizzes.
//
// Worked out here on the person's device, like the page, because part of it is only there (lib/prq-real/phone.ts). The score and its tables load
// with the first ask, so a page that has nothing to show carries none of it. An adult only: a teen, a child and someone else get null, no request.
// If the account does not answer it is null too: a number from half the results would be a wrong number.
import { PALETTE } from '../design/palette';
import type { PrqDisplay } from '../prq-display';

/** Who is looking, from the server: never younger than 13. `dobYear` is an adult's own; a teen's stays on the server. */
export interface BodyWho { owner: string; who: 'adult' | 'teen'; dobYear: number | null }

/** `rating` null: too few tests yet, so the place may offer the way in. */
export interface BodyMark { rating: number | null }

const CHANGED = 'fel:body-changed';
/** The person typed, removed or cleared something on this device. */
export const sayBodyChanged = (): void => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGED)); };
export const onBodyChanged = (f: () => void): (() => void) => {
  window.addEventListener(CHANGED, f);
  return () => window.removeEventListener(CHANGED, f);
};

export async function loadBodyMark(who: BodyWho | null | undefined, now: Date = new Date()): Promise<BodyMark | null> {
  if (who?.who !== 'adult') return null;
  try {
    const [client, phone, score] = await Promise.all([import('./client'), import('./phone'), import('./score')]);
    const account = await client.accountBody(who.owner);
    if (!account) return null;
    const store = phone.phoneStorage(), body = phone.readBody(store, who.owner), sex = phone.sexOf(phone.readMe(store, who.owner).group);
    return { rating: score.bodyPrq({ dobYear: who.dobYear, sex }, [...account.results, ...body.results], [...account.movement, ...body.movement], now).overall };
  } catch { return null; }
}

/** The rating in the shape the old badges print, or null where there is none: then the place prints nothing. */
export const markAsBadge = (m: BodyMark | null): PrqDisplay | null => (m === null || m.rating === null ? null : {
  score: m.rating, measured: 0, total: 0, grade: null, label: `Body rating ${m.rating}`, status: '', coverage: '', badge: `Body rating ${m.rating}`, color: PALETTE.cyan,
});

/** `/api/profile`'s own `body`: whose rating this is, or null. Tolerant: an older answer has none. */
export const readBodyWho = (answer: unknown): BodyWho | null => {
  const b = (answer as { body?: Partial<BodyWho> } | null)?.body;
  return b && typeof b.owner === 'string' && (b.who === 'adult' || b.who === 'teen') ? { owner: b.owner, who: b.who, dobYear: typeof b.dobYear === 'number' ? b.dobYear : null } : null;
};
