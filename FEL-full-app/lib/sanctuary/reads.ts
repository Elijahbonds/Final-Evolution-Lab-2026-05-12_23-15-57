/**
 * THE GARDEN BODY'S NEW PARTS (lane/models-c, models pass phase 5, art.growthReads; audit F2 and F5). body.ts calls these when the knob is
 * on; each part hangs from a node of its own, so the one-mesh bake (bodyBake.ts) carries it and animateBody poses it.
 *
 *   membraneWing   a wing as a membrane over three finger bones (not a flat disc pushed through the body): three thin bones fanned back
 *                  from the shoulder and a skin between them with a scalloped trailing edge, drawn from both sides
 *   paw            a foot at a leg's end (the pup's legs were cut flat)
 *   face           a mouth (an arc that smiles or frowns, and a dark opening that chews and gasps) and two brows of the head's colour,
 *                  posed from face.ts's five names (blink, happy, eat, sad, surprised)
 *
 * Geometry only at build; posing is allocation-free.
 */

import { Mesh, MeshBuilder, Vector3, VertexData, TransformNode, type Scene, type StandardMaterial } from '@babylonjs/core';
import type { FacePose } from './face';

export type AddPart = <M extends Mesh>(m: M, parent: TransformNode, material: StandardMaterial, x: number, y: number, z: number) => M;
export type AddNode = (name: string, parent: TransformNode, x: number, y: number, z: number) => TransformNode;

/** The three finger bones: angle back from straight out (rad) and length (share of the wing's span). [new, this lane] */
const FINGERS: readonly (readonly [number, number])[] = [[0.12, 1], [0.62, 0.86], [1.12, 0.62]];
/** How far a scallop of the trailing edge is pulled in toward the shoulder (share of the chord). [new, this lane] */
const SCALLOP = 0.72;

/** A finger bone's tip in the wing's space (sx = -1 left, 1 right). Pure. */
export function fingerTip(sx: number, i: number, span: number): [number, number, number] {
  const [a, l] = FINGERS[i];
  return [sx * Math.cos(a) * span * l, 0, -Math.sin(a) * span * l];
}

/** A membrane wing on node `w`: its three bones (`bone`) and its skin (`skin`), `span` m from the shoulder. */
export function membraneWing(scene: Scene, id: string, sx: number, w: TransformNode, span: number, k: number, add: AddPart, node: AddNode, bone: StandardMaterial, skin: StandardMaterial): void {
  for (let i = 0; i < FINGERS.length; i++) {
    const [a, l] = FINGERS[i];
    const f = node(`wfinger${sx}${i}`, w, 0, 0, 0);
    f.rotation.y = sx * a;
    const c = add(MeshBuilder.CreateCylinder(`${id}_wfinger${sx}${i}`, { diameterTop: 0.012 * k, diameterBottom: 0.03 * k, height: span * l, tessellation: 5 }, scene), f, bone, sx * span * l / 2, 0, 0);
    c.rotation.z = sx * Math.PI / 2;
  }
  // the skin: a fan from the shoulder through the tips, the edge between two tips pulled in (a scallop)
  const tips = FINGERS.map((_, i) => fingerTip(sx, i, span));
  const pts: number[][] = [[0, 0, 0], tips[0]];
  for (let i = 1; i < tips.length; i++) {
    const a = tips[i - 1], b = tips[i];
    pts.push([(a[0] + b[0]) / 2 * SCALLOP, 0, (a[2] + b[2]) / 2 * SCALLOP], b);
  }
  pts.push([0, 0, tips[tips.length - 1][2] * 0.5]);   // back along the body to the hip
  // both faces: two layers wound opposite ways, each lit from its own side (normals from the winding, Babylon's own rule)
  const positions: number[] = [], indices: number[] = [];
  for (const side of [0, 1]) {
    const base = positions.length / 3;
    for (const p of pts) positions.push(p[0], p[1] + (side ? -1 : 1) * 0.002 * k, p[2]);
    for (let i = 1; i < pts.length - 1; i++) {
      if (side) indices.push(base, base + i + 1, base + i); else indices.push(base, base + i, base + i + 1);
    }
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const m = new Mesh(`${id}_wskin${sx}`, scene);
  const vd = new VertexData();
  vd.positions = positions; vd.normals = normals; vd.indices = indices;
  vd.applyToMesh(m);
  add(m, w, skin, 0, 0.01 * k, 0);
}

/** A paw at the end of a leg node (its tip `hipY` under the node). */
export function paw(scene: Scene, id: string, leg: TransformNode, hipY: number, k: number, add: AddPart, mat: StandardMaterial, name: string): void {
  add(MeshBuilder.CreateSphere(`${id}_paw${name}`, { diameterX: 0.15 * k, diameterY: 0.07 * k, diameterZ: 0.2 * k, segments: 6 }, scene), leg, mat, 0, -hipY + 0.03 * k, 0.04 * k);
}

export interface FaceParts { mouth: TransformNode; arc: TransformNode; open: TransformNode; brows: TransformNode[] }

/** Where the mouth sits on the head (head space, in body scale k) and how wide it is, per shape. [new, this lane] */
export const MOUTH_AT = {
  quad: { x: 0, y: -0.105, z: 0.27, w: 0.055 },
  strider: { x: 0, y: -0.085, z: 0.15, w: 0.045 },
  round: { x: 0, y: -0.13, z: 0.185, w: 0.065 },
} as const;

/** A mouth and two brows on `head`. `eyeAt` and `eyeR` are body.ts's eye place and size (in k). */
export function face(scene: Scene, id: string, shape: keyof typeof MOUTH_AT, head: TransformNode, k: number, eyeAt: { x: number; y: number; z: number }, eyeR: number,
  add: AddPart, node: AddNode, line: StandardMaterial, inside: StandardMaterial, brow: StandardMaterial): FaceParts {
  const at = MOUTH_AT[shape];
  const mouth = node('mouth', head, at.x * k, at.y * k, at.z * k);
  const arc = node('mouthArc', mouth, 0, 0, 0);
  const path: Vector3[] = [];
  for (let i = 0; i <= 8; i++) { const u = -1 + (2 * i) / 8; path.push(new Vector3(u * at.w * k, u * u * 0.35 * at.w * k, -Math.abs(u) * 0.2 * at.w * k)); }
  add(MeshBuilder.CreateTube(`${id}_mouth`, { path, radius: 0.009 * k, tessellation: 5, cap: Mesh.CAP_ALL }, scene), arc, line, 0, 0, 0);
  const open = node('mouthOpen', mouth, 0, -0.012 * k, -0.004 * k);
  add(MeshBuilder.CreateSphere(`${id}_mouthIn`, { diameterX: 0.07 * k, diameterY: 0.05 * k, diameterZ: 0.02 * k, segments: 6 }, scene), open, inside, 0, 0, 0);
  open.scaling.setAll(0);
  const brows: TransformNode[] = [];
  for (const sx of [-1, 1]) {
    const b = node(`brow${sx}`, head, sx * eyeAt.x * k, (eyeAt.y + eyeR * 1.55) * k, (eyeAt.z - 0.01) * k);
    add(MeshBuilder.CreateBox(`${id}_brow${sx}`, { width: 0.085 * k, height: 0.022 * k, depth: 0.03 * k }, scene), b, brow, 0, 0, 0);
    brows.push(b);
  }
  return { mouth, arc, open, brows };
}

/** Pose the face's nodes for a face.ts pose. `eyes` is body.ts's eye node. Allocation-free. */
export function poseFace(f: FaceParts, eyes: TransformNode, p: FacePose, k: number, eyeY: number): void {
  eyes.scaling.y = p.eyesY;
  f.arc.scaling.set(p.arcX, p.arcY * (1 - 2 * p.frown), 1);
  f.arc.position.y = p.frown * 0.012 * k;
  f.open.scaling.setAll(p.open);
  for (let i = 0; i < f.brows.length; i++) {
    const sx = i === 0 ? -1 : 1, b = f.brows[i];
    b.position.y = eyeY + p.browLift * k;
    b.rotation.z = -sx * p.browTilt;   // + tilt lifts the inner end (toward the middle): worry
  }
}
