// moveVersions — a move that has more than one version plays them in turn (lane/motion-bar, 2026-12-24).
//
// Owner, 2026-12-24: "Moves need to beat our competitors" and "Create transitions or anything else needed". The bump, the block, the
// celebration and the dunk are seen many times a game, and one clip for each reads as a machine the third time.
//
// A version is a clip named "<move>~2", "<move>~3" with the SAME length, contact frame and root travel as the move itself, so the mode that
// asked for the move cannot tell which one it got: it is put in the move's own place in the body's clip table just before it plays, and every
// lookup by name (how long it is, hold its end, change its pace) finds the one that is playing. The order is fixed, never a dice roll, so a
// replayed game shows the same moves. The first one a body plays is always the move itself.
//
// Versions come with the cleaned clips (cleanClips.ts, knob anim.cleanClipsOn) and with the owner's captures (captureClip.ts, knob
// anim.captureMovesOn). With both at 0 there are none and nothing here is mounted.
import type { AnimationGroup } from '@babylonjs/core';

export const VERSION_MARK = '~';
export const isVersion = (clip: string): boolean => clip.includes(VERSION_MARK);
/** The move a version belongs to. */
export const moveOf = (clip: string): string => clip.split(VERSION_MARK)[0];
/** Which of `n` versions the `k`th play shows: 0 1 0 1 with two, 0 1 2 0 1 2 with three. */
export const versionAt = (k: number, n: number): number => (n > 0 ? k % n : 0);

type Make = () => AnimationGroup | null;
export class MoveVersions {
  private moves = new Map<string, { made: (AnimationGroup | null)[]; make: Make[]; plays: number }>();
  /** Add a version. It is built the first time it is its turn. */
  add(move: string, make: Make): void { const m = this.moves.get(move) ?? { made: [], make: [], plays: 0 }; m.make.push(make); this.moves.set(move, m); }
  get size(): number { return this.moves.size; }
  count(move: string): number { return 1 + (this.moves.get(move)?.make.length ?? 0); }
  /** The clip to play for `move` now. `first` is what the body has under that name (the move itself, or the version that played last). */
  next(move: string, first: AnimationGroup): AnimationGroup {
    const m = this.moves.get(move); if (!m) return first;
    m.made[0] ??= first;
    const i = versionAt(m.plays++, m.make.length + 1);
    if (m.made[i] === undefined) m.made[i] = m.make[i - 1]();
    const g = m.made[i] ?? m.made[0]!; if (g.name !== first.name) g.name = first.name; return g;
  }
  /** Every further version by its own name, "<move>~2" and on, built now (the previewer and the clean-up read them). */
  *all(): Iterable<[string, AnimationGroup]> { for (const [move, m] of this.moves) for (let i = 1; i <= m.make.length; i++) { const g = (m.made[i] ??= m.make[i - 1]()); if (g) yield [`${move}${VERSION_MARK}${i + 1}`, g]; } }
  /** Every version built so far (the body drops them with its own clips). */
  *built(): Iterable<AnimationGroup> { for (const m of this.moves.values()) for (const g of m.made) if (g) yield g; }
}
