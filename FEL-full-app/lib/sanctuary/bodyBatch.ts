/**
 * THE GARDEN'S EYES IN TWO DRAWS (lane/finish-p6, 2026-12-15; phase 6 of docs/PLAN-FINISH-10PHASE.md, "the garden's own phone row",
 * sanctuary.bodyTrimOn). Every creature had four eye meshes (two eyes, two shines), each its own draw, and the two materials were
 * already shared by the whole garden (body.ts `eye`, `shine`). Here every eye in the garden is one thin instance of ONE unit sphere
 * (the eye's own tessellation, 6 segments), and every shine one of another (4 segments): two draws for the garden, however many
 * creatures live there.
 *
 * Each eye keeps its node under the creature's `eyes` node (body.ts), at the place and size the mesh had (a unit sphere scaled by the
 * diameter is the same sphere), so it blinks, turns and hops exactly as before. Before the scene renders, each node's world matrix is
 * copied into the instance buffer. Allocation-free per frame; the buffer is rebuilt only when a body comes or goes.
 */

import { Mesh, MeshBuilder, TransformNode, type Scene, type StandardMaterial } from '@babylonjs/core';

export type EyePart = 'eye' | 'shine';
export interface EyeSlot { node: TransformNode; part: EyePart; remove(): void }

interface Batch {
  add(part: EyePart, parent: TransformNode, x: number, y: number, z: number, diameter: number): EyeSlot;
  meshes(): Mesh[];
  count(): number;
}

const batches = new WeakMap<Scene, Batch>();

/** The scene's eye batch (made on first use, with the garden's own eye and shine materials). */
export function eyeBatch(scene: Scene, eyeMat: StandardMaterial, shineMat: StandardMaterial): Batch {
  const have = batches.get(scene);
  if (have) return have;
  const masters: Record<EyePart, Mesh> = {
    eye: MeshBuilder.CreateSphere('sanct_eyes_batch', { diameter: 1, segments: 6 }, scene),
    shine: MeshBuilder.CreateSphere('sanct_shines_batch', { diameter: 1, segments: 4 }, scene),
  };
  masters.eye.material = eyeMat; masters.shine.material = shineMat;
  const slots: Record<EyePart, EyeSlot[]> = { eye: [], shine: [] };
  const bufs: Record<EyePart, Float32Array> = { eye: new Float32Array(0), shine: new Float32Array(0) };
  for (const part of ['eye', 'shine'] as const) {
    const m = masters[part];
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;   // the instances move every frame; their bounds are not refreshed per frame
    m.isVisible = false;                 // nothing to draw until a creature adds its eyes
  }
  const rebuild = (part: EyePart) => {
    const n = slots[part].length;
    bufs[part] = new Float32Array(Math.max(1, n) * 16);
    const m = masters[part];
    m.thinInstanceSetBuffer('matrix', bufs[part], 16, false);
    m.thinInstanceCount = n;
    m.isVisible = n > 0;
  };
  const chain: TransformNode[] = [];
  const sync = () => {
    for (const part of ['eye', 'shine'] as const) {
      const list = slots[part];
      if (!list.length) continue;
      const buf = bufs[part];
      for (let i = 0; i < list.length; i++) {
        // the node's ancestors first (each is posed this frame before the render): root → … → eyes → this node
        chain.length = 0;
        let n: TransformNode | null = list[i].node;
        while (n) { chain.push(n); n = n.parent as TransformNode | null; }
        for (let j = chain.length - 1; j >= 0; j--) chain[j].computeWorldMatrix(true);
        list[i].node.getWorldMatrix().copyToArray(buf, i * 16);
      }
      masters[part].thinInstanceBufferUpdated('matrix');
    }
  };
  const obs = scene.onBeforeRenderObservable.add(sync);
  scene.onDisposeObservable.addOnce(() => { scene.onBeforeRenderObservable.remove(obs); batches.delete(scene); });
  const batch: Batch = {
    add(part, parent, x, y, z, diameter) {
      const node = new TransformNode(`${parent.name}_${part}${slots[part].length}`, parent.getScene());
      node.parent = parent; node.position.set(x, y, z); node.scaling.setAll(diameter);
      const slot: EyeSlot = {
        node, part,
        remove() {
          const i = slots[part].indexOf(slot);
          if (i >= 0) { slots[part].splice(i, 1); rebuild(part); }
          node.dispose();
        },
      };
      slots[part].push(slot);
      rebuild(part);
      return slot;
    },
    meshes: () => [masters.eye, masters.shine],
    count: () => slots.eye.length + slots.shine.length,
  };
  batches.set(scene, batch);
  return batch;
}
