/**
 * QUALITY PASS 18: the one line roaming and the challenges show on the HUD, handed from the sim to the page. A tiny store
 * (useSyncExternalStore reads it), with nothing of the world behind it. It holds NONE, and nobody is told anything, until
 * roam/mount.ts publishes, which it does only with a switch on.
 */

export interface RoamHud {
  /** The line, or null for nothing. */
  line: string | null;
  /** A second, smaller line. */
  sub: string | null;
  /** 0..1 for a bar, or null for none. */
  bar01: number | null;
  tone: 'info' | 'good' | 'warn';
}

const NONE: RoamHud = Object.freeze({ line: null, sub: null, bar01: null, tone: 'info' as const });
let cur: RoamHud = NONE;
const subs = new Set<() => void>();

export const roamUi = {
  get: (): RoamHud => cur,
  subscribe(fn: () => void): () => void { subs.add(fn); return () => { subs.delete(fn); }; },
  set(next: RoamHud): void {
    cur = next.line === null ? NONE : { ...next };
    for (const fn of [...subs]) fn();
  },
};
