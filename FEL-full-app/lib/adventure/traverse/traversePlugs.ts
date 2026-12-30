/**
 * WHERE THE WALL-RUN AND THE GRAPPLE PLUG IN (lane/world-integrate). Pure: no Babylon.
 *
 * Neither move is here. They land from their own port, with their own switches (traverse.wallRun, traverse.grapple), numbers and knob
 * rows; until then nothing registers and the traversal kit is exactly what it was. The port needs three lines:
 *
 *   plugTraverse({ id: 'wallRun', on: wallRunOn, make: (ground) => ({ pre, air, holding, reset, clip }) });
 *
 * and one import of that file next to mountTraverse. What it gets in return:
 *   ground   the place the player is in NOW (the city, the Coast, the Sanctuary's island): height, edge, sides, wall segments, and the
 *            solid pieces near a point where the place has them. It follows the player across the sea; a move never holds on to a place.
 *   pre/air  the movement system's own two calls (adventure/movement TraverseHook), for the player only and never inside a room
 *   holding  true while the move has the body (running along the wall, on the line): it is then asked first, and nothing else may start
 *   reset    drop everything at once: the player changed places, went indoors, or something else took the body
 *   clip     the clip it wants this frame, or null
 */

import type { TraverseHook } from '@/lib/babylon/adventure/movement';
import type { GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import type { TraverseClip } from './traverseLook';
import type { TraverseWorld } from './traverseModel';

export type TraversePlugId = 'wallRun' | 'grapple';
/** The order they are asked in on a step nobody holds: a wall you are flying along, then the line. */
export const TRAVERSE_PLUG_ORDER: readonly TraversePlugId[] = ['wallRun', 'grapple'];

export interface TraverseGround extends TraverseWorld {
  /** 'city' (or Venice on its own), 'coast', 'sanctuary'. */
  readonly place: string;
  readonly walls: WorldSource['walls'];
  /** The solid pieces near (x, z), tops and all; empty where the place is not made of pieces. */
  piecesAt(x: number, z: number): readonly GroundPiece[];
}

export interface TraversePlugMove extends TraverseHook { holding(): boolean; reset(): void; clip?(): TraverseClip | null }
export interface TraversePlug { readonly id: TraversePlugId; on(): boolean; make(ground: TraverseGround): TraversePlugMove }

const plugs = new Map<TraversePlugId, TraversePlug>();
/** Register a move (once, at import). Returns the way to take it out again. A second one under the same name takes the first's place. */
export function plugTraverse(p: TraversePlug): () => void { plugs.set(p.id, p); return () => { if (plugs.get(p.id) === p) plugs.delete(p.id); }; }
/** The registered moves whose switch is on, in the asking order. */
export const plugsOn = (): TraversePlug[] => TRAVERSE_PLUG_ORDER.map((id) => plugs.get(id)).filter((p): p is TraversePlug => !!p && p.on());

export interface PluggedHook extends TraverseHook { reset(): void; clip(): TraverseClip | null; readonly holder: number }

/** The kit with the moves beside it. One of them at a time has the body: whoever holds it is asked first and the others wait. */
export function withPlugs(kit: TraverseHook & { readonly state: { readonly move: string }; reset(): void }, moves: readonly TraversePlugMove[], enabled: () => boolean): PluggedHook {
  let holder = -1;
  const drop = (): void => { for (const m of moves) if (m.holding()) m.reset(); holder = -1; };
  return {
    get holder() { return holder; },
    reset() { for (const m of moves) m.reset(); holder = -1; kit.reset(); },
    clip: () => (holder >= 0 ? moves[holder].clip?.() ?? null : null),
    pre(a, b, inp, w, env, dt, groundTop) {
      if (a.kind !== 'player') return kit.pre(a, b, inp, w, env, dt, groundTop);
      if (!enabled() || (a.state !== 'ground' && a.state !== 'air')) { drop(); return kit.pre(a, b, inp, w, env, dt, groundTop); }
      if (holder >= 0) {
        const took = moves[holder].pre(a, b, inp, w, env, dt, groundTop);
        if (!moves[holder].holding()) holder = -1;
        if (took) return true;
      }
      if (holder < 0 && kit.state.move === 'none') for (let i = 0; i < moves.length; i++) {
        const took = moves[i].pre(a, b, inp, w, env, dt, groundTop);
        if (moves[i].holding()) holder = i;
        if (took) return true;
        if (holder >= 0) break;
      }
      return holder >= 0 ? false : kit.pre(a, b, inp, w, env, dt, groundTop);
    },
    air(a, b, env) {
      if (a.kind === 'player' && enabled()) for (let i = 0; i < moves.length; i++) if (holder < 0 || holder === i) moves[i].air(a, b, env);
      kit.air(a, b, env);
    },
  };
}
