/**
 * QUALITY PASS 18: what the challenges draw in the scene: a thin ring on the ground for each circle, a wider one for the
 * lantern ring while it is held, a small lit box for the lantern cart. Stand-in shapes, unlit colour, no texture, no shadow,
 * nothing solid: at most (circles + 2) small meshes. NOBODY HAS SEEN THESE: sizes, heights and colours are guesses.
 * The roaming foes themselves wear the bodies the yard's foes wear (AdventureMode asks roam/ids.ts roamKindOf).
 */

import { Color3, MeshBuilder, StandardMaterial, type Mesh, type Scene } from '@babylonjs/core';
import type { ChallengeView } from './challengeRunner';

export interface RoamView { sync(): void; dispose(): void; meshes(): Mesh[] }

const COLOURS = { idle: '#fde68a', arming: '#ffffff', running: '#7dd3fc', success: '#86efac', failed: '#fca5a5' } as const;

export function buildRoamView(scene: Scene, read: () => ChallengeView): RoamView {
  const mat = (name: string, hex: string): StandardMaterial => {
    const m = new StandardMaterial(name, scene);
    m.disableLighting = true;
    m.emissiveColor = Color3.FromHexString(hex);
    return m;
  };
  const ringOf = (name: string, r: number): Mesh => {
    const t = MeshBuilder.CreateTorus(name, { diameter: r * 2, thickness: 0.12, tessellation: 32 }, scene);
    t.isPickable = false;
    t.position.y = 0.08;
    return t;
  };
  const first = read();
  const circles = new Map<string, { mesh: Mesh; mat: StandardMaterial; phase: string }>();
  for (const m of first.markers) {
    const mesh = ringOf(`roam_circle_${m.id}`, m.r);
    mesh.position.x = m.x; mesh.position.z = m.z;
    const mm = mat(`roam_circle_mat_${m.id}`, COLOURS.idle);
    mesh.material = mm;
    circles.set(m.id, { mesh, mat: mm, phase: 'idle' });
  }
  const ring = ringOf('roam_ring', 1);
  ring.material = mat('roam_ring_mat', COLOURS.running);
  ring.setEnabled(false);
  const cart = MeshBuilder.CreateBox('roam_cart', { width: 1.2, height: 1, depth: 1.8 }, scene);
  cart.isPickable = false;
  cart.material = mat('roam_cart_mat', COLOURS.idle);
  cart.setEnabled(false);

  return {
    sync() {
      const v = read();
      for (const m of v.markers) {
        const c = circles.get(m.id);
        if (!c || c.phase === m.phase) continue;
        c.phase = m.phase;
        c.mat.emissiveColor = Color3.FromHexString(COLOURS[m.phase]);
      }
      if (ring.isEnabled() !== !!v.ring) ring.setEnabled(!!v.ring);
      if (v.ring) { ring.position.x = v.ring.x; ring.position.z = v.ring.z; ring.scaling.x = v.ring.r; ring.scaling.z = v.ring.r; }
      if (cart.isEnabled() !== !!v.cart) cart.setEnabled(!!v.cart);
      if (v.cart) { cart.position.x = v.cart.x; cart.position.y = 0.5; cart.position.z = v.cart.z; }
    },
    dispose() {
      for (const c of circles.values()) { c.mesh.dispose(); c.mat.dispose(); }
      circles.clear();
      ring.material?.dispose(); ring.dispose();
      cart.material?.dispose(); cart.dispose();
    },
    meshes: () => [...[...circles.values()].map((c) => c.mesh), ring, cart],
  };
}
