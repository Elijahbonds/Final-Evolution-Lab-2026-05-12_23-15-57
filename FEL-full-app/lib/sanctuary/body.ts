/**
 * THE SANCTUARY'S CREATURE BODIES, slices 1 and 3 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.1, §3.3). The garden's own procedural
 * bodies, on primitives (no new art; the owner's art list has real ones): one silhouette per species — a four-legged pup (`quad`),
 * a two-legged strider (`strider`), a round sprout (`round`) — with eyes, so a creature reads as someone, and parts that move: the
 * head, the legs, the tail, the wings. The shipped placeholder (adventure/world/view.ts buildCreatureBody) is not edited.
 *
 *   stage     more size and longer limbs (0 a hatchling, 1, 2); wings from stage 2, as the shipped placeholder has
 *   branch    (slice 3, sanctuary.growthLookOn) War: horns and mass · Swift: longer legs and ears, bigger wings · Sage: a glowing crest
 *   colour    the element's colour (the shipped placeholder's), the belly a lighter mix of it
 *
 * animateBody poses it from the life sim's act (walk cycle, breathe, sit, sleep, hop, wiggle, chew, turn away) each frame: no
 * allocation. Draws: about ten small meshes a creature, sharing materials across the garden.
 */

import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, type AbstractMesh, type Scene } from '@babylonjs/core';
import type { Element } from '@/lib/babylon/adventure/contracts';
import type { Act } from './life';
import type { Shape } from './roster';
import type { GrowthLook } from './growthLook';
import { eyeBatch, type EyeSlot } from './bodyBatch';   // lane/finish-p6: the garden's eyes in two draws (sanctuary.bodyTrimOn)
import { feel } from '@/lib/feel-panel/feel';
import { ART_CREATURE_GAIT, gaitOut, gaitStep, newGait, type GaitOut, type GaitState } from './gait';   // lane/models-c: feet that plant (art.creatureGait)
// lane/models-c (models pass phase 5, art.growthReads): a face, membrane wings, paws, the evolution eased in, the body baked to one mesh
import { ART_GROWTH_READS, faceFor, facePose, newFace, newFacePose, type Face, type FacePose } from './face';
import { face as buildFace, membraneWing, paw, poseFace, type FaceParts } from './reads';
import { bakeGardenBody } from './bodyBake';
import { growKaelorFrame, type KaelorSpec } from './kaelorLine';   // lane/models-k (models pass phase 8, art.kaelorLine): Kaelor's frame

/** The shipped placeholder's element colours (adventure/world/view.ts ELEMENT_BODY), so a partner is the same colour everywhere. */
export const ELEMENT_BODY: Readonly<Record<Element, string>> = {
  fire: '#ea580c', water: '#0284c7', earth: '#a16207', wind: '#34d399', lightning: '#facc15', ice: '#7dd3fc', light: '#fde68a', shadow: '#7c3aed',
};

export type Branch = 'war' | 'swift' | 'sage';

export interface BodySpec {
  id: string; shape: Exclude<Shape, 'person'>; element: Element; stage: number; branch?: Branch | null;
  /** Slice 4 (sanctuary.tintOn, OFF): a chosen body colour in place of the element's. */
  tint?: string | null;
  /** Slice 4 (sanctuary.accessoriesOn, OFF): scarf, bow, cap or bell, on primitives. */
  accessory?: string | null;
  /** lane/finish-p6 (sanctuary.bodyTrimOn): the same body in fewer draws — the parts that move together and share a material merged
   *  into one mesh, and the eyes and their shines drawn for the whole garden in two (bodyBatch.ts). Same geometry, same materials, same
   *  transforms: the pixels do not change. false/absent = one mesh per part, as before. */
  trim?: boolean;
  /** lane/finish-p6 (sanctuary.growthShowOn): this body's colour gets its own material (the partner's warmth moves it). */
  ownMaterial?: boolean;
  /** lane/models-c (models pass phase 3): the planted gait (gait.ts) in place of the sine; absent = the knob art.creatureGait. */
  gait?: boolean;
  /** lane/models-c (models pass phase 5): the body that reads (face, membrane wings, paws); absent = the knob art.growthReads. */
  reads?: boolean;
  /** lane/models-c (phase 5): bake the body to one mesh (bodyBake.ts); absent = as `reads`. The road bakes its own (false). Overrides trim. */
  bake?: boolean;
  /** lane/models-c (phase 5, with reads): the stage this body evolved from — its size eases from that stage's over GROW_SEC, the parts
   *  it did not have grow in from nothing, and a burst of the element's light rises and fades. Absent/null or not lower = no easing. */
  growFrom?: number | null;
  /** lane/models-k (models pass phase 8): a PARTNER grows Kaelor's frame at stage 2, with its line's finish once its chapter opened it
   *  (kaelorLine.ts kaelorFor). Absent/null = no frame (residents, visitors, the knob art.kaelorLine at 0). */
  kaelor?: KaelorSpec | null;
}

/** lane/models-c (phase 5): how long an evolution's growth takes, s (audit: ~1 s). [new, this lane] */
export const GROW_SEC = 1.1;

/** lane/models-c (phase 5): an evolution under way (animateBody eases it, then clears it). */
export interface GrowState { fromScale: number; t0: number; parts: TransformNode[]; burst: Mesh | null; burstMat: StandardMaterial | null }

export interface GardenBody {
  root: TransformNode;
  pose: TransformNode;
  head: TransformNode;
  eyes: TransformNode;
  tail: TransformNode | null;
  legs: TransformNode[];
  wings: TransformNode[];
  /** The body's scale (stage). */
  k: number;
  shape: BodySpec['shape'];
  meshes: AbstractMesh[];
  /** lane/finish-p6: the hip height as built (the legs' length), the belly part, and this body's own colour material (ownMaterial). */
  hipY: number;
  /** The belly part (its scale is the growth look's fullness): its mesh, or (lane/models-c, baked) the node its vertices follow. */
  belly: TransformNode | null;
  bodyMat: StandardMaterial;
  /** lane/finish-p6: the eyes and shines drawn by the garden's batch (trim), else empty. */
  eyeSlots: EyeSlot[];
  /** lane/models-c (art.creatureGait): the planted gait's state and its frame's output; null = today's walk cycle. */
  gait?: { st: GaitState; out: GaitOut } | null;
  /** lane/models-c (art.growthReads): the face's parts, its mix and its pose this frame; null = eyes only, as before. */
  face?: { parts: FaceParts; f: Face; p: FacePose; browY: number } | null;
  /** lane/models-c (art.growthReads): an evolution easing in; null when done. */
  grow?: GrowState | null;
  /** lane/models-c: true once the body is one baked mesh (bodyBake.ts). */
  baked?: boolean;
  dispose(): void;
}

const mats = new WeakMap<Scene, Map<string, StandardMaterial>>();
function mat(scene: Scene, key: string, hex: string, o: { emissive?: number; spec?: number } = {}): StandardMaterial {
  let m = mats.get(scene);
  if (!m) { m = new Map(); mats.set(scene, m); }
  const have = m.get(key);
  if (have) return have;
  const s = new StandardMaterial(`sanct_${key}`, scene);
  s.diffuseColor = Color3.FromHexString(hex);
  s.specularColor = new Color3(o.spec ?? 0.12, o.spec ?? 0.12, o.spec ?? 0.12);
  if (o.emissive) s.emissiveColor = Color3.FromHexString(hex).scale(o.emissive);
  m.set(key, s);
  return s;
}

function lighter(hex: string, k: number): string {
  const c = Color3.FromHexString(hex);
  return Color3.Lerp(c, Color3.White(), k).toHexString();
}

/** [TUNE] Body scale per stage: a hatchling about knee high, the last stage about hip high. */
export const STAGE_SCALE: readonly number[] = [0.62, 0.82, 1.02];
export function stageScale(stage: number): number { return STAGE_SCALE[Math.max(0, Math.min(STAGE_SCALE.length - 1, Math.round(stage)))]; }

export function buildGardenBody(scene: Scene, spec: BodySpec): GardenBody {
  const k = stageScale(spec.stage);
  const br = spec.branch ?? null;
  const reads = spec.reads ?? feel('art.growthReads', ART_GROWTH_READS) >= 0.5;   // lane/models-c (phase 5)
  const bake = spec.bake ?? reads;
  const trim = !!spec.trim && !bake;   // lane/models-c: the bake is the trim's successor (one draw a body, its eyes in it)
  const hex = spec.tint ?? ELEMENT_BODY[spec.element] ?? '#a3a3a3';
  const key = spec.tint ? `t${spec.tint.slice(1)}` : spec.element;
  // lane/finish-p6: a body whose warmth moves (the partner, sanctuary.growthShowOn) gets its own copy, so no other creature changes with it
  const body = mat(scene, spec.ownMaterial ? `body_${key}_own_${spec.id}` : `body_${key}`, hex, { emissive: 0.08 });
  const belly = mat(scene, `belly_${key}`, lighter(hex, 0.5), { emissive: 0.05 });
  const eye = mat(scene, 'eye', '#111827', { spec: 0.6 });
  const shine = mat(scene, 'shine', '#ffffff', { emissive: 1 });
  const horn = mat(scene, 'horn', '#efe6d2');
  const glow = mat(scene, `glow_${spec.element}`, lighter(hex, 0.25), { emissive: 0.9 });
  const mouthIn = reads ? mat(scene, 'mouth_in', '#5b1a24', { spec: 0.3 }) : null;   // lane/models-c (phase 5)

  const id = spec.id;
  const root = new TransformNode(`sanct_${id}`, scene);
  const pose = new TransformNode(`sanct_${id}_pose`, scene); pose.parent = root;
  const head = new TransformNode(`sanct_${id}_head`, scene); head.parent = pose;
  const eyes = new TransformNode(`sanct_${id}_eyes`, scene); eyes.parent = head;
  const meshes: AbstractMesh[] = [];
  const legs: TransformNode[] = [];
  const wings: TransformNode[] = [];
  let tail: TransformNode | null = null;
  const add = <M extends Mesh>(m: M, parent: TransformNode, material: StandardMaterial, x: number, y: number, z: number): M => {
    m.parent = parent; m.position.set(x, y, z); m.material = material; m.isPickable = false; meshes.push(m); return m;
  };
  const node = (name: string, parent: TransformNode, x: number, y: number, z: number): TransformNode => {
    const n = new TransformNode(`sanct_${id}_${name}`, scene); n.parent = parent; n.position.set(x, y, z); return n;
  };
  const mass = br === 'war' ? 1.15 : 1;
  const legLen = br === 'swift' ? 1.2 : 1;
  let hipAt = 0.08 * k;

  if (spec.shape === 'quad') {
    const hipY = 0.32 * k * legLen;
    hipAt = hipY;
    add(MeshBuilder.CreateSphere(`${id}_torso`, { diameterX: 0.5 * k * mass, diameterY: 0.44 * k * mass, diameterZ: 0.8 * k, segments: 10 }, scene), pose, body, 0, hipY + 0.16 * k, 0);
    add(MeshBuilder.CreateSphere(`${id}_belly`, { diameterX: 0.36 * k * mass, diameterY: 0.28 * k, diameterZ: 0.6 * k, segments: 8 }, scene), pose, belly, 0, hipY + 0.07 * k, 0.04 * k);
    head.position.set(0, hipY + 0.42 * k, 0.4 * k);
    add(MeshBuilder.CreateSphere(`${id}_head`, { diameter: 0.42 * k, segments: 10 }, scene), head, body, 0, 0, 0);
    add(MeshBuilder.CreateSphere(`${id}_snout`, { diameterX: 0.2 * k, diameterY: 0.15 * k, diameterZ: 0.2 * k, segments: 8 }, scene), head, belly, 0, -0.06 * k, 0.18 * k);
    const ear = br === 'swift' ? 1.45 : 1;
    for (const sx of [-1, 1]) {
      const e = add(MeshBuilder.CreateCylinder(`${id}_ear${sx}`, { diameterTop: 0, diameterBottom: 0.12 * k, height: 0.2 * k * ear, tessellation: 6 }, scene), head, body, sx * 0.12 * k, 0.2 * k, -0.02 * k);
      e.rotation.z = -sx * 0.35;
    }
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
      const leg = node(`leg${sx}${sz}`, pose, sx * 0.15 * k * mass, hipY, sz * 0.24 * k);
      add(MeshBuilder.CreateCylinder(`${id}_leg${sx}${sz}`, { diameter: 0.13 * k, height: hipY, tessellation: 6 }, scene), leg, body, 0, -hipY / 2, 0);
      if (reads) paw(scene, id, leg, hipY, k, add, belly, `${sx}${sz}`);   // lane/models-c (phase 5): legs end in feet
      legs.push(leg);
    }
    tail = node('tail', pose, 0, hipY + 0.22 * k, -0.38 * k);
    const t = add(MeshBuilder.CreateCylinder(`${id}_tail`, { diameterTop: 0.03 * k, diameterBottom: 0.1 * k, height: 0.32 * k, tessellation: 6 }, scene), tail, body, 0, 0.12 * k, -0.08 * k);
    t.rotation.x = -0.6;
  } else if (spec.shape === 'strider') {
    const hipY = 0.55 * k * legLen;
    hipAt = hipY;
    add(MeshBuilder.CreateSphere(`${id}_torso`, { diameterX: 0.42 * k * mass, diameterY: 0.56 * k * mass, diameterZ: 0.5 * k, segments: 10 }, scene), pose, body, 0, hipY + 0.2 * k, 0);
    add(MeshBuilder.CreateSphere(`${id}_belly`, { diameterX: 0.3 * k, diameterY: 0.4 * k, diameterZ: 0.3 * k, segments: 8 }, scene), pose, belly, 0, hipY + 0.16 * k, 0.1 * k);
    head.position.set(0, hipY + 0.6 * k, 0.16 * k);
    add(MeshBuilder.CreateSphere(`${id}_head`, { diameter: 0.34 * k, segments: 10 }, scene), head, body, 0, 0, 0);
    const beak = add(MeshBuilder.CreateCylinder(`${id}_beak`, { diameterTop: 0, diameterBottom: 0.1 * k, height: 0.18 * k, tessellation: 6 }, scene), head, horn, 0, -0.03 * k, 0.2 * k);
    beak.rotation.x = Math.PI / 2;
    // a crest of three feathers
    for (const [i, a] of [[0, 0], [1, -0.35], [2, 0.35]] as const) {
      const f = add(MeshBuilder.CreateCylinder(`${id}_crest${i}`, { diameterTop: 0, diameterBottom: 0.06 * k, height: 0.16 * k * (br === 'swift' ? 1.5 : 1), tessellation: 5 }, scene), head, body, 0, 0.17 * k, -0.04 * k);
      f.rotation.x = -0.5 + a * 0.3; f.rotation.z = a;
    }
    for (const sx of [-1, 1]) {
      const leg = node(`leg${sx}`, pose, sx * 0.1 * k, hipY, 0);
      add(MeshBuilder.CreateCylinder(`${id}_leg${sx}`, { diameter: 0.08 * k, height: hipY, tessellation: 6 }, scene), leg, horn, 0, -hipY / 2, 0);
      add(MeshBuilder.CreateBox(`${id}_foot${sx}`, { width: 0.1 * k, height: 0.04 * k, depth: 0.18 * k }, scene), leg, horn, 0, -hipY + 0.02 * k, 0.05 * k);
      legs.push(leg);
    }
    tail = node('tail', pose, 0, hipY + 0.12 * k, -0.22 * k);
    const t = add(MeshBuilder.CreateBox(`${id}_tail`, { width: 0.22 * k, height: 0.04 * k, depth: 0.34 * k }, scene), tail, body, 0, 0, -0.14 * k);
    t.rotation.x = 0.35;
    // little wings at every stage (it is a bird); bigger from stage 2
    for (const sx of [-1, 1]) {
      const w = node(`wing${sx}`, pose, sx * 0.2 * k * mass, hipY + 0.28 * k, 0);
      const size = spec.stage >= 2 ? (br === 'swift' ? 1.9 : 1.5) : 0.8;
      if (reads) membraneWing(scene, id, sx, w, 0.47 * k * size, k, add, node, horn, body);   // lane/models-c (phase 5): three bones and a skin
      else add(MeshBuilder.CreateSphere(`${id}_wing${sx}`, { diameterX: 0.5 * k * size, diameterY: 0.05 * k, diameterZ: 0.3 * k, segments: 6 }, scene), w, body, sx * 0.22 * k * size, 0, -0.04 * k);
      wings.push(w);
    }
  } else {
    // round: a sprout on two little feet, a leaf on top
    add(MeshBuilder.CreateSphere(`${id}_torso`, { diameterX: 0.66 * k * mass, diameterY: 0.58 * k * mass, diameterZ: 0.62 * k, segments: 12 }, scene), pose, body, 0, 0.33 * k, 0);
    add(MeshBuilder.CreateSphere(`${id}_belly`, { diameterX: 0.44 * k, diameterY: 0.36 * k, diameterZ: 0.3 * k, segments: 8 }, scene), pose, belly, 0, 0.27 * k, 0.17 * k);
    head.position.set(0, 0.42 * k, 0.12 * k);
    const stem = add(MeshBuilder.CreateCylinder(`${id}_stem`, { diameter: 0.04 * k, height: 0.16 * k, tessellation: 5 }, scene), head, belly, 0, 0.26 * k, -0.1 * k);
    stem.rotation.x = -0.2;
    for (const sx of [-1, 1]) {
      const leaf = add(MeshBuilder.CreateSphere(`${id}_leaf${sx}`, { diameterX: 0.22 * k * (br === 'swift' ? 1.4 : 1), diameterY: 0.03 * k, diameterZ: 0.1 * k, segments: 6 }, scene), head, belly, sx * 0.1 * k, 0.34 * k, -0.12 * k);
      leaf.rotation.z = sx * 0.4;
    }
    for (const sx of [-1, 1]) {
      const leg = node(`leg${sx}`, pose, sx * 0.14 * k, 0.08 * k, 0.04 * k);
      add(MeshBuilder.CreateSphere(`${id}_foot${sx}`, { diameterX: 0.14 * k, diameterY: 0.09 * k, diameterZ: 0.2 * k, segments: 6 }, scene), leg, belly, 0, -0.04 * k, 0.02 * k);
      legs.push(leg);
    }
  }

  // eyes (on the head's front), each with a shine: a face, so it reads as someone
  const eyeR = spec.shape === 'round' ? 0.07 : 0.055;
  const eyeAt = spec.shape === 'quad' ? { x: 0.09, y: 0.05, z: 0.17 } : spec.shape === 'strider' ? { x: 0.09, y: 0.04, z: 0.13 } : { x: 0.12, y: -0.04, z: 0.18 };
  const eyeSlots: EyeSlot[] = [];
  const batch = trim ? eyeBatch(scene, eye, shine) : null;
  for (const sx of [-1, 1]) {
    if (batch) {
      // lane/finish-p6 (trim): the same two spheres, drawn by the garden's batch at this node's place and size (a unit sphere scaled)
      eyeSlots.push(batch.add('eye', eyes, sx * eyeAt.x * k, eyeAt.y * k, eyeAt.z * k, eyeR * 2 * k));
      eyeSlots.push(batch.add('shine', eyes, sx * eyeAt.x * k + 0.015 * k, eyeAt.y * k + 0.02 * k, eyeAt.z * k + eyeR * 0.8 * k, eyeR * 0.7 * k));
      continue;
    }
    add(MeshBuilder.CreateSphere(`${id}_eye${sx}`, { diameter: eyeR * 2 * k, segments: 6 }, scene), eyes, eye, sx * eyeAt.x * k, eyeAt.y * k, eyeAt.z * k);
    add(MeshBuilder.CreateSphere(`${id}_shine${sx}`, { diameter: eyeR * 0.7 * k, segments: 4 }, scene), eyes, shine, sx * eyeAt.x * k + 0.015 * k, eyeAt.y * k + 0.02 * k, eyeAt.z * k + eyeR * 0.8 * k);
  }

  // lane/models-c (phase 5): a mouth and brows, so eat, happy, refuse, sad and notice each read from the front (face.ts)
  const faceParts = reads ? buildFace(scene, id, spec.shape, head, k, eyeAt, eyeR, add, node, eye, mouthIn!, body) : null;

  // wings from stage 2 on the four-legged and the round bodies (the strider has its own)
  if (spec.stage >= 2 && spec.shape !== 'strider') {
    const size = br === 'swift' ? 1.4 : 1;
    const wy = spec.shape === 'quad' ? 0.32 * k * legLen + 0.32 * k : 0.5 * k;
    for (const sx of [-1, 1]) {
      const w = node(`wing${sx}`, pose, sx * 0.18 * k, wy, -0.02 * k);
      if (reads) membraneWing(scene, id, sx, w, 0.58 * k * size, k, add, node, body, belly);   // lane/models-c (phase 5)
      else add(MeshBuilder.CreateSphere(`${id}_wing${sx}`, { diameterX: 0.6 * k * size, diameterY: 0.04 * k, diameterZ: 0.3 * k, segments: 6 }, scene), w, belly, sx * 0.28 * k * size, 0.04 * k, 0);
      wings.push(w);
    }
  }

  // the branch's mark (slice 3). lane/models-c (phase 5): on its own node when the body reads, so a new mark can grow in
  const markAt = reads ? node('mark', head, 0, 0, 0) : head;
  if (br === 'war') {
    for (const sx of [-1, 1]) {
      const h = add(MeshBuilder.CreateCylinder(`${id}_horn${sx}`, { diameterTop: 0, diameterBottom: 0.1 * k, height: (0.2 + 0.08 * spec.stage) * k, tessellation: 6 }, scene), markAt, horn, sx * 0.07 * k, 0.17 * k, 0.04 * k);
      h.rotation.z = -sx * 0.3; h.rotation.x = -0.25;
    }
  } else if (br === 'sage') {
    add(MeshBuilder.CreateSphere(`${id}_crest`, { diameter: (0.08 + 0.03 * spec.stage) * k, segments: 6 }, scene), markAt, glow, 0, (spec.shape === 'round' ? 0.44 : 0.24) * k, 0);
  }

  // slice 4's accessories (OFF until the owner picks them): a few primitives on the head or the neck
  if (spec.accessory && spec.accessory !== 'none') {
    const cloth = mat(scene, `acc_${spec.accessory}`, spec.accessory === 'scarf' ? '#dc2626' : spec.accessory === 'bow' ? '#ec4899' : spec.accessory === 'cap' ? '#2563eb' : '#facc15', { emissive: 0.1, spec: spec.accessory === 'bell' ? 0.8 : 0.1 });
    const top = spec.shape === 'round' ? 0.3 * k : 0.2 * k;
    if (spec.accessory === 'scarf') {
      const sc = add(MeshBuilder.CreateTorus(`${id}_scarf`, { diameter: 0.3 * k, thickness: 0.07 * k, tessellation: 16 }, scene), head, cloth, 0, spec.shape === 'round' ? -0.12 * k : -0.15 * k, -0.02 * k);
      sc.rotation.x = 0.25;
    } else if (spec.accessory === 'bow') {
      for (const sx of [-1, 1]) add(MeshBuilder.CreateSphere(`${id}_bow${sx}`, { diameterX: 0.12 * k, diameterY: 0.08 * k, diameterZ: 0.04 * k, segments: 6 }, scene), head, cloth, sx * 0.06 * k, top, 0.02 * k);
    } else if (spec.accessory === 'cap') {
      add(MeshBuilder.CreateCylinder(`${id}_cap`, { diameterTop: 0.2 * k, diameterBottom: 0.26 * k, height: 0.08 * k, tessellation: 14 }, scene), head, cloth, 0, top - 0.02 * k, 0);
      add(MeshBuilder.CreateBox(`${id}_brim`, { width: 0.2 * k, height: 0.015 * k, depth: 0.14 * k }, scene), head, cloth, 0, top - 0.05 * k, 0.14 * k);
    } else if (spec.accessory === 'bell') {
      add(MeshBuilder.CreateSphere(`${id}_bell`, { diameter: 0.08 * k, segments: 8 }, scene), head, cloth, 0, spec.shape === 'round' ? -0.16 * k : -0.2 * k, 0.12 * k);
    }
  }

  // lane/models-k (models pass phase 8, art.kaelorLine): the partner's last stage grows Kaelor's frame and its finish (kaelorLine.ts), before
  // the trim and the bake so both carry it; the sprout gains a tail node
  if (spec.kaelor && spec.stage >= 2) tail = growKaelorFrame({ scene, spec, k, hipY: hipAt, mass, meshes, add, node, pose, head, tail, wings, legs, body }).tail;
  const bellyMesh = meshes.find((m) => m.name === `${id}_belly`) ?? null;
  const drawn = trim ? mergeStill(meshes as Mesh[], id, bellyMesh) : meshes;
  const g: GardenBody = {
    root, pose, head, eyes, tail, legs, wings, k, shape: spec.shape, meshes: drawn, hipY: hipAt, belly: bellyMesh, bodyMat: body, eyeSlots,
    gait: (spec.gait ?? feel('art.creatureGait', ART_CREATURE_GAIT) >= 0.5) ? { st: newGait(), out: gaitOut(legs.length) } : null,
    face: faceParts ? { parts: faceParts, f: newFace(), p: newFacePose(), browY: faceParts.brows[0].position.y } : null,
    grow: null,
    dispose() {
      for (const sl of eyeSlots) sl.remove();
      for (const m of drawn) m.dispose();
      for (const n of [...legs, ...wings]) n.dispose(); tail?.dispose(); eyes.dispose(); head.dispose(); pose.dispose(); root.dispose();
      if (spec.ownMaterial) body.dispose();
    },
  };
  // lane/models-c (phase 5): one mesh a body (bodyBake.ts: the same parts, posed from the same nodes)
  if (bake) {
    // a bake that fails leaves the body as its parts (built untrimmed: one mesh a part, as the road and the tests build it)
    try { bakeGardenBody(scene, g, { ownMaterial: spec.ownMaterial }); g.baked = true; } catch (e) { console.warn('[FEL-MODELS] garden bake: the parts instead', e); }
  }
  if (reads && spec.growFrom != null && spec.growFrom < spec.stage) g.grow = startGrow(scene, g, spec, markAt === head ? null : markAt, glow);
  return g;
}

/** lane/models-c (phase 5): the evolution's easing — the body from the last stage's size, the parts it lacked from nothing, and a burst of
 *  the element's light (one sphere of its own, gone with the easing). */
function startGrow(scene: Scene, g: GardenBody, spec: BodySpec, mark: TransformNode | null, glow: StandardMaterial): GrowState {
  const from = Math.max(0, Math.round(spec.growFrom ?? 0));
  const parts: TransformNode[] = [];
  if (from < 2 && spec.stage >= 2 && (spec.shape !== 'strider')) parts.push(...g.wings);
  if (from < 1 && mark) parts.push(mark);
  for (const n of parts) n.scaling.setAll(0.001);
  const burstMat = new StandardMaterial(`sanct_${spec.id}_burst`, scene);
  burstMat.diffuseColor = Color3.Black(); burstMat.specularColor = Color3.Black();
  burstMat.emissiveColor = glow.emissiveColor.clone().scaleInPlace(1 / Math.max(0.01, Math.max(glow.emissiveColor.r, glow.emissiveColor.g, glow.emissiveColor.b)));
  burstMat.alpha = 0; burstMat.disableLighting = true; burstMat.backFaceCulling = false;
  const burst = MeshBuilder.CreateSphere(`sanct_${spec.id}_burst`, { diameter: 1, segments: 8 }, scene);
  burst.material = burstMat; burst.isPickable = false; burst.parent = g.root; burst.position.y = (g.hipY + 0.2 * g.k); burst.scaling.setAll(0.001);
  const base = g.dispose;
  g.dispose = () => { if (g.grow) endGrow(g); base(); };
  return { fromScale: stageScale(from) / g.k, t0: -1, parts, burst, burstMat };
}

function endGrow(g: GardenBody): void {
  const gr = g.grow;
  if (!gr) return;
  for (const n of gr.parts) n.scaling.setAll(1);
  gr.burst?.dispose(); gr.burstMat?.dispose();
  g.grow = null;
}

const smooth = (u: number): number => u * u * (3 - 2 * u);

/** lane/models-c (phase 5): this frame of an evolution (`t` the garden clock, `size` the root's scale without it). Allocation-free. */
function growStep(g: GardenBody, gr: GrowState, t: number, size: number): void {
  if (gr.t0 < 0) gr.t0 = t;
  const u = Math.min(1, Math.max(0, (t - gr.t0) / GROW_SEC));
  if (u >= 1) { g.root.scaling.setAll(size); endGrow(g); return; }
  const e = smooth(u);
  // a little past 1 at the end of the ease (a settle), then exactly 1
  const over = Math.sin(Math.PI * u) * 0.06 * u;
  g.root.scaling.setAll(size * (gr.fromScale + (1 - gr.fromScale) * e + over));
  const pe = smooth(Math.min(1, Math.max(0, (u - 0.25) / 0.6)));
  for (const n of gr.parts) n.scaling.setAll(Math.max(0.001, pe));
  if (gr.burst && gr.burstMat) {
    gr.burst.scaling.setAll(Math.max(0.001, (0.4 + 1.6 * u) * g.k * 1.4));
    gr.burstMat.alpha = 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.25));
  }
}

/**
 * lane/finish-p6 (sanctuary.bodyTrimOn): the parts that hang from the same node and share a material become one mesh — a head and its
 * ears, a strider's three crest feathers and its head, a leg and its foot, a pair of horns. Each part's place under its node is baked
 * into the merged mesh's vertices, and the merged mesh hangs from the same node, so it moves exactly as the parts did. A part alone in
 * its group stays as it is (the belly always: the growth look scales it on its own).
 */
function mergeStill(meshes: Mesh[], id: string, keep: AbstractMesh | null): AbstractMesh[] {
  const groups = new Map<string, Mesh[]>();
  for (const m of meshes) {
    const k = m === keep ? `keep:${m.uniqueId}` : `${m.parent?.uniqueId ?? 'none'}|${m.material?.uniqueId ?? 'none'}`;
    const g = groups.get(k);
    if (g) g.push(m); else groups.set(k, [m]);
  }
  const out: AbstractMesh[] = [];
  let n = 0;
  for (const g of groups.values()) {
    if (g.length < 2) { out.push(...g); continue; }
    const parent = g[0].parent as TransformNode | null;
    const material = g[0].material;
    for (const m of g) m.parent = null;   // its local place becomes its world place, which MergeMeshes bakes in
    const merged = Mesh.MergeMeshes(g, true, true, undefined, false, false);
    if (!merged) { for (const m of g) { m.parent = parent; out.push(m); } continue; }
    merged.name = `${id}_still${n++}`;
    merged.parent = parent;
    merged.material = material;
    merged.isPickable = false;
    out.push(merged);
  }
  return out;
}

/**
 * lane/finish-p6: what else poses a body this frame (absent = as before, exactly):
 *   look      the partner's growth look (growthLook.ts, sanctuary.growthShowOn): size, belly, bearing, wag, warmth, the line's lean
 *   headYaw   the care answer's look toward you (careAnswer.ts, sanctuary.careAnswerOn), on top of the act's own head pose
 *   pop       the care answer's squash-and-stretch (1 = none)
 */
export interface PoseExtra { look?: GrowthLook | null; headYaw?: number; pop?: number }

/** Pose a body for its act (`t` the garden clock, `actSec` the act's own, `speed` m/s on the ground). Allocation-free. */
export function animateBody(b: GardenBody, act: Act, t: number, actSec: number, speed: number, phase: number, x?: PoseExtra): void {
  const k = b.k, p = b.pose, h = b.head;
  p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); p.scaling.set(1, 1, 1);
  h.rotation.set(0, 0, 0);
  b.eyes.scaling.set(1, 1, 1);
  const look = x?.look ?? null;
  const spring = look ? look.spring : 1;
  const tt = t + phase;
  // the walk cycle
  if (b.gait) gaitPose(b, b.gait, tt, speed, look);   // lane/models-c (art.creatureGait): feet that plant, gait.ts
  else {
    const moving = Math.min(1, speed / 2);
    const freq = 4 + speed * 2.2;
    const swing = Math.sin(tt * freq) * 0.7 * moving;
    for (let i = 0; i < b.legs.length; i++) b.legs[i].rotation.x = (i % 2 === 0 ? swing : -swing) * (b.shape === 'quad' && i >= 2 ? -1 : 1);
    if (moving > 0.05) p.position.y = Math.abs(Math.sin(tt * freq)) * 0.05 * k * moving * (b.shape === 'round' ? 3 : 1) * spring;
  }
  // breathing
  p.scaling.y = 1 + Math.sin(tt * 2.1) * 0.025;
  if (b.gait) p.scaling.y *= b.gait.out.squash;   // lane/models-c: the hop's landing squash
  let wag = Math.sin(tt * 3) * 0.25, flap = Math.sin(tt * 1.5) * 0.08;
  // a blink every few seconds
  if ((tt % 4.3) < 0.12) b.eyes.scaling.y = 0.15;

  switch (act) {
    case 'sit':
      p.position.y = -0.1 * k; p.rotation.x = b.shape === 'quad' ? -0.22 : 0;
      for (const l of b.legs) l.rotation.x = b.shape === 'quad' ? 0.9 : 0;
      break;
    case 'sleep':
      p.position.y = -0.14 * k; p.scaling.y = 0.82 + Math.sin(tt * 1.2) * 0.03; p.rotation.z = 0.12;
      h.rotation.x = 0.45; b.eyes.scaling.y = 0.12; wag = 0; flap = 0;
      for (const l of b.legs) l.rotation.x = b.shape === 'quad' ? 1.2 : 0;
      break;
    case 'happy': case 'greet':
      if (act === 'happy') p.position.y = Math.abs(Math.sin(actSec * Math.PI * 2.4)) * 0.22 * k * spring;
      wag = Math.sin(tt * 16) * 0.6; flap = Math.sin(tt * 14) * 0.5;
      break;
    case 'pet':
      p.rotation.z = Math.sin(actSec * 14) * 0.12; b.eyes.scaling.y = 0.2; h.rotation.x = -0.15; wag = Math.sin(tt * 18) * 0.6;
      break;
    case 'eat':
      h.rotation.x = 0.35 + Math.sin(actSec * 12) * 0.15;
      break;
    case 'notice':
      h.rotation.x = -0.25; p.position.y = actSec < 0.25 ? Math.sin((actSec / 0.25) * Math.PI) * 0.12 * k : 0;
      break;
    case 'refuse':
      h.rotation.y = Math.sin(actSec * 9) * 0.55;
      break;
    case 'shy':
      p.rotation.x = -0.08; h.rotation.x = 0.12; wag = 0;
      break;
    case 'train':
      // lane/finish-p6 (sanctuary.trainOn): a drill — two quick hops, the second with a full spin, the tail up
      p.position.y = Math.abs(Math.sin(actSec * Math.PI * 2.5)) * 0.24 * k * spring;
      if (actSec > 0.4 && actSec < 0.8) p.rotation.y = ((actSec - 0.4) / 0.4) * Math.PI * 2;
      wag = Math.sin(tt * 14) * 0.5; flap = Math.sin(tt * 12) * 0.45;
      break;
    default: break;
  }
  if (look) {
    // lane/finish-p6 (sanctuary.growthShowOn): every care field the save records, on the body (growthLook.ts)
    wag *= look.wag; flap *= look.wag;
    h.rotation.x -= look.headLift;
    h.scaling.setAll(1 + 0.08 * look.crest);
    p.scaling.x *= 1 + 0.12 * look.mass; p.scaling.z *= 1 + 0.06 * look.mass;
    if (b.shape !== 'round') {
      const ls = 1 + 0.18 * look.legs;
      for (let i = 0; i < b.legs.length; i++) b.legs[i].scaling.y = b.gait ? b.legs[i].scaling.y * ls : ls;   // lane/models-c: the gait's lift kept
      p.position.y += b.hipY * (ls - 1);
    }
    b.belly?.scaling.set(look.belly, look.belly, 1 + (look.belly - 1) * 0.5);
    b.root.scaling.setAll(look.size);
    b.bodyMat.emissiveColor.copyFrom(b.bodyMat.diffuseColor).scaleInPlace(look.warmth);
  }
  if (b.face) poseFace(b.face.parts, b.eyes, facePose(faceFor(act, actSec, tt, b.face.f), b.face.p), k, b.face.browY);   // lane/models-c (phase 5)
  if (b.grow) growStep(b, b.grow, t, look ? look.size : 1);   // lane/models-c (phase 5): the evolution eased in
  if (x?.headYaw) h.rotation.y += x.headYaw;   // lane/finish-p6: the care answer's look toward you
  if (x?.pop !== undefined && x.pop !== 1) { p.scaling.y *= x.pop; const w = 1 / Math.sqrt(x.pop); p.scaling.x *= w; p.scaling.z *= w; }
  if (b.tail) b.tail.rotation.y = wag;
  for (let i = 0; i < b.wings.length; i++) b.wings[i].rotation.z = (i === 0 ? -1 : 1) * flap;
}

/**
 * lane/models-c (art.creatureGait, models pass phase 3): the planted gait's frame (gait.ts) on the body's nodes. The heading and the
 * world scale are read from the root's world matrix (last frame's: a turn's rate, not its angle, is what is used), so the garden and the
 * road need no new argument. Allocation-free.
 */
function gaitPose(b: GardenBody, g: { st: GaitState; out: GaitOut }, t: number, speed: number, look: GrowthLook | null): void {
  const w = b.root.getWorldMatrix().m;
  const size = Math.hypot(w[8], w[9], w[10]) || 1;
  const ls = look && b.shape !== 'round' ? 1 + 0.18 * look.legs : 1;
  const L = b.shape === 'round' ? 0.1 * b.k : b.hipY * ls;
  gaitStep(g.st, g.out, b.shape, t, speed, Math.atan2(w[8], w[10]), L, size);
  const o = g.out, p = b.pose;
  for (let i = 0; i < b.legs.length; i++) { b.legs[i].rotation.x = o.angle[i]; b.legs[i].scaling.y = o.lift[i]; }
  p.position.y = o.y; p.position.z = o.z;
  p.rotation.z = o.lean;
  b.head.rotation.y = o.headYaw;
}

