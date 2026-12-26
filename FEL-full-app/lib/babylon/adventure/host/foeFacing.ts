/**
 * A FOE FACES WHO IT IS FIGHTING (lane/monster-bar, knob story.foeFacing, ships 0). A blow pushes a foe, and the movement turns a pushed body
 * the way it was pushed: away from whoever hit it. So after the first hit the player fights a back, while its blows still go at him. This
 * turns the DRAWN body to the foe's own target (you, or your partner when it is after him). The fight's facing is not written: guard arcs,
 * lock points and where a blow lands are as they were. Any body: the stand-ins and the sculpted ones.
 */
import type { TransformNode } from '@babylonjs/core';
import type { AdventureActor } from '../contracts';

/** story.foeFacing: 1 = drawn turned to its target; 0 = as the push left it (before this lane). */
export const STORY_FOE_FACING = 0;
/** How fast it turns (rad/s at most) and how it eases in (per s). [new, this lane; looks only] */
export const FACE = { rate: 4.5, ease: 7 } as const;

/** The drawn heading after `dt`: toward its target, else the fight's own heading; held through a strike and once beaten. */
export function drawnYaw(yaw: number, own: number, body: { x: number; z: number }, target: { x: number; z: number } | null | undefined, held: boolean, dt: number): number {
  if (held) return yaw;
  const dx = target ? target.x - body.x : 0, dz = target ? target.z - body.z : 0, want = Math.hypot(dx, dz) > 0.2 ? Math.atan2(dx, dz) : own;
  const diff = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)), most = FACE.rate * dt;
  return yaw + Math.min(most, Math.max(-most, diff * (1 - Math.exp(-FACE.ease * dt))));
}

const YAW = new WeakMap<TransformNode, number>();
/** After `placeBody`: this body's drawn heading. The fight keeps whom a foe is after in its soft lock (combat/index.ts stepBrain). */
export function faceTarget(root: TransformNode, a: AdventureActor, of: (id: string) => AdventureActor | undefined, striking: boolean, dt: number): void {
  const t = a.lock ? of(a.lock.actorId) : undefined, y = drawnYaw(YAW.get(root) ?? a.facingYaw, a.facingYaw, a.pos, t?.pos, striking || !(a.stats.hp.cur > 0), dt);
  YAW.set(root, y); root.rotation.y = y;
}
