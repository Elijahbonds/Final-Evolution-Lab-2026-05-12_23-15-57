// armsOut — a body and the shirt on it with the arms straight out, whatever the player is doing (lane/cloth-bar, 2026-12-29).
//
// The skin under the clothes is cut once, in the pose the body holds at that moment (bodyMask.ts). In the derby that moment is the batting stance: the lead arm is turned 150° from where it was made,
// the shoulder is folded into the chest, and the skin of the arm pit, which the shirt covers, was measured lying outside it and stayed drawn: a hole in the shirt for the whole match.
// The tailor sets a T-shirt's shoulder with the arms out, where nothing touches (scripts/avatar/tailor/mesh.py yoke). Such a shirt says so in its file (`armsOut`), and its skin is cut in that same pose.
import { Matrix } from '@babylonjs/core';
import type { AbstractMesh, Mesh } from '@babylonjs/core';
import { bareBoneName } from '../anim/boneLookup';

/** Was this garment's shoulder set with the arms out? */
export const setArmsOut = (m: { metadata?: unknown } | null | undefined): boolean => !!(m?.metadata as { felTailored?: { armsOut?: boolean } } | null | undefined)?.felTailored?.armsOut;

/** The skinning matrices that put `mesh` into the pose `body` was made in, and a world matrix that makes its units metres. Null when a bone of the mesh is not the body's. The two may be bound in
 *  different units (a kit's T-shirt is 3 or 4 units a metre), so each bone goes through the mesh's own bind and back out of the body's. */
export function armsOutPose(mesh: AbstractMesh, body: Mesh): { M: Float32Array; W: Float32Array } | null {
  const own = mesh.skeleton, sk = body.skeleton; if (!own || !sk) return null;
  const made = new Map(sk.bones.map((b) => [bareBoneName(b.name), b])), M = new Float32Array(16 * (own.bones.length + 1));
  for (let i = 0; i < own.bones.length; i++) {
    const b = own === sk ? own.bones[i] : made.get(bareBoneName(own.bones[i].name)); if (!b) return null;
    own.bones[i].getAbsoluteInverseBindMatrix().multiply(b.getAbsoluteInverseBindMatrix().clone().invert()).copyToArray(M, i * 16);
  }
  // how big the body stands: its hips' matrix as drawn now has the size and nothing else that changes a length
  const hips = sk.bones.findIndex((b) => bareBoneName(b.name) === 'Hips'); if (hips < 0) return null;
  const size = Math.cbrt(Math.abs(Matrix.FromArray(sk.getTransformMatrices(body), hips * 16).multiply(body.computeWorldMatrix(true)).determinant())); if (!(size > 1e-3)) return null;
  return { M, W: new Float32Array([size, 0, 0, 0, 0, size, 0, 0, 0, 0, size, 0, 0, 0, 0, 1]) };
}
