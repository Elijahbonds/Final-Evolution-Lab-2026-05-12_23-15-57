// FULL COURT — where the ball is put back in play (five-on-five slice 1, 2026-12-25). Pure.
//
// Reference: FIBA art. 17 (throw-in). The throw-in is taken at the place nearest the infraction or where the ball went out, never
// directly behind a backboard; after a made basket it is taken from behind the end line of the basket that was scored on, anywhere
// along it. Every number is NEW.
import { HALF_LENGTH_M, HALF_WIDTH_M, rimWorld, type End, type XZ } from './court';

/** Nobody throws in from directly behind the backboard: at least this far to the side of the rim's line on an end line (m). The
 *  backboard is 1.8 m wide (core/courtDims HOOP.BOARD_W): half of it plus a step. */
export const BEHIND_BOARD_CLEAR_M = 1.5;
/** After a made basket the inbounder stands this far to the side of the rim on the end line (m). assumption: 2.5 m, clear of the
 *  board and inside the lane's edge line, on the side the ball came through or the caller picks. */
export const AFTER_MAKE_SIDE_M = 2.5;
/** The inbounder stands this far outside the line (m), and the receiver may not be closer than this to him (FIBA: 1 m). */
export const INBOUNDER_OFF_LINE_M = 0.5;
/** Seconds to release the throw-in (FIBA art. 17.3.1: five). */
export const INBOUND_SEC = 5;

export interface InboundSpot {
  /** On the boundary line (world). */
  at: XZ;
  /** Where the inbounder stands: just outside it. */
  stand: XZ;
  line: 'side' | 'end';
}

/** The boundary point nearest a world point (the lines' own coordinates). */
export function nearestBoundary(p: XZ): InboundSpot {
  const dx = HALF_WIDTH_M - Math.abs(p.x), dz = HALF_LENGTH_M - Math.abs(p.z);
  const sx = p.x < 0 ? -1 : 1, sz = p.z < 0 ? -1 : 1;
  if (dx <= dz) {
    const z = Math.max(-HALF_LENGTH_M, Math.min(HALF_LENGTH_M, p.z));
    return { at: { x: sx * HALF_WIDTH_M, z }, stand: { x: sx * (HALF_WIDTH_M + INBOUNDER_OFF_LINE_M), z }, line: 'side' };
  }
  let x = Math.max(-HALF_WIDTH_M, Math.min(HALF_WIDTH_M, p.x));
  if (Math.abs(x) < BEHIND_BOARD_CLEAR_M) x = (x < 0 ? -1 : 1) * BEHIND_BOARD_CLEAR_M;   // never directly behind the board
  return { at: { x, z: sz * HALF_LENGTH_M }, stand: { x, z: sz * (HALF_LENGTH_M + INBOUNDER_OFF_LINE_M) }, line: 'end' };
}

/** The throw-in after the ball went OUT at `at` (or a violation was called there): the nearest point on the lines. */
export function inboundSpotFor(at: XZ): InboundSpot { return nearestBoundary(at); }

/** The throw-in after a MADE basket at `scoredEnd`: behind that end line, `side` (−1 / +1) of the rim. */
export function inboundAfterMake(scoredEnd: End, side: -1 | 1 = 1): InboundSpot {
  const rim = rimWorld(scoredEnd);
  const sz = rim.z < 0 ? -1 : 1;
  const x = side * AFTER_MAKE_SIDE_M;
  return { at: { x, z: sz * HALF_LENGTH_M }, stand: { x, z: sz * (HALF_LENGTH_M + INBOUNDER_OFF_LINE_M) }, line: 'end' };
}
