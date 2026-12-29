/**
 * WHERE THE HAND IS (lane/magic-fx): the drawn body's own hand, foot or weapon end, by bone name through findBone, so a charge sits in the hand and a streak
 * follows it. A body whose mesh has no such bone (a stand-in, a monster) answers false, and the caller uses the chest.
 */
import type { AbstractMesh, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { boneNode } from '@/lib/babylon/anim/boneLookup';

export interface Point { x: number; y: number; z: number }
interface Body { root: TransformNode | null; skeleton: Skeleton | null; nodes: Map<string, TransformNode | null>; look: number }

export class Hands {
  private readonly bodies = new Map<string, Body>();
  /** `rootsOf` names an actor's root, one name after another (the Adventure's `adv_`, the Battle Royale's `br_`). */
  constructor(private readonly scene: Scene, private readonly prefixes: readonly string[] = ['adv_', 'br_']) {}

  private bodyOf(id: string): Body {
    let b = this.bodies.get(id); if (!b) { b = { root: null, skeleton: null, nodes: new Map(), look: 0 }; this.bodies.set(id, b); }
    if (b.root?.isDisposed() || (b.skeleton && !this.scene.skeletons.includes(b.skeleton))) { b.root = null; b.skeleton = null; b.nodes.clear(); b.look = 0; }
    // A body dresses itself some seconds after it spawns: look again now and then until it has bones, never every frame.
    if (!b.skeleton && b.look-- <= 0) {
      b.look = 30; for (const p of this.prefixes) { b.root = this.scene.getTransformNodeByName(p + id) ?? this.scene.getMeshByName(p + id); if (b.root) break; }
      if (b.root) for (const m of b.root.getChildMeshes(false)) { const k = (m as AbstractMesh).skeleton; if (k && k.bones.length > 12) { b.skeleton = k; b.nodes.clear(); break; } }
    }
    return b;
  }
  /** Bone `name` of actor `id`, in the world, as this frame draws it. */
  at(id: string, name: string, out: Point): boolean {
    const b = this.bodyOf(id); if (!b.skeleton) return false; let n = b.nodes.get(name); if (n === undefined) { n = boneNode(b.skeleton, name); b.nodes.set(name, n); } if (!n) return false;
    const m = n.computeWorldMatrix(true).m; if (!Number.isFinite(m[12])) return false; out.x = m[12]; out.y = m[13]; out.z = m[14]; return true;
  }
  clear(): void { this.bodies.clear(); }
}
