// THE TAILORED SKIRT'S SWING: THE BONES (2026-12-26, docs/OUTFITS.md §9 "Swing"). The Babylon half of skirtSwing.ts.
//
// CONTAINED (owner's decision card, 2026-12-26). The swing bones belong to the OUTFIT. They live in a skeleton made here, private to
// the one tailored mesh: its first matrices are the body's own, COPIED each frame from the body's skeleton (read, never written),
// and after them come the outfit's swing bones, placed by the solver. The body's skeleton gains no bone, nothing is written to a
// body bone, and no animation or physics code is changed: take the outfit off and nothing of this is left.
// WHAT IT READS from the body, each frame: the skin matrices of the bones the file names (the hips for the pins, the legs and hips
// for the capsules) and the body mesh's world matrix.
// COST. Nothing when no tailored outfit with a swing is worn (nothing is built, no observer is added: the work runs from the private
// skeleton's own `prepare`, which the engine calls only while the tailored mesh is drawn). Worn: one solver step set and one
// matrix per swing bone a frame; measured figures are in docs/OUTFITS.md §9.
import { Bone, Matrix, Skeleton, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import { createSwing, stepSwing, turnBetween, SWING_FEEL, type SwingFeel, type SwingSim } from './skirtSwing';

/** What a file says about its swing (extras.felOutfit.swing): rest space, metres. */
export interface TailoredSwingDef {
  /** links per chain: swing bone = chain × links + link */
  links: number;
  chains: { panel: string; bone: string; anchor: number[]; points: number[][] }[];
  capsules: { bone: string; a: number[]; b: number[]; r: number }[];
}
export interface TailoredSwing {
  skeleton: Skeleton; sim: SwingSim;
  /** the first swing bone's slot in the private skeleton (the body's bones come before it) */
  first: number;
  /** capsule radii ×: thighs, shins (the Creator's bulk) */
  girth: { thigh: number; shin: number };
  feel: SwingFeel;
  /** frames advanced, and the ms the last one took (the solver and the matrices) */
  frames: number; lastMs: number;
  dispose(): void;
}

/** A file's swing data is usable: every chain has `links` points and every bone it names is on this body. Pure. */
export function swingDefOk(def: TailoredSwingDef | null | undefined, has: (bone: string) => boolean): def is TailoredSwingDef {
  if (!def || !(def.links >= 1) || !def.chains?.length) return false;
  if (def.chains.some((c) => c.points?.length !== def.links || c.anchor?.length !== 3 || !has(c.bone) || c.points.some((p) => p.length !== 3))) return false;
  return (def.capsules ?? []).every((c) => has(c.bone) && c.a?.length === 3 && c.b?.length === 3 && c.r > 0);
}

const M1 = new Matrix(), M2 = new Matrix(), M3 = new Matrix(), MH = new Matrix(), WI = new Matrix(), V = new Vector3(), R9 = new Float32Array(9);

/**
 * The private skeleton for one tailored mesh on `body`. `slot(bone)` is the bone's place in the body's skin matrices; `local` takes
 * rest space (metres) to the body's vertex space. Null when the file's swing cannot be used on this body.
 */
export function buildTailoredSwing(scene: Scene, body: Mesh, def: TailoredSwingDef, local: { scale: number; offset: readonly number[] }, slot: (bone: string) => number | undefined): TailoredSwing | null {
  const bodySk = body.skeleton;
  if (!bodySk || !swingDefOk(def, (b) => slot(b) !== undefined)) return null;
  const nBody = bodySk.bones.length, sim = createSwing(def.chains, def.capsules.length), n = sim.n, nc = def.capsules.length;
  const toLocal = (p: readonly number[], out: Float32Array, o: number): void => { for (let c = 0; c < 3; c++) out[o + c] = (p[c] - local.offset[c]) / local.scale; };
  // rest, in the body's vertex space: pins, points, capsule ends; and which body bone carries each
  const pinL = new Float32Array(sim.chains * 3), ptL = new Float32Array(n * 3), capL = new Float32Array(nc * 6);
  const chainSlot = new Int32Array(sim.chains), capSlot = new Int32Array(nc), capKind = new Uint8Array(nc);
  let i = 0;
  def.chains.forEach((c, ci) => { toLocal(c.anchor, pinL, ci * 3); chainSlot[ci] = slot(c.bone)!; for (const p of c.points) { toLocal(p, ptL, i * 3); i++; } });
  def.capsules.forEach((c, k) => { toLocal(c.a, capL, k * 6); toLocal(c.b, capL, k * 6 + 3); capSlot[k] = slot(c.bone)!; capKind[k] = /UpLeg$/.test(c.bone) ? 1 : /Leg$/.test(c.bone) ? 2 : 0; });
  const pins = new Float32Array(sim.chains * 3), shape = new Float32Array(n * 3), caps = new Float32Array(nc * 7);

  const sk = new Skeleton(`tailoredSwing_${body.name}`, `tailoredSwing_${body.uniqueId}`, scene);
  for (let b = 0; b < nBody + n; b++) new Bone(b < nBody ? `body${b}` : `swing${b - nBody}`, sk, null, Matrix.Identity());
  const rig: TailoredSwing = { skeleton: sk, sim, first: nBody, girth: { thigh: 1, shin: 1 }, feel: SWING_FEEL, frames: 0, lastMs: 0, dispose: () => { try { sk.dispose(); } catch { /* gone with the scene */ } } };
  let lastFrame = -1;

  /** A rest point (body vertex space) carried by a body bone's skin matrix, then the mesh: world. */
  let held = -1;                                                // (the bone whose carry MH holds: the chains all ride the hips, so it is built once a frame)
  const carry = (src: Float32Array, at: number, world: Matrix, L: Float32Array, o: number, out: Float32Array, p: number): void => {
    if (at !== held) { Matrix.FromArrayToRef(src, at * 16, M1); M1.multiplyToRef(world, MH); held = at; }
    Vector3.TransformCoordinatesFromFloatsToRef(L[o], L[o + 1], L[o + 2], MH, V); out[p] = V.x; out[p + 1] = V.y; out[p + 2] = V.z;
  };
  const write = (target: Float32Array): void => {
    bodySk.prepare();                                           // (its own once-a-frame guard: no second pass)
    const src = bodySk.getTransformMatrices(body) as Float32Array;
    target.set(src.subarray(0, nBody * 16));
    const world = body.getWorldMatrix(), frame = scene.getFrameId();
    const t0 = frame !== lastFrame ? performance.now() : 0;
    held = -1;
    for (let c = 0; c < sim.chains; c++) carry(src, chainSlot[c], world, pinL, c * 3, pins, c * 3);
    for (let p = 0; p < n; p++) carry(src, chainSlot[sim.chainOf[p]], world, ptL, p * 3, shape, p * 3);
    // metres per world unit, read off the hips' own carry (a body drawn larger swings as the same cloth)
    Matrix.FromArrayToRef(src, chainSlot[0] * 16, M1); M1.multiplyToRef(world, M2);
    Vector3.TransformNormalFromFloatsToRef(0, 1 / local.scale, 0, M2, V); const unit = V.length() || 1;
    held = -1;
    if (frame !== lastFrame) {
      for (let k = 0; k < nc; k++) {
        carry(src, capSlot[k], world, capL, k * 6, caps, k * 7); carry(src, capSlot[k], world, capL, k * 6 + 3, caps, k * 7 + 3);
        caps[k * 7 + 6] = def.capsules[k].r * unit * (capKind[k] === 1 ? rig.girth.thigh : capKind[k] === 2 ? rig.girth.shin : 1);
      }
      if (frame - lastFrame > 4) sim.primed = false;            // it was not drawn for a while: start from rest, not from where it was
      stepSwing(sim, scene.getEngine().getDeltaTime() / 1000, pins, shape, caps, rig.feel, unit);
      lastFrame = frame; rig.frames++;
    }
    // each swing bone: what the hips do to the cloth, then the turn from the link's tailored direction to where the link is now
    world.invertToRef(WI);
    const pos = sim.pos;
    for (let p = 0; p < n; p++) {
      const q = sim.parent[p], c = sim.chainOf[p] * 3, o = p * 3;
      const sx = q < 0 ? pins[c] : shape[q * 3], sy = q < 0 ? pins[c + 1] : shape[q * 3 + 1], sz = q < 0 ? pins[c + 2] : shape[q * 3 + 2];
      const ax = q < 0 ? pins[c] : pos[q * 3], ay = q < 0 ? pins[c + 1] : pos[q * 3 + 1], az = q < 0 ? pins[c + 2] : pos[q * 3 + 2];
      turnBetween(shape[o] - sx, shape[o + 1] - sy, shape[o + 2] - sz, pos[o] - ax, pos[o + 1] - ay, pos[o + 2] - az, R9);
      // K: v → (v − s)·R + a
      Matrix.FromValuesToRef(R9[0], R9[1], R9[2], 0, R9[3], R9[4], R9[5], 0, R9[6], R9[7], R9[8], 0,
        ax - (sx * R9[0] + sy * R9[3] + sz * R9[6]), ay - (sx * R9[1] + sy * R9[4] + sz * R9[7]), az - (sx * R9[2] + sy * R9[5] + sz * R9[8]), 1, M3);
      const at = chainSlot[sim.chainOf[p]]; if (at !== held) { Matrix.FromArrayToRef(src, at * 16, M1); M1.multiplyToRef(world, MH); held = at; }
      MH.multiplyToRef(M3, M1); M1.multiplyToRef(WI, M2);
      M2.copyToArray(target, (nBody + p) * 16);
    }
    Matrix.IdentityReadOnly.copyToArray(target, (nBody + n) * 16);
    if (t0) rig.lastMs = performance.now() - t0;
  };
  // the engine asks the skeleton for its matrices once per frame while the mesh is drawn: that is the only place this runs
  const inner = sk as unknown as { _computeTransformMatrices: (target: Float32Array) => void; _isDirty: boolean };
  inner._computeTransformMatrices = write;
  const prepare = sk.prepare.bind(sk);
  sk.prepare = (dontCheckFrameId?: boolean): void => { inner._isDirty = true; prepare(dontCheckFrameId); };
  return rig;
}
