// firstDunkHold — /try's loads that wait for the first dunk (FDB-4: the guest's bar of record, < 8,000,000 B before dunk 1).
//
// /try is the guest's first dunk. A few loads there wait until DunkMode's contest set says the first dunk is in (its
// `performance.mark('fel:dunk1-in')`, the moment the soundtrack waits for too, FDB-2), and start then:
//   - the phone's 2048 KTX2 skin map (phoneSkinMap, lane/phone-skin2048);
//   - the contest's preload (DunkMode's preloadContestSet, knob dunk.preloadSet): his body, the venue's dressing and its onlookers,
//     the finalists and the shaders (lane/trydunk-bytes).
// Every other page, /play/dunk included, starts them at once, as before. After dunk 1 the hold is open for the rest of the page
// (a DUNK AGAIN on /try starts them at once too).
//
// This was phoneSkinMap's own hold (lane/phone-skin2048); lane/trydunk-bytes moved it here unchanged so the contest's preload uses the
// same one. phoneSkinMap's names (phoneSkinWaitsForDunk1, phoneSkinFirstDunkIn, resetPhoneSkinDunk1ForTests) are this module's.
import { FIRST_DUNK_PATH } from '@/lib/soundtrack/policy';

/** Pure: a load on this page waits for the first dunk (/try, until dunk 1 is in). */
export function waitsForDunk1(pathname: string | null | undefined, dunk1In: boolean): boolean {
  return !dunk1In && pathname === FIRST_DUNK_PATH;
}

let dunk1In = false;
const held: (() => void)[] = [];
function pagePath(): string | null { try { return typeof location !== 'undefined' ? location.pathname : null; } catch { return null; } }

/** DunkMode's contest set, at its `fel:dunk1-in` mark: the first dunk is in. Every held load starts now, once. */
export function firstDunkIn(): void {
  if (dunk1In) return;
  dunk1In = true;
  for (const go of held.splice(0)) go();
}

/** True while a load started now would be held (on /try, before dunk 1). */
export function heldForDunk1(): boolean { return waitsForDunk1(pagePath(), dunk1In); }

/** Runs `start` now, or on /try before dunk 1 once the first dunk is in. */
export function afterDunk1OnTry(start: () => void): void {
  if (heldForDunk1()) held.push(start); else start();
}

/** Resolves now (a resolved promise), or on /try before dunk 1 once the first dunk is in. */
export function dunk1OnTry(): Promise<void> {
  return new Promise((r) => afterDunk1OnTry(r));
}

/** Tests only: back to a page where no dunk is in yet. */
export function resetFirstDunkHoldForTests(): void { dunk1In = false; held.length = 0; }
