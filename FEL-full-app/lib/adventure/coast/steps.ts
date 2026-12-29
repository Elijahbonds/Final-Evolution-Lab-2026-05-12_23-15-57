/** lane/travel (world.seams): a build that can stop between its steps. Run straight through it is one call, exactly as before; behind a place that
 *  is being played it is run a few milliseconds a frame. */
export function throughSteps<T>(it: Generator<void, T>): T { for (;;) { const r = it.next(); if (r.done) return r.value; } }
/** `wait` is asked for whenever this turn has held the page for `ms`. */
export async function inTurns<T>(it: Generator<void, T>, wait: () => Promise<void>, ms = 6, now: () => number = () => performance.now()): Promise<T> {
  for (let t = now(); ;) {
    const r = it.next();
    if (r.done) return r.value;
    if (now() - t >= ms) { await wait(); t = now(); }
  }
}
