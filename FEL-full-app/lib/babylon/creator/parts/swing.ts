// BENDABLE PARTS (IMPROVE (2026-10-06), CREATOR-PLAN phase 4c): capes, tails and long hair that follow the body.
//
// WHAT. A part whose shape can swing (doc.SWING_SHAPES: cape strip, hair strand, tail segment) and whose `swing` is above
// 0 is not baked rigidly onto its bone. It is SKINNED to a short chain of SWING_SEGMENTS bones of its own: the chain's
// root rides the body bone it was placed on (re-attached every frame) and turns by the chain's swing angle, and while it
// swings each further link trails by a little of its angular speed, so a moving part curves against the motion and a
// resting one hangs straight. The swing angle is a damped SPRING towards where the chain would
// hang: gravity, minus the attach point's own acceleration (run forward and a cape streams back, stop and it swings
// through, jump and it lifts), measured relative to how it hung when the player placed it — so a tail placed pointing
// back stays pointing back at rest, while a cape placed hanging keeps hanging when the body leans. `swing` 0..1 sets how
// much of that it follows and how soft the spring is.
//
// CHEAP, AND NEVER ON THE GAMEPLAY PATH.
//   - One small skeleton per body for every bendable part on it, and one skinned mesh per finish (the same four part
//     materials renderParts owns), so a body's bendable parts add at most four draws however many there are.
//   - FIXED STEP: the spring advances in steps of 1/60 s (desktop) or 1/30 s (a phone: QualityTier `mobile`), at most 3
//     (desktop) or 1 (phone) per frame — a slow frame drops time rather than spiralling — so the motion is the same at any
//     frame rate. On a phone only the first SWING_MAX_CHAINS.mobile chains swing; the rest still ride the body, rigid.
//   - NO PER-FRAME ALLOCATION: the state is one Float32Array per body, every matrix and vector is a module scratch, and
//     the bone matrices are written in place (swing.test.ts measures the heap across thousands of steps).
//   - COSMETIC ONLY: the meshes are never pickable, never collide, are not in spawn.meshes, carry no physics, and nothing
//     here reads or writes a body bone. The chain's bones are its own (a separate Skeleton), not the body's.
//
// A FULLER VERSION would add: per-link verlet (a real wave travelling down a long cape instead of one shared angle),
// collision against capsules on the body (a cape that drapes over the back instead of swinging through the legs on a big
// lean), cloth sheets (a 2-D grid so a wide cape folds), twist, wind from the venue, a pose-aware rest (a cape that
// settles differently sitting down), and a per-mode LOD that freezes swing on far bodies.

import { Matrix, Mesh, Quaternion, Skeleton, Bone, Vector3, VertexData } from '@babylonjs/core';
import type { Material, Scene, TransformNode } from '@babylonjs/core';
import type { CreatorPart, Finish, PartShape } from '../../../creator/look/doc';
import type { Geo } from './geometry';

/** Links in a bendable part's chain. */
export const SWING_SEGMENTS = 4;
/** The swing turns the whole chain about its root; while it MOVES, each further link also trails by this many seconds
 *  of the swing's angular speed (so a moving cape curves against the motion and a resting one hangs straight). */
export const SWING_TRAIL = [0, 0.025, 0.035, 0.045] as const;
/** The most a link trails its parent (radians). */
export const SWING_MAX_TRAIL = 0.5;
/** Fixed-step rate (Hz) and the most steps one frame may take, by tier. */
export const SWING_HZ = { desktop: 60, mobile: 30 } as const;
export const SWING_MAX_STEPS = { desktop: 3, mobile: 1 } as const;
/** The most chains that swing on one body, by tier (the rest ride their bone, rigid). */
export const SWING_MAX_CHAINS = { desktop: 64, mobile: 6 } as const;
/** The furthest the chain bends from where it was placed (radians, each axis). */
export const SWING_MAX_ANGLE = (75 * Math.PI) / 180;
/** The largest acceleration the chain feels (m/s²): a respawn or a teleport is not a whip-crack. */
export const SWING_MAX_ACCEL = 30;
const GRAVITY = 9.81;

/** Which way each bendable shape runs from its root along its own y, and how long it is at scale 1 (shapes.ts). */
export const SWING_AXIS: Partial<Record<PartShape, { sign: 1 | -1; length: number }>> = {
  capeStrip: { sign: -1, length: 0.1 },
  strand: { sign: -1, length: 0.1 },
  tailSeg: { sign: 1, length: 0.1 },
};

// ── the pure spring (one chain's state: 12 floats) ───────────────────────────────────────────────────────────────────
//   [0,1] the swing as a rotation vector (x, z) in the chain's own space — the axis lies in its x–z plane, its length the angle
//   [2,3] its angular velocity
//   [4..6] the attach point's last world position, [7..9] its last velocity, [10] primed (0 until the first step)
export const CHAIN_FLOATS = 12;

/** Spring stiffness and damping for a `swing` amount: softer and freer as it goes up. */
export function springFor(swing: number): { k: number; c: number } {
  const s = Math.min(1, Math.max(0, swing));
  const k = 160 + (30 - 160) * s;
  return { k, c: 2 * 0.4 * Math.sqrt(k) };
}

/**
 * One fixed step of one chain's spring towards the target rotation vector (tx, tz). Semi-implicit Euler, clamped to
 * ±SWING_MAX_ANGLE per axis (a clamped axis loses its speed). Writes in place; allocates nothing.
 */
export function springStep(st: Float32Array, o: number, tx: number, tz: number, k: number, c: number, h: number): void {
  st[o + 2] += (k * (tx - st[o]) - c * st[o + 2]) * h;
  st[o + 3] += (k * (tz - st[o + 1]) - c * st[o + 3]) * h;
  st[o] += st[o + 2] * h;
  st[o + 1] += st[o + 3] * h;
  if (st[o] > SWING_MAX_ANGLE) { st[o] = SWING_MAX_ANGLE; st[o + 2] = 0; } else if (st[o] < -SWING_MAX_ANGLE) { st[o] = -SWING_MAX_ANGLE; st[o + 2] = 0; }
  if (st[o + 1] > SWING_MAX_ANGLE) { st[o + 1] = SWING_MAX_ANGLE; st[o + 3] = 0; } else if (st[o + 1] < -SWING_MAX_ANGLE) { st[o + 1] = -SWING_MAX_ANGLE; st[o + 3] = 0; }
}

/** KEEP-OUT (the outfit pass, 2026-12-26; owner's standing rule: "a sway in the renderer, no rig change"). An outfit's swinging piece
 *  (a coat tail, a sash end) hangs beside the hips or a leg; the spring alone lets it swing INTO them. A chain with an `out`
 *  direction (the horizontal way from its bone to where it is attached, in the chain's own space) may lean this far towards the
 *  body (radians) and no further: the leg and hip "collision" is this one half-plane per chain, a few multiplies, no shapes and
 *  no bones on the body. Only an outfit's pieces get one (ids `zo…`); a player's own cape swings as it always has. NEW, unseen. */
export const SWING_KEEP_OUT_ALLOW = 0.06;
/** The prefix of an outfit piece's id (lib/outfits/wear.ts OUTFIT_ID_PREFIX; repeated here so the part library imports nothing of it). */
export const SWING_KEEP_OUT_IDS = /^zo[a-z0-9]{4,6}$/;
/**
 * Hold one chain's swing out of the body. A rotation vector (rx, rz) moves the tip of the rest direction (0, sign, 0) by
 * (−sign·rz, sign·rx) in x–z; the part of that pointing against `out` is the lean towards the body. Past `allow` the excess is
 * taken off the angle, and any speed still going inwards is stopped. Writes in place; returns true when it had to act.
 */
export function keepOut(st: Float32Array, o: number, outX: number, outZ: number, sign: number, allow = SWING_KEEP_OUT_ALLOW): boolean {
  const gx = -sign * outZ, gz = sign * outX;          // d(inward) / d(rx, rz); unit length when `out` is
  const inward = st[o] * gx + st[o + 1] * gz;
  if (inward <= allow) return false;
  const e = inward - allow;
  st[o] -= e * gx; st[o + 1] -= e * gz;
  const vin = st[o + 2] * gx + st[o + 3] * gz;
  if (vin > 0) { st[o + 2] -= vin * gx; st[o + 3] -= vin * gz; }
  return true;
}

/**
 * The rotation vector (x, z) that turns the chain's rest direction (0, sign, 0) onto the unit direction `u` (its axis is
 * rest × u, in the x–z plane; its length the angle between them). Written to out[0], out[1].
 */
export function rotationTo(sign: number, ux: number, uy: number, uz: number, out: Float32Array | number[]): void {
  // rest × u with rest = (0, s, 0): (s·uz, 0, −s·ux)
  const ax = sign * uz, az = -sign * ux;
  const sinA = Math.hypot(ax, az), cosA = sign * uy;
  const ang = Math.atan2(sinA, cosA);
  if (sinA < 1e-9) { out[0] = cosA < 0 ? Math.PI : 0; out[1] = 0; return; }   // straight away: any axis in the plane
  out[0] = (ax / sinA) * ang; out[1] = (az / sinA) * ang;
}

/**
 * The rotation vector (x, z) that turns unit direction `a` onto unit direction `b` (its axis a × b, its length the angle
 * between them), keeping only the components in the chain's x–z plane (a twist about the chain's own axis does not
 * swing it). Written to out[0], out[1].
 */
export function rotationBetween(ax: number, ay: number, az: number, bx: number, by: number, bz: number, out: Float32Array | number[]): void {
  const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
  const s = Math.hypot(cx, cy, cz), c = ax * bx + ay * by + az * bz;
  if (s < 1e-9) { out[0] = c < 0 ? Math.PI : 0; out[1] = 0; return; }
  const ang = Math.atan2(s, c);
  out[0] = (cx / s) * ang; out[1] = (cz / s) * ang;
}

/** Fixed-step accumulator: how many steps of `h` to take for a frame of `dt`; the time left over goes to out[0]. */
export function stepsFor(acc: number, dt: number, h: number, maxSteps: number, out: Float64Array | number[]): number {
  let a = acc + Math.min(Math.max(dt, 0), 0.25);
  let steps = 0;
  while (a >= h - 1e-9 && steps < maxSteps) { a -= h; steps++; }
  if (steps === maxSteps && a >= h) a = 0;   // a long frame: drop the rest rather than catch up later
  out[0] = a;
  return steps;
}
const ACC = new Float64Array(1);

// ── the skinned geometry ─────────────────────────────────────────────────────────────────────────────────────────────

/** Skin weights for a bendable part's vertices (shape space): each vertex on the two links either side of it, by where
 *  it lies along the chain, so the part bends smoothly. 4 influences per vertex (Babylon's layout), two used. */
export function chainWeights(g: Geo, shape: PartShape, firstBone: number): { indices: number[]; weights: number[] } {
  const ax = SWING_AXIS[shape]!;
  const n = SWING_SEGMENTS, seg = ax.length / n;
  const indices: number[] = [], weights: number[] = [];
  for (let v = 0; v < g.positions.length / 3; v++) {
    const along = Math.min(ax.length, Math.max(0, ax.sign * g.positions[v * 3 + 1]));
    const f = Math.min(n - 1e-6, along / seg);
    const k = Math.floor(f), frac = f - k;
    // blend with the link before near this link's joint (the first link is all its own at the root)
    if (frac < 0.5 && k > 0) { indices.push(firstBone + k, firstBone + k - 1, 0, 0); weights.push(0.5 + frac, 0.5 - frac, 0, 0); }
    else { indices.push(firstBone + k, 0, 0, 0); weights.push(1, 0, 0, 0); }
  }
  return { indices, weights };
}

// ── the rig on a body ────────────────────────────────────────────────────────────────────────────────────────────────

export interface SwingChain {
  part: CreatorPart;
  mirrored: boolean;
  /** the chain's own frame → the body bone node's local space: the part's placement WITHOUT its scale (nodeMatrix of the
   *  part at scale 1), so the spring's angles and the links' turns are true angles; the scale is in the vertices */
  m: Matrix;
  node: TransformNode;
  /** the chain's bones in the swing skeleton: [root, link 1, …] */
  bones: Bone[];
  sign: 1 | -1;
  /** one link's length in shape space */
  seg: number;
  /** gravity's direction in the chain's own space as placed: the swing is measured from it, so at rest it hangs as placed */
  rest: Float32Array;
  k: number; c: number; swing: number;
  /** whether this chain simulates (the phone's cap) */
  live: boolean;
  /** the body it was placed lying on (lane/builder-bar): where the chain lay on it, in that bone's space, and the way off it. It never hangs further in than that. */
  on?: { node: TransformNode; m: Matrix; out: Vector3; hold: number };
  /** KEEP-OUT: the horizontal direction away from the body in the chain's own space (x, z), for an outfit's piece; absent = free */
  out?: [number, number];
}

export interface SwingRig {
  root: TransformNode;
  skeleton: Skeleton;
  chains: SwingChain[];
  state: Float32Array;
  tier: 'desktop' | 'mobile';
  acc: number;
  /** body bones the tops of hanging hair stay on (lane/builder-bar), each a bone of this skeleton carried along as it is */
  pins: { node: TransformNode; bone: Bone }[];
}

/** How a chain's own weights and its share on the body's bones (`pin`: one weight for each pin, a vertex at a time) become at most four. */
export function pinnedWeights(w: { indices: number[]; weights: number[] }, pin: readonly number[], firstPin: number, nPins: number): { indices: number[]; weights: number[] } {
  const indices: number[] = [], weights: number[] = [];
  for (let v = 0; v < w.indices.length / 4; v++) {
    const held: [number, number][] = []; let sum = 0;
    for (let i = 0; i < nPins; i++) { const x = pin[v * nPins + i] ?? 0; if (x > 1e-4) { held.push([firstPin + i, x]); sum += x; } }
    for (let j = 0; j < 4; j++) { const x = w.weights[v * 4 + j] * Math.max(0, 1 - sum); if (x > 1e-4) held.push([w.indices[v * 4 + j], x]); }
    held.sort((a, b) => b[1] - a[1]).splice(4);
    const all = held.reduce((q, h) => q + h[1], 0) || 1;
    for (let j = 0; j < 4; j++) { indices.push(held[j]?.[0] ?? 0); weights.push((held[j]?.[1] ?? 0) / all); }
  }
  return { indices, weights };
}

const rigs = new Map<Scene, Set<SwingRig>>();
const observed = new WeakSet<Scene>();

const tierOf = (scene: Scene): 'desktop' | 'mobile' => ((scene.metadata as { felTier?: string } | undefined)?.felTier === 'mobile' ? 'mobile' : 'desktop');

// scratch (no per-frame allocation)
const M1 = new Matrix(), M2 = new Matrix(), INV = new Matrix(), LOC = new Matrix();
const K1 = new Matrix(), OFF = new Vector3();
const Q = new Quaternion(), AXIS = new Vector3(), T = new Vector3(), ONE = new Vector3(1, 1, 1), P = new Vector3(), G = new Vector3();
const ROT = new Float32Array(2);
/** The furthest a chain is turned to stay off the body (radians). */
export const SWING_MAX_LIFT = 0.8;

/** Pure: the way out of the body for a chain placed by `m` (chain frame → bone node): from the bone's own axis to the attach point,
 *  flattened, in the chain's own space. Undefined when the piece sits on the axis (under 2 cm off it): nothing to keep out of. */
export function outwardOf(m: Matrix): [number, number] | undefined {
  const t = m.getTranslation();
  if (Math.hypot(t.x, t.z) < 0.02) return undefined;
  const v = Vector3.TransformNormal(new Vector3(t.x, 0, t.z), m.clone().invert());
  const l = Math.hypot(v.x, v.z);
  return l > 1e-6 ? [v.x / l, v.z / l] : undefined;
}

/** Build the swing rig for these chains on a body: a skeleton, and one skinned mesh per finish holding their geometry. */
export function buildSwingRig(
  root: TransformNode, items: { part: CreatorPart; mirrored: boolean; m: Matrix; node: TransformNode; restNode: Matrix; geo: Geo; colours: number[]; pin?: number[]; on?: { node: TransformNode; restNode: Matrix; out: readonly [number, number, number]; /** how much of that it takes (0–1) */ hold?: number } }[],
  // `m`: the placement at scale 1 (the chain's frame); the part's own scale is applied to its vertices here
  // `pins`: body bones a chain's vertices may stay on in part (item.pin), so hair that hangs leaves the head without a step
  material: (f: Finish) => Material, name: string, pins: readonly { node: TransformNode; restNode: Matrix }[] = [],
): { rig: SwingRig; meshes: Map<Finish, Mesh> } {
  const scene = root.getScene();
  const tier = tierOf(scene);
  const skeleton = new Skeleton(`${name}_skel`, `${name}_skel`, scene);
  const chains: SwingChain[] = [];
  const held = pins.map((q, i) => ({ node: q.node, bone: new Bone(`${name}_p${i}`, skeleton, null, q.restNode.clone()) }));
  const perFinish = new Map<Finish, { geo: Geo; colours: number[]; idx: number[]; wts: number[] }>();
  items.forEach((it, ci) => {
    const ax = SWING_AXIS[it.part.shape]!;
    const [sx, sy, sz] = it.part.scale;
    const seg = (ax.length * sy) / SWING_SEGMENTS;   // a link's length in the chain's (unscaled) frame
    // the root's rest: shape space → the bone node at rest (root space)
    const attach = it.m.multiply(it.restNode);
    const bones: Bone[] = [];
    bones.push(new Bone(`${name}_c${ci}_0`, skeleton, null, attach.clone()));
    for (let k = 1; k < SWING_SEGMENTS; k++) bones.push(new Bone(`${name}_c${ci}_${k}`, skeleton, bones[k - 1], Matrix.Translation(0, ax.sign * seg, 0)));
    const swing = it.part.swing ?? 0;
    const { k, c } = springFor(swing);
    chains.push({
      part: it.part, mirrored: it.mirrored, m: it.m.clone(), node: it.node, bones, sign: ax.sign, seg, rest: new Float32Array(3), k, c, swing,
      live: ci < SWING_MAX_CHAINS[tier],
      ...(it.on ? { on: { hold: it.on.hold ?? 1, node: it.on.node, m: attach.multiply(it.on.restNode.clone().invert()), out: Vector3.TransformNormal(new Vector3(it.on.out[0], it.on.out[1], it.on.out[2]), it.on.restNode.clone().invert()) } } : {}),
      out: SWING_KEEP_OUT_IDS.test(it.part.id) ? outwardOf(it.m) : undefined,
    });
    let f = perFinish.get(it.part.finish);
    if (!f) { f = { geo: { positions: [], normals: [], indices: [] }, colours: [], idx: [], wts: [] }; perFinish.set(it.part.finish, f); }
    // vertices go in at rest in the mesh's (root's) space; their weights come from where they lie along the chain
    let w = chainWeights(it.geo, it.part.shape, bones[0].getIndex());
    if (it.pin && held.length) w = pinnedWeights(w, it.pin, held[0].bone.getIndex(), held.length);
    const base = f.geo.positions.length / 3;
    const p = new Vector3(), n = new Vector3();
    const nm = attach.clone().invert().transpose();
    for (let v = 0; v < it.geo.positions.length / 3; v++) {
      p.set(it.geo.positions[v * 3] * sx, it.geo.positions[v * 3 + 1] * sy, it.geo.positions[v * 3 + 2] * sz);
      Vector3.TransformCoordinatesToRef(p, attach, p);
      f.geo.positions.push(p.x, p.y, p.z);
      // a squash bends normals by the inverse scale
      n.set(it.geo.normals[v * 3] / sx, it.geo.normals[v * 3 + 1] / sy, it.geo.normals[v * 3 + 2] / sz);
      Vector3.TransformNormalToRef(n, nm, n);
      n.normalize();
      f.geo.normals.push(n.x, n.y, n.z);
    }
    const flip = attach.determinant() < 0;
    for (let t = 0; t + 2 < it.geo.indices.length; t += 3) {
      const a = it.geo.indices[t] + base, b = it.geo.indices[t + 1] + base, cc = it.geo.indices[t + 2] + base;
      if (flip) f.geo.indices.push(a, cc, b); else f.geo.indices.push(a, b, cc);
    }
    for (const x of it.colours) f.colours.push(x);
    for (const x of w.indices) f.idx.push(x);
    for (const x of w.weights) f.wts.push(x);
  });
  const meshes = new Map<Finish, Mesh>();
  for (const [finish, f] of perFinish) {
    const mesh = new Mesh(`${name}_${finish}`, scene);
    const vd = new VertexData();
    vd.positions = Float32Array.from(f.geo.positions); vd.normals = Float32Array.from(f.geo.normals); vd.indices = Uint32Array.from(f.geo.indices);
    vd.colors = Float32Array.from(f.colours);
    vd.matricesIndices = Float32Array.from(f.idx); vd.matricesWeights = Float32Array.from(f.wts);
    vd.applyToMesh(mesh, false);
    mesh.parent = root;
    mesh.skeleton = skeleton;
    mesh.numBoneInfluencers = held.length ? 4 : 2;
    mesh.material = material(finish);
    mesh.isPickable = false;
    mesh.checkCollisions = false;
    mesh.receiveShadows = false;
    mesh.doNotSerialize = true;
    mesh.metadata = { felCreatorPart: true, felSwing: true };
    // the chain swings within ~a link's reach of where it was baked: widen the bounds so it is never culled mid-swing
    mesh.refreshBoundingInfo();
    const bb = mesh.getBoundingInfo();
    const pad = 0.25;
    mesh.getBoundingInfo().reConstruct(bb.minimum.subtract(new Vector3(pad, pad, pad)), bb.maximum.add(new Vector3(pad, pad, pad)));
    meshes.set(finish, mesh);
  }
  const rig: SwingRig = { root, skeleton, chains, state: new Float32Array(chains.length * CHAIN_FLOATS), tier, acc: 0, pins: held };
  // each chain's rest swing: how gravity sits in its own space as placed (so at rest it hangs exactly as placed)
  root.computeWorldMatrix(true);
  for (const ch of chains) { gravityIn(ch, root, G); ch.rest[0] = G.x; ch.rest[1] = G.y; ch.rest[2] = G.z; }
  let set = rigs.get(scene);
  if (!set) { set = new Set(); rigs.set(scene, set); }
  set.add(rig);
  observe(scene);
  attachChains(rig);
  return { rig, meshes };
}

/** Gravity's direction (unit) in a chain's own space, now. */
function gravityIn(ch: SwingChain, root: TransformNode, out: Vector3): Vector3 {
  ch.m.multiplyToRef(ch.node.getWorldMatrix(), M1);   // shape space → world
  M1.invertToRef(INV);
  out.set(0, -1, 0);
  Vector3.TransformNormalToRef(out, INV, out);
  return out.normalize();
}

/**
 * How far a chain has to turn (radians, about the axis that takes it straight off the body) so that its end hangs no further into the body than where it was placed on it.
 * `chain` takes the chain's own space to the world, now; `rx`, `rz` its swing. The way off the body, in the chain's own x and z, goes to ROT.
 */
function liftOff(ch: SwingChain, on: NonNullable<SwingChain['on']>, chain: Matrix, rx: number, rz: number): number {
  chain.invertToRef(INV);
  on.node.getWorldMatrix().multiplyToRef(INV, K1);
  Vector3.TransformNormalToRef(on.out, K1, OFF);
  const flat = Math.hypot(OFF.x, OFF.z);
  if (flat < 0.3 * OFF.length() || flat < 1e-6) return 0;   // (it hangs along the way off: nothing to turn)
  const nx = OFF.x / flat, nz = OFF.z / flat, down = ch.sign * OFF.y, full = Math.hypot(flat, down), lean = Math.atan2(down, flat), long = ch.seg * SWING_SEGMENTS, a = Math.hypot(rx, rz), q = a > 1e-6 ? Math.sin(a) / a : 1;
  const now = Math.asin(Math.max(-1, Math.min(1, ch.sign * (rx * nz - rz * nx) * q)));   // the angle it hangs off its own line now
  on.m.multiplyToRef(K1, K1);
  T.set(0, ch.sign * long, 0);
  Vector3.TransformCoordinatesToRef(T, K1, T);                // where its end lay on the body
  const need = Math.asin(Math.max(-1, Math.min(1, (T.x * OFF.x + T.y * OFF.y + T.z * OFF.z) / (long * full)))) - lean - now;
  ROT[0] = nx; ROT[1] = nz;
  return Math.max(0, Math.min(SWING_MAX_LIFT, need)) * on.hold;
}

const FRESH = new Set<TransformNode>();
function fresh(n: TransformNode, root: TransformNode): void {
  if (FRESH.has(n)) return;
  if (n !== root && n.parent) fresh(n.parent as TransformNode, root);
  FRESH.add(n);
  n.computeWorldMatrix(true);
}
/** The world places of the joints a rig hangs on, from the body down, as they are posed now (a joint asked for earlier in the same frame answers with its old place). */
function freshen(rig: SwingRig): void {
  FRESH.clear();
  fresh(rig.root, rig.root);
  for (const q of rig.pins) if (!q.node.isDisposed()) fresh(q.node, rig.root);
  for (const ch of rig.chains) if (!ch.node.isDisposed()) { fresh(ch.node, rig.root); if (ch.on) fresh(ch.on.node, rig.root); }
  FRESH.clear();
}

/** Re-attach every chain's root to its body bone (every frame; cheap) and write each link's bend. */
function attachChains(rig: SwingRig): void {
  rig.root.getWorldMatrix().invertToRef(M2);   // world → the mesh's (root's) space
  for (const q of rig.pins) { q.node.getWorldMatrix().multiplyToRef(M2, q.bone.getLocalMatrix()); q.bone.markAsDirty(); }
  for (let i = 0; i < rig.chains.length; i++) {
    const ch = rig.chains[i];
    const o = i * CHAIN_FLOATS;
    ch.m.multiplyToRef(ch.node.getWorldMatrix(), M1);
    let lx = 0, lz = 0;
    if (ch.on) { const t = liftOff(ch, ch.on, M1, rig.state[o], rig.state[o + 1]); if (t > 0) { lx = ch.sign * ROT[1] * t; lz = -ch.sign * ROT[0] * t; } }
    M1.multiplyToRef(M2, M1);                 // shape space → mesh space, now
    for (let k = 0; k < ch.bones.length; k++) {
      // the root turns by the swing; each further link trails by a little of its angular speed, about its own joint
      let rx: number, rz: number;
      if (k === 0) { rx = rig.state[o] + lx; rz = rig.state[o + 1] + lz; }
      else {
        rx = -rig.state[o + 2] * SWING_TRAIL[k]; rz = -rig.state[o + 3] * SWING_TRAIL[k];
        const t = Math.hypot(rx, rz);
        if (t > SWING_MAX_TRAIL) { rx *= SWING_MAX_TRAIL / t; rz *= SWING_MAX_TRAIL / t; }
      }
      const ang = Math.hypot(rx, rz);
      if (ang > 1e-6) { AXIS.set(rx / ang, 0, rz / ang); Quaternion.RotationAxisToRef(AXIS, ang, Q); } else Q.set(0, 0, 0, 1);
      T.set(0, k === 0 ? 0 : ch.sign * ch.seg, 0);
      Matrix.ComposeToRef(ONE, Q, T, LOC);
      if (k === 0) LOC.multiplyToRef(M1, ch.bones[0].getLocalMatrix());
      else ch.bones[k].getLocalMatrix().copyFrom(LOC);
      ch.bones[k].markAsDirty();
    }
  }
}

/** Advance a rig by a frame of `dt` seconds (the scene observer calls it; tests call it directly). */
export function stepSwing(rig: SwingRig, dt: number): number {
  const h = 1 / SWING_HZ[rig.tier];
  const steps = stepsFor(rig.acc, dt, h, SWING_MAX_STEPS[rig.tier], ACC);
  rig.acc = ACC[0];
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < rig.chains.length; i++) {
      const ch = rig.chains[i];
      if (!ch.live || ch.node.isDisposed()) continue;
      const o = i * CHAIN_FLOATS, st = rig.state;
      // the attach point's acceleration (world), from its last two positions
      ch.m.multiplyToRef(ch.node.getWorldMatrix(), M1);
      M1.getTranslationToRef(P);
      let ax = 0, ay = 0, az = 0;
      if (st[o + 10] >= 1) {
        const vx = (P.x - st[o + 4]) / h, vy = (P.y - st[o + 5]) / h, vz = (P.z - st[o + 6]) / h;
        if (st[o + 10] >= 2) { ax = (vx - st[o + 7]) / h; ay = (vy - st[o + 8]) / h; az = (vz - st[o + 9]) / h; }
        const a = Math.hypot(ax, ay, az);
        if (a > SWING_MAX_ACCEL) { const k = SWING_MAX_ACCEL / a; ax *= k; ay *= k; az *= k; }
        st[o + 7] = vx; st[o + 8] = vy; st[o + 9] = vz;
        st[o + 10] = 2;
      } else st[o + 10] = 1;
      st[o + 4] = P.x; st[o + 5] = P.y; st[o + 6] = P.z;
      // where it would hang: gravity minus the attach point's acceleration, in the chain's own space
      M1.invertToRef(INV);
      G.set(-ax, -GRAVITY - ay, -az);
      Vector3.TransformNormalToRef(G, INV, G);
      const len = G.length();
      if (len < 1e-6) continue;
      G.scaleInPlace(1 / len);
      // the turn from how gravity sat as placed to where it pulls now, and only `swing` of it
      rotationBetween(ch.rest[0], ch.rest[1], ch.rest[2], G.x, G.y, G.z, ROT);
      springStep(st, o, ROT[0] * ch.swing, ROT[1] * ch.swing, ch.k, ch.c, h);
      if (ch.out) keepOut(st, o, ch.out[0], ch.out[1], ch.sign);
    }
  }
  attachChains(rig);
  return steps;
}

function observe(scene: Scene): void {
  if (observed.has(scene)) return;
  observed.add(scene);
  const obs = scene.onBeforeRenderObservable.add(() => {
    const set = rigs.get(scene);
    if (!set?.size) return;
    const dt = scene.getEngine().getDeltaTime() / 1000;
    for (const rig of set) stepSwing(rig, dt);
  });
  // A pose may still be written after that step (whoever asked for the frame later), and the hair then hung where the head had been: it stood off the scalp
  // (seen in the 1v1, lane/builder-bar 2026-12-26). So the roots are put on the body once more when nothing writes any longer, just before the frame is drawn.
  const last = scene.onBeforeActiveMeshesEvaluationObservable.add(() => { const set = rigs.get(scene); if (set?.size) for (const rig of set) { freshen(rig); attachChains(rig); } });
  scene.onDisposeObservable.addOnce(() => { scene.onBeforeRenderObservable.remove(obs); scene.onBeforeActiveMeshesEvaluationObservable.remove(last); rigs.delete(scene); observed.delete(scene); });
}

/** Take a rig down: its meshes are the caller's (renderParts disposes them); the skeleton and the per-frame entry go. */
export function disposeSwingRig(rig: SwingRig): void {
  rigs.get(rig.root.getScene())?.delete(rig);
  try { rig.skeleton.dispose(); } catch { /* gone with the scene */ }
}

/** The functions that run every frame (swing.test.ts checks their source allocates nothing). */
export const SWING_FRAME_PATH: readonly ((...a: never[]) => unknown)[] = [stepSwing, attachChains, liftOff, springStep, rotationBetween, stepsFor, keepOut];

/** How many rigs a scene is stepping (tests). */
export const swingRigCount = (scene: Scene): number => rigs.get(scene)?.size ?? 0;
