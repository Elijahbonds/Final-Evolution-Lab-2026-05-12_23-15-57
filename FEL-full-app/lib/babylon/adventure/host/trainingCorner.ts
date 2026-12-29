/**
 * The training corner round the targets (lane/open-fire; `world.showMoves`, 0 = none of it): a mat under each target, a bench with
 * somebody's gloves, towel, bottle and kit bag on it (ONE vertex-painted mesh, one draw), and two people who stopped to watch. The people
 * are the shipped crowd's own bodies (visual/crowd), well back from every target, and nothing can reach them: they are no actors in the
 * host. A heavy hit gets a small cheer. They are built when you come near and let go when you are far.
 */
import type { Scene } from '@babylonjs/core';
import { mountCrowd, type CrowdHandle } from '../../visual/crowd/crowdStands';
import type { Seat } from '../../visual/crowd/crowdLayout';
import type { AdventureHost } from './AdventureHost';
import { Gear, dim, gearMaterial, gearName, lin, type Rgb } from './gearGeo';
import { BENCH, FRAME, TARGET_SPOTS, TRAINING_CORNERS, type TargetPlace } from './targets';

/** Metres: the people come at `near` and go at `far`; a hit of this much damage gets the cheer, this many seconds apart. [TUNE] new */
export const WATCH = { near: 45, far: 75, cheerFrom: 25, cheerEvery: 5, strength: 0.5 } as const;
const MAT_HALF = 1.3;

function buildGear(place: TargetPlace, groundY: (x: number, z: number) => number, origin: { x: number; y: number; z: number }): Gear {
  const g = new Gear(), tile = [lin('#2B3440'), lin('#323D4B')], edge = lin('#C98A2B'), { bench: b } = TRAINING_CORNERS[place];
  for (const s of TARGET_SPOTS[place]) {
    // two tones of tile, a taped edge, and the dark a heavy foot leaves round itself
    g.mat(MAT_HALF, 0.035, 26, (x, z) => {
      const m = Math.max(Math.abs(x), Math.abs(z)), c: Rgb = m > MAT_HALF - 0.12 ? edge : tile[(Math.floor((x + MAT_HALF) / 0.65) + Math.floor((z + MAT_HALF) / 0.65)) & 1];
      return dim(c, 0.35 + 0.65 * Math.min(1, Math.max(0, (Math.hypot(x, z) - 0.36) / 0.4)));
    }, [s.x - origin.x, groundY(s.x, s.z) - origin.y, s.z - origin.z], (x, z) => groundY(s.x + x, s.z + z) - groundY(s.x, s.z));   // it lies on the sand's own slope
  }
  const by = groundY(b.x, b.z) - origin.y, c = Math.cos(b.yaw), sn = Math.sin(b.yaw);
  const at = (x: number, y: number, z: number): [number, number, number] => [b.x - origin.x + x * c + z * sn, by + y, b.z - origin.z - x * sn + z * c];
  const wood = lin('#A8794A'), steel = lin('#3A3F46'), H = BENCH.high, yaw = b.yaw;
  for (const z of [-0.12, 0, 0.12]) g.box([BENCH.long, 0.04, 0.105], z === 0 ? wood : dim(wood, 0.86), { at: at(0, H - 0.02, z), yaw });
  for (const x of [-0.65, 0.65]) { g.box([0.05, H - 0.04, 0.05], steel, { at: at(x, (H - 0.04) / 2, -0.12), yaw }); g.box([0.05, H - 0.04, 0.05], steel, { at: at(x, (H - 0.04) / 2, 0.12), yaw }); g.box([0.05, 0.04, 0.3], steel, { at: at(x, H - 0.06, 0), yaw }); }
  // a towel over the end, a bottle, a pair of gloves, a kit bag on the ground
  const towel = lin('#D9E4E8'), stripe = lin('#2F7F96');
  g.box([0.3, 0.018, 0.4], towel, { at: at(-0.62, H + 0.009, 0), yaw }); g.box([0.3, 0.26, 0.016], towel, { at: at(-0.62, H - 0.12, 0.2), yaw }); g.box([0.302, 0.035, 0.018], stripe, { at: at(-0.62, H - 0.2, 0.2), yaw });
  const blue = lin('#2C7FB8'), cap = lin('#E9E4DA');
  g.turn([{ y: 0, x: 0, c: blue }, { y: 0, x: 0.036, c: blue }, { y: 0.15, x: 0.037, c: blue }, { y: 0.175, x: 0.03, c: blue }, { y: 0.18, x: 0.022, c: cap }, { y: 0.215, x: 0.02, c: cap }, { y: 0.217, x: 0, c: cap }], { seg: 16, at: at(-0.28, H, 0.05) });
  const glove = lin('#A8202A'), cuff = lin('#E9E4DA');
  [[0.16, 0.02, 0.5], [0.4, -0.03, -0.6]].forEach(([x, z, turn]) => {
    g.turn([{ y: -0.15, x: 0, c: cuff }, { y: -0.15, x: 0.048, c: cuff }, { y: -0.06, x: 0.046, c: cuff }, { y: -0.055, x: 0.05, c: glove }, { y: 0, x: 0.066, c: glove }, { y: 0.07, x: 0.074, c: glove }, { y: 0.12, x: 0.062, c: glove }, { y: 0.15, x: 0.034, c: glove }, { y: 0.158, x: 0, c: glove }], { seg: 18, at: at(x, H + 0.068, z), tip: Math.PI / 2, yaw: yaw + turn });
    g.turn([{ y: -0.05, x: 0, c: glove }, { y: -0.04, x: 0.022, c: glove }, { y: 0.03, x: 0.026, c: glove }, { y: 0.06, x: 0, c: glove }], { seg: 12, at: at(x + 0.07 * Math.cos(turn), H + 0.075, z - 0.07 * Math.sin(turn)), tip: Math.PI / 2, yaw: yaw + turn + 0.3 });
  });
  // a steel frame over the bench, with a bar and a pair of rings; three kettlebells at its foot
  const F = FRAME, post = lin('#C98A2B'), bar = lin('#4A525C');
  for (const x of [-F.half, F.half]) {
    for (const z of [-F.deep / 2, F.deep / 2]) { g.box([0.07, F.high, 0.07], post, { at: at(x, F.high / 2, z), yaw }); g.box([0.2, 0.02, 0.2], bar, { at: at(x, 0.01, z), yaw }); }
    g.box([0.06, 0.06, F.deep], bar, { at: at(x, F.high - 0.05, 0), yaw }); g.box([0.05, 0.05, F.deep], bar, { at: at(x, 1.1, 0), yaw });
  }
  for (const z of [-F.deep / 2, F.deep / 2]) g.turn([{ y: -F.half, x: 0.026, c: bar }, { y: F.half, x: 0.026, c: bar }], { seg: 10, at: at(0, F.high - 0.05, z), tip: Math.PI / 2, yaw: yaw + Math.PI / 2 });
  for (const x of [0.75, 1.2]) {
    g.box([0.03, 0.62, 0.008], bar, { at: at(x, F.high - 0.37, F.deep / 2), yaw });
    const ring: number[] = [...Array(20).keys()].map((i) => (i / 20) * Math.PI * 2);
    for (const a of ring) g.box([0.028, 0.034, 0.028], dim(wood, 1.3), { at: at(x + Math.cos(a) * 0.1, F.high - 0.78 + Math.sin(a) * 0.1, F.deep / 2), yaw });
  }
  [[-1.25, 0.1, 0.1], [-1.5, 0.32, 0.12], [-1.1, 0.42, 0.085]].forEach(([x, z, r], i) => {
    const kc = [lin('#A8202A'), lin('#2C7FB8'), lin('#3F8F5B')][i], ko = [0, 0.35, 0.75, 0.95, 0.75, 0.3].map((k, q) => ({ y: [0, 0, 0.35, 1, 1.6, 1.85][q] * r, x: k * r, c: q === 3 ? kc : dim(bar, 0.6) }));
    g.turn(ko, { seg: 18, at: at(x, 0, z) });
    for (let q = 0; q <= 10; q++) { const a = (q / 10) * Math.PI; g.box([0.03, 0.03, 0.03], dim(bar, 0.8), { at: at(x + Math.cos(a) * r * 0.62, r * 1.7 + Math.sin(a) * r * 0.75, z), yaw: yaw }); }
  });
  const kit = lin('#22303F'), strap = lin('#C98A2B');
  const round = (y: number): number => 0.145 * (1 - Math.max(0, Math.abs(y) - 0.2) * 2.2);
  g.turn([-0.27, -0.268, -0.24, -0.2, -0.14, -0.125, -0.085, -0.07, 0, 0.07, 0.085, 0.125, 0.14, 0.2, 0.24, 0.268, 0.27].map((y) => ({ y, x: Math.abs(y) === 0.27 ? 0 : round(y), c: Math.abs(Math.abs(y) - 0.105) < 0.021 ? strap : kit })), { seg: 22, at: at(0.55, 0.14, 0.42), tip: Math.PI / 2, yaw: yaw + Math.PI / 2 + 0.2 });
  return g;
}

/** The two people, as the crowd takes them: on their feet, turned to the bag, two different bodies. */
export function watcherSeats(place: TargetPlace, groundY: (x: number, z: number) => number): Seat[] {
  const bag = TARGET_SPOTS[place][0];
  return TRAINING_CORNERS[place].watchers.map((w, i) => ({
    stand: `training_${i}`, pos: [w.x, groundY(w.x, w.z), w.z], yaw: Math.atan2(bag.x - w.x, bag.z - w.z) + (i ? 0.16 : -0.12), posture: 'standing', row: 0, along: i, body: i, phase: 0.2 + i * 0.45, dist: 0,
  }));
}

export interface TrainingCornerView { sync(dt: number): void; people(): CrowdHandle | null; dispose(): void }

export function mountTrainingCorner(scene: Scene, host: Pick<AdventureHost, 'bus' | 'player' | 'playerId'>, place: TargetPlace, ground: (x: number, z: number) => number | null): TrainingCornerView {
  const y = (x: number, z: number): number => ground(x, z) ?? 0, bag = TARGET_SPOTS[place][0], at = { x: bag.x, y: y(bag.x, bag.z), z: bag.z };
  const mesh = buildGear(place, y, at).mesh(gearName(scene, 'show_gear'), scene), mat = gearMaterial('show_gear_mat', scene, 0.8);
  mesh.material = mat; mesh.position.set(at.x, at.y, at.z); mesh.freezeWorldMatrix();
  let crowd: CrowdHandle | null = null, wait = 0;
  const off = host.bus.on('damage', (e) => {
    if (!crowd || wait > 0 || e.sourceId !== host.playerId || e.outcome !== 'hit' || e.amount < WATCH.cheerFrom || !e.targetId.startsWith('target.')) return;
    wait = WATCH.cheerEvery; crowd.react('make', WATCH.strength);
  });
  return {
    sync(dt) {
      wait = Math.max(0, wait - dt);
      const p = host.player.pos, d = Math.hypot(p.x - at.x, p.z - at.z);
      if (crowd && d > WATCH.far) { crowd.dispose(); crowd = null; }
      else if (!crowd && d < WATCH.near) {
        const seats = watcherSeats(place, y);
        // real bodies on a phone too (its own crowd tier is flat cards): two bodies, two draws, as the 1v1 court's watchers there
        crowd = mountCrowd(scene, { stands: [], focus: [at.x, at.y + 1, at.z], camera: { at: [at.x, 0, at.z], into: [0, 1], margin: -1e4 }, eye: [at.x, at.y + 1.7, at.z] }, { tier: 'desktop', seed: 23, seats, shareVat: true, bodies: seats.length });
      }
    },
    people: () => crowd,
    dispose() { off(); crowd?.dispose(); crowd = null; mesh.dispose(); mat.dispose(); },
  };
}
