/**
 * lib/mirror-loop/setupTrust.ts — quality pass 30 (wave 8), a loose end of item #44: THE SET-UP'S TRUST, CARRIED TO THE RESULT.
 * Behind mirrorLoop.captureGuide (off by default): with it off nothing here is called.
 *
 * The capture guide (lib/mirror-loop/captureGuide.ts) rates the set-up High, Medium or Low from its failed checks. That was shown
 * on the camera step and went nowhere. It now rides to the results IN THIS PAGE'S MEMORY, the way lib/screen/rep-memory.ts carries
 * the replay frames: a plain module variable, kept across the client-side route change to the results, gone on a reload.
 *
 * NOTHING IS SAVED THAT WAS NOT SAVED BEFORE. The trust is never put in the summary (lib/screen/checks.ts), in tab or device
 * storage, or in any request. After a reload there is none, and the results read exactly as they did before this pass.
 *
 * THE RULE: a measure's SHOWN trust is the lower of its own and the set-up's. Low then reads "unsure" in the reveal by the
 * reveal's own rule (lib/mirror-loop/rescreenReveal.ts), and is not a win.
 *
 * Light on purpose (the trust rows' types only): the results view reads it without pulling in the framing check or the graders.
 * Pure apart from the one module variable.
 */
import type { TrustLevel } from '@/lib/screen/trust-rows';

const RANK: Record<TrustLevel, number> = { high: 2, medium: 1, low: 0 };

/** What the guide hands over each tick (lib/mirror-loop/captureGuide.ts GuideState has this shape). */
export interface SetupReading { checks: readonly { id: string; status: string }[]; trust: TrustLevel }
/** What is carried: the set-up's trust, and whether it was read with the whole body in the frame. */
export interface CarriedSetup { trust: TrustLevel; framed: boolean }

/**
 * The set-up trust to carry, one tick at a time. assumption: (new) the reading that counts is the newest one taken WITH THE WHOLE
 * BODY IN THE FRAME, because the athlete walks up to the phone to press Continue and a reading taken then would fail the
 * full-body check every time. When no tick ever had the whole body in the frame, the newest tick stands as it is.
 */
export function carrySetup(prev: CarriedSetup | null, state: SetupReading): CarriedSetup {
  const framed = state.checks.some((c) => c.id === 'fullBody' && c.status === 'ok');
  if (framed) return { trust: state.trust, framed: true };
  return prev?.framed ? prev : { trust: state.trust, framed: false };
}

let carried: CarriedSetup | null = null;
/** Keep the set-up trust for the results, in this page's memory only. */
export const holdSetup = (state: SetupReading): void => { carried = carrySetup(carried, state); };
/** The carried set-up trust, or null (the guide is off, never ran, or the page was reloaded). */
export const heldSetupTrust = (): TrustLevel | null => carried?.trust ?? null;
export const forgetSetup = (): void => { carried = null; };

/** The lower of a measure's own trust and the set-up's. */
export const lowerTrust = (level: TrustLevel, setup: TrustLevel): TrustLevel => (RANK[setup] < RANK[level] ? setup : level);

/** Trust rows with the set-up counted: each row's level is the lower of its own and the set-up's. Always copies. */
export function capTrustRows<T extends { level: TrustLevel }>(rows: readonly T[], setup: TrustLevel | null | undefined): T[] {
  return rows.map((r) => ({ ...r, level: setup ? lowerTrust(r.level, setup) : r.level }));
}
/** True when the set-up's trust is lower than `level`: the shown trust is then the set-up's, and the card says so. */
export const loweredBySetup = (level: TrustLevel | null | undefined, setup: TrustLevel | null | undefined): boolean =>
  !!level && !!setup && RANK[setup] < RANK[level];
/** The one line a card adds when the set-up lowered its trust. */
export const SETUP_TRUST_LINE = 'The set-up check before filming did not fully pass, so this is shown with less trust.';
