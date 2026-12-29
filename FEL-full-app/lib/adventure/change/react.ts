/**
 * CHANGES THAT ACT ON EACH OTHER (lane/world-change, knob world.changeReact; docs/WORLD-CHANGE-PLAN.md §2 "What each is good for"). The table says
 * what a blow does to the ground; this says what it does to the changes already lying there.
 *
 *   water       puts out scorched ground, and a bush that is burning (breaks.ts `douse`)
 *   fire        dries a puddle
 *   wind        sweeps loose marks away: scorch, puddles, frost, chalk and dark
 *   lightning   in a puddle runs through it, and on to every puddle that touches it; what stands in one is reached too
 *   shadow      hides you: a foe farther off than DIM_SEEN_M loses you while you stand in the dark patch (story/foes.ts)
 *
 * Only flat marks come and go here: never a hole, stone or ice, so no floor moves under anybody. Pure. First cuts [TUNE].
 */
import type { ChangeField, Stamp } from './state';
import type { Op, Source, StampKind } from './table';

/** How far a blow of each kind reaches the marks round it (m), and how near two puddles must be to pass a charge. */
export const REACT = { waterM: 1.6, fireM: 0.6, windM: 3, joinM: 0.6, dimSeenM: 5 } as const;
const WIPES: Partial<Record<Source, { kinds: readonly StampKind[]; m: number }>> = {
  water: { kinds: ['scorch', 'bare'], m: REACT.waterM }, fire: { kinds: ['puddle'], m: REACT.fireM }, wind: { kinds: ['scorch', 'puddle', 'glaze', 'chalk', 'dim'], m: REACT.windM },
};
export interface Reached { x: number; z: number; r: number }
/** `gone`: marks taken away. `reached`: the puddles a charge ran through. */
export interface Reaction { gone: number; reached: Reached[] }

/** Before the blow's own mark is laid: what it does to the marks that lie there. */
export function react(field: ChangeField, src: Source, x: number, z: number, ops: readonly Op[]): Reaction {
  const w = WIPES[src], out: Reaction = { gone: 0, reached: [] };
  // burnt grass grows back by itself; where the blow leaves nothing of its own (over water, on a deck) it wipes nothing
  if (w && ops.length) out.gone = field.wipe((s) => w.kinds.includes(s.k) && Math.hypot(s.x - x, s.z - z) <= s.r + w.m);
  if (src === 'lightning') {
    const pools = field.list.filter((s) => s.k === 'puddle'), run: Stamp[] = pools.filter((s) => Math.hypot(s.x - x, s.z - z) <= s.r);
    for (let i = 0; i < run.length; i++) for (const p of pools) if (!run.includes(p) && Math.hypot(p.x - run[i].x, p.z - run[i].z) <= p.r + run[i].r + REACT.joinM) run.push(p);
    out.reached = run.map((s) => ({ x: s.x, z: s.z, r: s.r }));
  }
  return out;
}

/** Does the dark hide a body at `a` from one at `from`? */
export function hiddenIn(field: ChangeField, a: { x: number; z: number }, from: { x: number; z: number }): boolean {
  if (Math.hypot(a.x - from.x, a.z - from.z) <= REACT.dimSeenM) return false;
  return field.list.some((s) => s.k === 'dim' && Math.hypot(s.x - a.x, s.z - a.z) <= s.r * 0.85);
}
