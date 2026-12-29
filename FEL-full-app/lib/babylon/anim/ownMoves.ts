// ownMoves — the owner's captured moves, fetched only when a body is going to play them (lane/motion-bar, 2026-12-24).
//
// The table (authored/capturedMoves.ts) is about 15 KB a move, so it is a file of its own that nobody downloads while the knob
// anim.captureMovesOn is 0. A spawn waits for it before the clips are built; until then the table is empty and every move is the old one.
import { captureMovesLevel, type CaptureClipData } from './captureClip';
import { feel } from '../../feel-panel/feel';

export const OWN_MOVES: Record<string, CaptureClipData> = {};
let asked: Promise<void> | null = null;
/** Fetch the table if the knob asks for it (`always`: whatever the knob says, for the tools and the tests). A failure leaves the old moves. */
export function readyOwnMoves(always = false): Promise<void> {
  if (!always && captureMovesLevel() < 1 && feel('anim.spinBodyOn', 1) < 1.5) return Promise.resolve();
  return (asked ??= import('./authored/capturedMoves').then((m) => { Object.assign(OWN_MOVES, m.CAPTURED_MOVES); }).catch(() => { asked = null; }));
}
