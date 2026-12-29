/**
 * The yaw the left stick is read against (lane/lock-swarm). On a run it is LATCHED while the stick is held, so a follow camera that
 * swings in behind the body does not bend the run. While an enemy is LOCKED it is live: the fight camera turns WITH the circle, and a
 * latched basis sent a stick held sideways off in a straight line (measured: 4 m from the target > 21.7 m in four seconds). Live, the
 * same thumb walks round the target, which is what core/CameraDirector already asks of its fight cameras.
 */
export function stickBasis(s: { latchedYaw: number | null }, live: number, held: boolean, steering: boolean, hardLock: boolean): number {
  if (!held) { s.latchedYaw = null; return live; }
  if (s.latchedYaw === null || steering || hardLock) s.latchedYaw = live;
  return s.latchedYaw;
}
