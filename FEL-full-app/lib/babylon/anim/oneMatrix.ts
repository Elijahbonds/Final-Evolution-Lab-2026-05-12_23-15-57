// oneMatrix: ONE JOINT'S WORLD MATRIX, AND NOT ITS WHOLE LINE'S (lane/motion-3v3-3, 2026-12-30).
//
// Babylon's `computeWorldMatrix(true)` works every joint above the one it is asked for out again, up to the root: a foot is seven matrices, and a layer that asks for
// both legs joint by joint, before and after it moved them, built some two hundred for a dozen joints, for every body in every frame. A layer that goes down
// a leg from joint to joint has just worked the parent out. Then this is the same matrix, at one.
import type { Matrix, TransformNode } from '@babylonjs/core';

/** `n`'s world matrix from its own place and turn now, under its parent's matrix AS IT STANDS (work that out first). The same numbers as `computeWorldMatrix(true)`. */
export function matrixUnder(n: TransformNode): Matrix {
  (n as unknown as { _isDirty: boolean })._isDirty = true; return n.computeWorldMatrix();
}
/** A limb's three joints: the first with its whole line, the two that hang on it once each (a joint that hangs on something else has its own line worked out). */
export function matricesOfLimb(a: TransformNode, b: TransformNode, c: TransformNode): void {
  a.computeWorldMatrix(true); if (b.parent === a) matrixUnder(b); else b.computeWorldMatrix(true); if (c.parent === b) matrixUnder(c); else c.computeWorldMatrix(true);
}
/** Every joint from below `top` to each of `ends`, a parent before its child, none twice. */
export function lineTo(top: TransformNode | null, ends: readonly TransformNode[]): TransformNode[] {
  const out: TransformNode[] = [];
  for (const end of ends) { const up: TransformNode[] = []; for (let n: TransformNode | null = end; n && n !== top; n = n.parent as TransformNode | null) up.unshift(n); for (const n of up) if (!out.includes(n)) out.push(n); }
  return out;
}
