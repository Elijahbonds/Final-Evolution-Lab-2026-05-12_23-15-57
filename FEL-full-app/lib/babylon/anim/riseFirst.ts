// lane/motion-3v3-3 (2026-12-29): THE LEGS ARE SOLVED FROM THE HEIGHT THE BODY IS DRAWN AT, feel knob `anim.riseFirstOn` (0 = as before).
//
// A block reach, an in-and-out and the hanging layup have no hip height of their own. The crossfade into one of them stands the body up itself
// (CharacterAnimator.riseFor), and wrote the hips on the before-render pass: after the foot planter, the plant lock and the foot glide had already solved the legs.
// Through the whole fade those layers read Babylon's own value instead, the stale height of the last low clip's start. Measured in play (3v3 seed 8, a defender goes
// from a bump into a block): the legs solved for hips at 56 cm, drawn at 96 cm, and on the frame the fade ended both thighs and the shin turned 50, 85 and 91 degrees.
// At 1 the same height, on the same line, is written straight after the clips, before any layer reads the body, at the weight the clips were blended with.
import type { Observer, Scene } from '@babylonjs/core';
import { courtGame } from './clipScope';
import { feel } from '../../feel-panel/feel';

/** A drawing switch, not a feel number: no speed, time or distance reads it. */
export const RISE_FIRST_ON = 1;   // on since 2026-12-30 (the owner's "Switch on what's built", as the coordinator passed it on)
export const riseFirstOn = (scene: Scene): boolean => feel('anim.riseFirstOn', RISE_FIRST_ON) >= 0.5 && courtGame(scene);

type V = { x: number; y: number; z: number; set(x: number, y: number, z: number): unknown; clone(): V };
export interface RiseNode { position?: V | null; getClassName?(): string }
type At = readonly [number, number, number];
export const putAt = (n: RiseNode, x: number, y: number, z: number): void => {
  if (n.getClassName?.() === 'Bone') { const q = n.position!.clone(); q.set(x, y, z); n.position = q; } else n.position!.set(x, y, z);
};

export class RiseFirst {
  private obs: Observer<Scene> | null = null; private arm: Observer<Scene> | null = null;
  private way: { n: RiseNode; rest: At; from: At }[] = []; private k = 0; private top = false;
  /** Each hip node as the clips and this rise left it on the last frame, before the layers that lower or shift the hips. */
  private seen = new Map<RiseNode, { x: number; y: number; z: number }>();
  constructor(private scene: Scene, private nodes: () => Iterable<[RiseNode, At]>) {
    // (mounted from the before-render pass: a play() may come from inside the after-animations pass, whose list must not change under it)
    this.arm = scene.onBeforeRenderObservable.addOnce(() => { this.arm = null; this.obs = scene.onAfterAnimationsObservable.add(() => this.step(), undefined, true); });
  }
  /** A fade into a clip with no height of its own begins: from where the clips have the body to where it stands. */
  begin(): void {
    this.k = 0; this.top = true; this.way = [];
    for (const [n, rest] of this.nodes()) if (n.position) this.way.push({ n, rest, from: this.seenOf(n) ?? [n.position.x, n.position.y, n.position.z] });
  }
  private seenOf(n: RiseNode): At | null { const s = this.seen.get(n); return s ? [s.x, s.y, s.z] : null; }
  /** The fade's own weight, from its before-render pass: used on the next frame, when the clips are blended with it. */
  to(k: number): void { this.k = k; if (this.top && this.obs) { this.scene.onAfterAnimationsObservable.makeObserverTopPriority(this.obs); this.top = false; } }
  /** The next clip has a height of its own: the clips have the hips again. */
  drop(): void { this.way = []; }
  private step(): void {
    const k = this.k; for (const { n, rest, from } of this.way) if (n.position) putAt(n, from[0] + (rest[0] - from[0]) * k, from[1] + (rest[1] - from[1]) * k, from[2] + (rest[2] - from[2]) * k);
    if (k >= 1 && this.way.length) this.way = [];
    for (const [n] of this.nodes()) { const p = n.position; if (!p) continue; const s = this.seen.get(n); if (s) { s.x = p.x; s.y = p.y; s.z = p.z; } else this.seen.set(n, { x: p.x, y: p.y, z: p.z }); }
  }
  dispose(): void { this.arm?.remove(); this.obs?.remove(); this.arm = this.obs = null; this.way = []; }
}
