// idleDefence — THE DEFENCE STOPS A RUNNER WHO DOES NOTHING (lane/grade-c, 2026-12-23; Feel panel `football.idleDefence`).
//
// The ball snaps by itself after 3 s and the carrier jogs upfield with no stick (RushRun RUN.base), both on purpose: an idle phone never
// stalls and one thumb is enough to play. But the front lines up a lane or two to each side of him, so a player who touched nothing scored
// on every drive. Now a play nobody touched is READ: on the next one, if still nobody touches anything, the front walks up into the box in
// front of him before the ball comes out, and a man he runs into brings him down. Any input before the snap (a steer, a push, a button, a
// trigger) sends the front back to its own alignment, and one input on a play makes the next front the usual one. So nothing at all
// changes for somebody playing. No running speed changes, his or theirs. Pure; the mode owns the bodies.

/** 1 = an untouched play is read; 0 = as it was. */
export const FOOTBALL_IDLE_DEFENCE = 1;

export const IDLE_BOX = {
  /** A stick past this is somebody playing (a resting thumb stays under it). TUNED, new. */
  stick: 0.2, trigger: 0.2,
  /** When the front starts to walk up and when it is there, as shares of the wait for the ball (the 3 s auto-snap, or the kick coming
   *  down): in the box just before the ball is live. TUNED, new. */
  walkFrom: 0.25, walkTo: 0.92,
  /** The box: shoulder to shoulder this far in front of him, then a second row. TUNED, new. */
  depthM: 2.2, rowM: 1.6, gapM: 1.3, perRow: 3,
  /** The body of a standing man he runs into (the pursuing man's own contact radius, MobPool.update). */
  contactM: 0.9,
} as const;

export interface P2 { x: number; z: number }
interface AnyInput { t: string; x?: number; y?: number; value?: number; pressed?: boolean; side?: string }

/** Is somebody playing? The look stick is not the runner's. */
export function isPlayingInput(e: AnyInput): boolean {
  if (e.t === 'stick') return e.side === 'L' && Math.hypot(e.x ?? 0, e.y ?? 0) > IDLE_BOX.stick;
  if (e.t === 'trigger') return (e.value ?? 0) > IDLE_BOX.trigger;
  return e.pressed === true;
}
/** The i-th man's place in the box in front of the runner: 0 dead ahead, then either side, then the row behind. */
export function boxSpot(i: number, runner: P2): P2 {
  const col = i % IDLE_BOX.perRow, row = Math.floor(i / IDLE_BOX.perRow);
  const side = col === 0 ? 0 : col === 1 ? -1 : 1;
  return { x: runner.x + side * IDLE_BOX.gapM, z: runner.z + IDLE_BOX.depthM + row * IDLE_BOX.rowM };
}
/** How far up he has walked, 0 (his alignment) to 1 (the box), at this share of the wait for the ball. */
export function walkUp01(wait01: number): number {
  const u = Math.max(0, Math.min(1, (wait01 - IDLE_BOX.walkFrom) / (IDLE_BOX.walkTo - IDLE_BOX.walkFrom)));
  return u * u * (3 - 2 * u);
}
/** An untouched runner has run into this man. */
export function runsInto(runner: P2, man: P2): boolean { return Math.hypot(runner.x - man.x, runner.z - man.z) <= IDLE_BOX.contactM; }
