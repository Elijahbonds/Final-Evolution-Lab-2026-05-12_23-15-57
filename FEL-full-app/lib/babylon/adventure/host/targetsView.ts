/**
 * The training targets, drawn (lane/open-fire; the rules are targets.ts). Each kind is ONE vertex-painted mesh and its other copies are
 * instances of it: two draws a place, no texture. A hit leans the target away from the blow and it swings back; with reduced motion the
 * lean is a third as deep. Our own shapes of ordinary gym gear: a stitched bag and a torso trainer, each on a filled foot with a sprung neck.
 */
import { Vector3, type AbstractMesh, type Mesh, type Scene } from '@babylonjs/core';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import type { AdventureHost } from './AdventureHost';
import { Gear, dim, gearMaterial, gearName, lin, type TurnRing } from './gearGeo';
import type { TargetSpot, TrainingTargets } from './targets';

/** The swing: how fast it comes back (rad/s), how soon it rests, the push of a hit (rad/s per point of damage) and the deepest lean. [TUNE] new */
export const LEAN = { omega: 9, damp: 2.4, base: 1.1, perDamage: 0.06, max: 0.42, reduced: 1 / 3 } as const;

const RUBBER = lin('#23262B'), STEEL = lin('#8A8F96'), HIDE = lin('#A8202A'), HIDE_DARK = lin('#5E1016'), WHITE = lin('#E9E4DA'), VINYL = lin('#6E8CA8'), VINYL_DARK = lin('#2B3A4B'), MARK = lin('#E0A63A');

/** The weighted foot every piece stands on: a filled tank with a filler cap and a sprung neck. */
function foot(g: Gear, neckTo: number): void {
  g.turn([{ y: 0, x: 0, c: RUBBER }, { y: 0, x: 0.37, c: dim(RUBBER, 0.6) }, { y: 0.05, x: 0.4, c: RUBBER }, { y: 0.17, x: 0.39, c: RUBBER }, { y: 0.24, x: 0.33, c: dim(RUBBER, 1.5) }, { y: 0.28, x: 0.16, c: dim(RUBBER, 1.3) }, { y: 0.3, x: 0.1, c: RUBBER }], { seg: 32 });
  g.turn([{ y: 0.22, x: 0.045, c: MARK }, { y: 0.285, x: 0.045, c: MARK }, { y: 0.285, x: 0, c: MARK }], { seg: 10, at: [0.22, 0, 0.1] });
  const coil: TurnRing[] = []; for (let y = 0.3; y <= neckTo + 1e-6; y += 0.02) { const i = Math.round((y - 0.3) / 0.02); coil.push({ y, x: i % 2 ? 0.085 : 0.066, c: i % 2 ? STEEL : dim(STEEL, 0.45) }); }
  g.turn(coil, { seg: 14 });
}

/** A standing bag: four stitched panels of hide, laced bands, a taped middle. */
function bag(g: Gear): void {
  foot(g, 0.46);
  const seam = (a: number): number => { const q = Math.abs(((a / (Math.PI / 2)) % 1 + 1) % 1 - 0.5); return q > 0.47 ? 1 : 0; };   // the panels' four seams
  const rings: TurnRing[] = [{ y: 0.42, x: 0.1, c: HIDE_DARK }, { y: 0.43, x: 0.2, c: HIDE_DARK }, { y: 0.47, x: 0.248, c: HIDE_DARK }, { y: 0.56, x: 0.256, c: HIDE_DARK }, { y: 0.565, x: 0.25, c: dim(HIDE_DARK, 0.5) }, { y: 0.575, x: 0.256, c: HIDE }];
  for (let y = 0.64; y < 1.0; y += 0.06) rings.push({ y, x: 0.258 + 0.006 * Math.sin((y - 0.56) * 7), c: HIDE });
  rings.push({ y: 1.0, x: 0.262, c: HIDE }, { y: 1.004, x: 0.266, c: WHITE }, { y: 1.05, x: 0.267, c: WHITE }, { y: 1.1, x: 0.266, c: WHITE }, { y: 1.104, x: 0.261, c: HIDE });
  for (let y = 1.16; y < 1.55; y += 0.06) rings.push({ y, x: 0.258 + 0.004 * Math.sin((y - 1.1) * 7), c: HIDE });
  rings.push({ y: 1.56, x: 0.256, c: HIDE }, { y: 1.57, x: 0.25, c: dim(HIDE_DARK, 0.5) }, { y: 1.58, x: 0.256, c: HIDE_DARK }, { y: 1.68, x: 0.252, c: HIDE_DARK }, { y: 1.74, x: 0.23, c: HIDE_DARK }, { y: 1.785, x: 0.17, c: HIDE_DARK }, { y: 1.8, x: 0, c: dim(HIDE_DARK, 1.4) });
  // hide scuffs a little where it is hit, and is darker low down, near the foot
  g.turn(rings, { seg: 48, push: (a) => (seam(a) ? -0.02 : 0), shade: (a, y) => (seam(a) ? 0.55 : 1) * (0.72 + 0.28 * Math.min(1, (y - 0.42) / 0.5)) * (1 + 0.07 * Math.sin(a * 5 + y * 23) * Math.sin(y * 9)) });
}

/** A torso trainer: chest, shoulders and head of dark vinyl on a post, with the places to aim at marked. */
function torso(g: Gear): void {
  foot(g, 0.44);
  g.turn([{ y: 0.42, x: 0.092, c: RUBBER }, { y: 0.45, x: 0.098, c: RUBBER }, { y: 0.66, x: 0.082, c: dim(RUBBER, 1.6) }, { y: 0.67, x: 0.115, c: STEEL }, { y: 0.69, x: 0.115, c: STEEL }, { y: 0.7, x: 0, c: STEEL }], { seg: 20 });
  const v = VINYL, body: TurnRing[] = ([
    [0.68, 0.1, 0.09], [0.69, 0.176, 0.124], [0.74, 0.19, 0.136], [0.8, 0.188, 0.134], [0.87, 0.18, 0.128], [0.94, 0.184, 0.128], [1.01, 0.196, 0.132], [1.08, 0.212, 0.14], [1.14, 0.226, 0.148], [1.2, 0.238, 0.152],
    [1.26, 0.246, 0.15], [1.32, 0.246, 0.136], [1.37, 0.222, 0.116], [1.41, 0.156, 0.096], [1.44, 0.092, 0.08], [1.5, 0.068, 0.068],
  ] as const).map(([y, x, z]) => ({ y, x, z, c: y < 0.78 ? VINYL_DARK : v }));
  const bump = (d: number, w: number): number => Math.exp(-(d * d) / (w * w));
  // chest, the line down the middle, the stomach's rows
  const push = (a: number, y: number): number => Math.abs(a) > 1.5 ? -0.05 * bump(Math.abs(a) - Math.PI, 0.25) * bump(y - 1.15, 0.25)
    : 0.13 * bump(Math.abs(a) - 0.5, 0.36) * bump(y - 1.215, 0.09) - 0.06 * bump(a, 0.09) * bump(y - 1.1, 0.26) + 0.035 * bump(Math.abs(a) - 0.28, 0.2) * Math.max(0, Math.cos((y - 0.92) * 62)) * bump(y - 0.95, 0.14);
  g.turn(body, { seg: 40, push, shade: (a, y) => 1 + push(a, y) * 3.2 });
  for (const s of [-1, 1]) g.turn([{ y: -0.13, x: 0, c: v }, { y: -0.12, x: 0.044, z: 0.05, c: VINYL_DARK }, { y: -0.11, x: 0.056, z: 0.066, c: v }, { y: -0.05, x: 0.07, z: 0.082, c: v }, { y: 0.01, x: 0.078, z: 0.088, c: v }, { y: 0.05, x: 0.066, z: 0.074, c: v }, { y: 0.082, x: 0.034, z: 0.04, c: v }, { y: 0.092, x: 0, c: v }], { seg: 18, at: [s * 0.24, 1.285, 0] });
  // the head, with a brow, a nose and a chin
  const head: TurnRing[] = [[1.47, 0.05, 0.055], [1.5, 0.062, 0.078], [1.53, 0.074, 0.092], [1.57, 0.081, 0.097], [1.61, 0.085, 0.099], [1.65, 0.088, 0.101], [1.69, 0.088, 0.1], [1.73, 0.08, 0.091], [1.765, 0.06, 0.068], [1.79, 0.03, 0.034], [1.798, 0, 0]].map(([y, x, z]) => ({ y, x, z, c: v }));
  const face = (a: number, y: number): number => 0.2 * bump(a, 0.17) * bump(y - 1.595, 0.028) + 0.07 * bump(a, 0.42) * bump(y - 1.665, 0.02) - 0.07 * bump(Math.abs(a) - 0.42, 0.2) * bump(y - 1.635, 0.02) + 0.06 * bump(a, 0.3) * bump(y - 1.51, 0.018);
  g.turn(head, { seg: 32, push: face, shade: (a, y) => 1 + face(a, y) * 2.4 });
  // where to aim: discs sewn on the chest and the ribs
  const disc = (x: number, y: number, z: number, r: number, yaw: number): void => { g.turn([{ y: 0, x: r, c: MARK }, { y: 0.008, x: r * 0.94, c: MARK }, { y: 0.009, x: r * 0.6, c: VINYL_DARK }, { y: 0.01, x: r * 0.32, c: MARK }, { y: 0.011, x: 0, c: MARK }], { seg: 20, at: [x, y, z], tip: Math.PI / 2, yaw }); };
  disc(0, 1.19, 0.152, 0.055, 0); for (const s of [-1, 1]) disc(s * 0.14, 0.95, 0.09, 0.042, s * 0.85);
}

function build(scene: Scene, kind: TargetSpot['kind']): Mesh {
  const g = new Gear();
  if (kind === 'bag') bag(g); else torso(g);
  return g.mesh(gearName(scene, `training_${kind}`), scene);
}

export interface TargetsView { sync(dt: number): void; lean(i: number): number; dispose(): void }

export function mountTargetsView(scene: Scene, host: Pick<AdventureHost, 'bus' | 'world'>, targets: TrainingTargets): TargetsView {
  const mat = gearMaterial('training_target_mat', scene, 0.48);
  const masters = new Map<TargetSpot['kind'], Mesh>(), axis = new Vector3();
  const from = targets.bodies[0]?.at ?? { x: 0, z: 0 };
  const shown = targets.bodies.map(({ spot, actor, at }, i) => {
    let mesh: AbstractMesh;
    const master = masters.get(spot.kind);
    if (master) mesh = master.createInstance(gearName(scene, `training_${spot.kind}_${i}`));
    else { const m = build(scene, spot.kind); m.material = mat; masters.set(spot.kind, m); mesh = m; }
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
