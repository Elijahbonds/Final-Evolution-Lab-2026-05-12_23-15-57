/**
 * A BEATEN MONSTER COMES APART (lane/monster-bar; looks only). The fight is over the moment it is beaten and the camera turns to the player, so
 * the body must be out of his way at once and still look like what it is: a pile of court. Its stones let go of each other where they are, drop,
 * roll a little to either side of the line from the camera to the player, and the court takes them back one after another.
 *
 * Pure numbers per piece (`pieceAt`), so the test can read them; `crumble` writes them onto the bones. A piece is a bone with everything that
 * hangs on it and is not a piece itself.
 */
import { Matrix, Quaternion, Vector3, type TransformNode } from '@babylonjs/core';

/** How hard they drop (m/s²), how fast they part (m/s), when the court starts to take them and how long the last waits (s), how fast they go (m/s). [new, this lane; looks only] */
export const CRUMBLE = { gravity: 60, part: 3.4, sinkAt: 0.20, spread: 0.10, sinkMps: 5, rest: 0.16, flatSec: 0.24 } as const;   // was 26, 2.4, 0.36, 0.16, 4.2, 0.16: low before the story's first words, gone in half a second
export interface Piece { x: number; y: number; z: number; /** Which way it parts, and how far it does (0..1). */ dx: number; dz: number; far: number; /** Something long stands on it (the pole with the board): it goes over flat. */ tall?: boolean }
/** Where piece `p` is after `t` seconds, measured from where it was: the shift, how far it has rolled (rad). `floor` = the court's height. */
export function pieceAt(p: Piece, t: number, floor: number, out: { x: number; y: number; z: number; roll: number }): typeof out {
  const low = Math.min(floor + CRUMBLE.rest, p.y), fall = Math.sqrt(Math.max(0, (2 * (p.y - low)) / CRUMBLE.gravity)), y = t < fall ? p.y - 0.5 * CRUMBLE.gravity * t * t : low;
  const run = CRUMBLE.part * (0.35 + 0.65 * p.far) * (t < 0.3 ? t : 0.3 + (1 - Math.exp(-7 * (t - 0.3))) / 7), sink = Math.max(0, t - CRUMBLE.sinkAt - CRUMBLE.spread * p.far) * CRUMBLE.sinkMps;
  out.x = p.dx * run; out.z = p.dz * run; out.y = y - p.y - sink; out.roll = run * 1.5 + (p.tall ? 1.25 * Math.min(1, t / CRUMBLE.flatSec) ** 2 : 0); return out;
}
/** Seconds until the last piece is under. */
export const crumbleSec = (tall: number): number => CRUMBLE.sinkAt + CRUMBLE.spread + (CRUMBLE.rest + tall) / CRUMBLE.sinkMps;

/** Let `names` go. `across` = the level way to the side of the player's line of sight. Call the result with the seconds since. */
export function crumble(nodes: readonly TransformNode[], names: ReadonlySet<string>, middle: { x: number; z: number }, across: { x: number; z: number }, floor: number): (t: number) => void {
  const bits = nodes.filter((n) => names.has(n.name)).map((n, i) => {
    const w = n.computeWorldMatrix(true).clone(), up = n.parent as TransformNode | null, at = w.getTranslation(), side = (at.x - middle.x) * across.x + (at.z - middle.z) * across.z, s = Math.abs(side) > 0.08 ? Math.sign(side) : i % 2 ? 1 : -1, r = ((i * 0.6180339887) % 1) - 0.5;
    const dx = across.x * s + across.z * r * 0.7, dz = across.z * s - across.x * r * 0.7, l = Math.hypot(dx, dz) || 1;
    return { n, w, up, held: up ? up.computeWorldMatrix(true).clone() : Matrix.Identity(), p: { x: at.x, y: at.y, z: at.z, dx: dx / l, dz: dz / l, far: (i * 0.7548776662) % 1, tall: nodes.some((k) => { for (let u = k.parent as TransformNode | null; u && k !== n; u = names.has(u.name) && u !== n ? null : u.parent as TransformNode | null) if (u === n) return !names.has(k.name) && k.computeWorldMatrix(true).getTranslation().y - at.y > 0.6; return false; }) } as Piece, axis: new Vector3(dz / l, 0, -dx / l), moved: Matrix.Identity() };
  });
  const of = new Map(bits.map((b) => [b.n as TransformNode, b])), o = { x: 0, y: 0, z: 0, roll: 0 }, q = new Quaternion(), A = new Matrix(), B = new Matrix(), C = new Matrix();
  /** The piece a node hangs on, or none: what has already moved it. */
  const above = (n: TransformNode | null) => { for (let x = n; x; x = x.parent as TransformNode | null) { const b = of.get(x); if (b) return b; } return null; };
  return (t) => {
    for (const b of bits) {   // parents come first in a file's bones, so what a piece hangs on has moved already
      pieceAt(b.p, t, floor, o); Quaternion.RotationAxisToRef(b.axis, o.roll, q);
      Matrix.TranslationToRef(-b.p.x, -b.p.y, -b.p.z, A); q.toRotationMatrix(B); A.multiplyToRef(B, C); Matrix.TranslationToRef(b.p.x + o.x, b.p.y + o.y, b.p.z + o.z, A); C.multiplyToRef(A, b.moved);
      const on = above(b.up); b.w.multiplyToRef(b.moved, A);                                // where it should stand in the world
      if (on) b.held.multiplyToRef(on.moved, B); else B.copyFrom(b.held);                    // where what it hangs on stands now
      B.invertToRef(C); A.multiplyToRef(C, B); B.decompose(b.n.scaling, b.n.rotationQuaternion ?? (b.n.rotationQuaternion = new Quaternion()), b.n.position);
    }
  };
}
