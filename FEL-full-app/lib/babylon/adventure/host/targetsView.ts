/**
 * The training targets, drawn (lane/open-fire; the rules are targets.ts). Each kind is ONE vertex-painted mesh and its other copies are
 * instances of it: two draws a place, no texture. A hit leans the target away from the blow and it swings back; with reduced motion the
 * lean is a third as deep. Placeholder shapes, original: a sandbag on a weighted foot, a padded post with two arms.
 */
import { Color3, Color4, Mesh, MeshBuilder, StandardMaterial, Vector3, VertexBuffer, type AbstractMesh, type Scene } from '@babylonjs/core';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import type { AdventureHost } from './AdventureHost';
import type { TargetSpot, TrainingTargets } from './targets';

/** The swing: how fast it comes back (rad/s), how soon it rests, the push of a hit (rad/s per point of damage) and the deepest lean. [TUNE] new */
export const LEAN = { omega: 9, damp: 2.4, base: 1.1, perDamage: 0.06, max: 0.42, reduced: 1 / 3 } as const;

const paint = (m: Mesh, hex: string): Mesh => {
  const c = Color4.FromHexString(`${hex}FF`), n = m.getTotalVertices(), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = c.r; a[i * 4 + 1] = c.g; a[i * 4 + 2] = c.b; a[i * 4 + 3] = 1; }
  m.setVerticesData(VertexBuffer.ColorKind, a, false);
  return m;
};

function build(scene: Scene, kind: TargetSpot['kind']): Mesh {
  const tube = (y0: number, y1: number, d0: number, d1: number, hex: string): Mesh => {
    const m = paint(MeshBuilder.CreateCylinder('target_part', { height: y1 - y0, diameterBottom: d0, diameterTop: d1, tessellation: 14 }, scene), hex);
    m.position.y = (y0 + y1) / 2; return m;
  };
  const arm = (y: number, side: number): Mesh => {
    const m = paint(MeshBuilder.CreateCylinder('target_part', { height: 0.5, diameter: 0.11, tessellation: 10 }, scene), '#C9A26B');
    m.rotation.x = Math.PI / 2; m.position.set(side * 0.16, y, 0.36); return m;
  };
  const foot = [tube(0, 0.14, 0.86, 0.78, '#3B3B3B'), tube(0.14, 0.34, 0.2, 0.16, '#8C8274')];
  const parts = kind === 'bag'
    ? [...foot, tube(0.34, 0.46, 0.4, 0.5, '#7A2E2E'), tube(0.46, 1.66, 0.5, 0.5, '#B23A3A'), tube(0.98, 1.1, 0.515, 0.515, '#FFD166'), tube(1.66, 1.8, 0.5, 0.34, '#7A2E2E')]
    : [...foot, tube(0.34, 1.5, 0.28, 0.3, '#B9AE9C'), tube(0.7, 1.3, 0.42, 0.44, '#2F6F8F'), tube(1.52, 1.8, 0.24, 0.26, '#C9A26B'), arm(1.18, -1), arm(1.02, 1)];
  const m = Mesh.MergeMeshes(parts, true, true)!;
  m.name = `training_${kind}`;
  return m;
}

export interface TargetsView { sync(dt: number): void; lean(i: number): number; dispose(): void }

export function mountTargetsView(scene: Scene, host: Pick<AdventureHost, 'bus' | 'world'>, targets: TrainingTargets): TargetsView {
  const mat = new StandardMaterial('training_target_mat', scene);
  mat.specularColor = new Color3(0.08, 0.08, 0.08);
  const masters = new Map<TargetSpot['kind'], Mesh>(), axis = new Vector3();
  const from = targets.bodies[0]?.at ?? { x: 0, z: 0 };
  const shown = targets.bodies.map(({ spot, actor, at }, i) => {
    let mesh: AbstractMesh;
    const master = masters.get(spot.kind);
    if (master) mesh = master.createInstance(`training_${spot.kind}_${i}`);
    else { const m = build(scene, spot.kind); m.material = mat; m.receiveShadows = true; masters.set(spot.kind, m); mesh = m; }
    mesh.isPickable = false;
    mesh.position.set(at.x, at.y, at.z);
    return { id: actor.id, mesh, lean: 0, speed: 0, dx: 0, dz: 1, yaw: i === 0 ? 0 : Math.atan2(from.x - at.x, from.z - at.z) };
  });
  const place = (s: (typeof shown)[number]): void => {
    // lean about the ground axis across the blow, after the way it faces
    s.mesh.rotationQuaternion = null;
    s.mesh.rotation.set(0, s.yaw, 0);
    if (s.lean !== 0) s.mesh.rotate(axis.set(s.dz, 0, -s.dx), s.lean, 1 /* Space.WORLD */);
  };
  shown.forEach(place);
  const off = host.bus.on('damage', (e) => {
    const s = shown.find((x) => x.id === e.targetId), by = e.sourceId;
    if (!s || e.outcome !== 'hit') return;
    const p = by ? host.world.actors.get(by) : undefined, t = targets.bodies.find((b) => b.actor.id === s.id)!.at;
    if (p) { const dx = t.x - p.pos.x, dz = t.z - p.pos.z, l = Math.hypot(dx, dz) || 1; s.dx = dx / l; s.dz = dz / l; }
    s.speed = LEAN.base + LEAN.perDamage * Math.max(0, e.amount);
  });
  return {
    sync(dt) {
      const step = Math.min(0.05, Math.max(0, dt)), k = motionPolicy().reduced ? LEAN.reduced : 1;
      for (const s of shown) {
        if (s.lean === 0 && s.speed === 0) continue;
        s.speed += (-LEAN.omega * LEAN.omega * s.lean - LEAN.damp * s.speed) * step;
        s.lean = Math.max(-LEAN.max * k, Math.min(LEAN.max * k, s.lean + s.speed * k * step));
        if (Math.abs(s.lean) < 0.002 && Math.abs(s.speed) < 0.02) { s.lean = 0; s.speed = 0; }
        place(s);
      }
    },
    lean: (i) => shown[i]?.lean ?? 0,
    dispose() { off(); for (const s of shown) s.mesh.dispose(); for (const m of masters.values()) m.dispose(); mat.dispose(); },
  };
}
