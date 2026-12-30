// THE THROWER'S BODY (lane/motion-bar, 2026-12-24). A pass sent the ball and left the man who threw it standing: no hands, no lean. Now he throws
// it. It is only drawn: the ball leaves on the same frame, at the same speed, on the same line, and the man can do all he could before.
// 3v3 only (its one caller). Off with anim.cleanClipsOn 0.
import { cleanClipsOn } from '../anim/cleanMotion';
import type { PassType } from '../core/BallHandling';

export function passBody(tree: { beat(clip: string, o: { fadeSec: number }): void }, type: PassType): void {
  if (!cleanClipsOn()) return;
  tree.beat(`bball_pass_${type}`, { fadeSec: 0.05 });
}
