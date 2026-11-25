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
}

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
  const hex = spec.tint ?? ELEMENT_BODY[spec.element] ?? '#a3a3a3';
  const key = spec.tint ? `t${spec.tint.slice(1)}` : spec.element;
  const body = mat(scene, `body_${key}`, hex, { emissive: 0.08 });
  const belly = mat(scene, `belly_${key}`, lighter(hex, 0.5), { emissive: 0.05 });
  const eye = mat(scene, 'eye', '#111827', { spec: 0.6 });
  const shine = mat(scene, 'shine', '#ffffff', { emissive: 1 });
  const horn = mat(scene, 'horn', '#efe6d2');
  const glow = mat(scene, `glow_${spec.element}`, lighter(hex, 0.25), { emissive: 0.9 });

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

  if (spec.shape === 'quad') {
    const hipY = 0.32 * k * legLen;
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
      legs.push(leg);
    }
    tail = node('tail', pose, 0, hipY + 0.22 * k, -0.38 * k);
    const t = add(MeshBuilder.CreateCylinder(`${id}_tail`, { diameterTop: 0.03 * k, diameterBottom: 0.1 * k, height: 0.32 * k, tessellation: 6 }, scene), tail, body, 0, 0.12 * k, -0.08 * k);
    t.rotation.x = -0.6;
  } else if (spec.shape === 'strider') {
    const hipY = 0.55 * k * legLen;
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
      add(MeshBuilder.CreateSphere(`${id}_wing${sx}`, { diameterX: 0.5 * k * size, diameterY: 0.05 * k, diameterZ: 0.3 * k, segments: 6 }, scene), w, body, sx * 0.22 * k * size, 0, -0.04 * k);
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
  for (const sx of [-1, 1]) {
    add(MeshBuilder.CreateSphere(`${id}_eye${sx}`, { diameter: eyeR * 2 * k, segments: 6 }, scene), eyes, eye, sx * eyeAt.x * k, eyeAt.y * k, eyeAt.z * k);
    add(MeshBuilder.CreateSphere(`${id}_shine${sx}`, { diameter: eyeR * 0.7 * k, segments: 4 }, scene), eyes, shine, sx * eyeAt.x * k + 0.015 * k, eyeAt.y * k + 0.02 * k, eyeAt.z * k + eyeR * 0.8 * k);
  }

  // wings from stage 2 on the four-legged and the round bodies (the strider has its own)
  if (spec.stage >= 2 && spec.shape !== 'strider') {
    const size = br === 'swift' ? 1.4 : 1;
    const wy = spec.shape === 'quad' ? 0.32 * k * legLen + 0.32 * k : 0.5 * k;
    for (const sx of [-1, 1]) {
      const w = node(`wing${sx}`, pose, sx * 0.18 * k, wy, -0.02 * k);
      add(MeshBuilder.CreateSphere(`${id}_wing${sx}`, { diameterX: 0.6 * k * size, diameterY: 0.04 * k, diameterZ: 0.3 * k, segments: 6 }, scene), w, belly, sx * 0.28 * k * size, 0.04 * k, 0);
      wings.push(w);
    }
  }

  // the branch's mark (slice 3)
  if (br === 'war') {
    for (const sx of [-1, 1]) {
      const h = add(MeshBuilder.CreateCylinder(`${id}_horn${sx}`, { diameterTop: 0, diameterBottom: 0.07 * k, height: (0.14 + 0.06 * spec.stage) * k, tessellation: 6 }, scene), head, horn, sx * 0.07 * k, 0.17 * k, 0.04 * k);
      h.rotation.z = -sx * 0.3; h.rotation.x = -0.25;
    }
  } else if (br === 'sage') {
    add(MeshBuilder.CreateSphere(`${id}_crest`, { diameter: (0.08 + 0.03 * spec.stage) * k, segments: 6 }, scene), head, glow, 0, (spec.shape === 'round' ? 0.44 : 0.24) * k, 0);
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

  return {
    root, pose, head, eyes, tail, legs, wings, k, shape: spec.shape, meshes,
    dispose() { for (const m of meshes) m.dispose(); for (const n of [...legs, ...wings]) n.dispose(); tail?.dispose(); eyes.dispose(); head.dispose(); pose.dispose(); root.dispose(); },
  };
}

/** Pose a body for its act (`t` the garden clock, `actSec` the act's own, `speed` m/s on the ground). Allocation-free. */
export function animateBody(b: GardenBody, act: Act, t: number, actSec: number, speed: number, phase: number): void {
  const k = b.k, p = b.pose, h = b.head;
  p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); p.scaling.set(1, 1, 1);
  h.rotation.set(0, 0, 0);
  b.eyes.scaling.set(1, 1, 1);
  const tt = t + phase;
  // the walk cycle
  const moving = Math.min(1, speed / 2);
  const freq = 4 + speed * 2.2;
  const swing = Math.sin(tt * freq) * 0.7 * moving;
  for (let i = 0; i < b.legs.length; i++) b.legs[i].rotation.x = (i % 2 === 0 ? swing : -swing) * (b.shape === 'quad' && i >= 2 ? -1 : 1);
  if (moving > 0.05) p.position.y = Math.abs(Math.sin(tt * freq)) * 0.05 * k * moving * (b.shape === 'round' ? 3 : 1);
  // breathing
  p.scaling.y = 1 + Math.sin(tt * 2.1) * 0.025;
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
      if (act === 'happy') p.position.y = Math.abs(Math.sin(actSec * Math.PI * 2.4)) * 0.22 * k;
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
    default: break;
  }
  if (b.tail) b.tail.rotation.y = wag;
  for (let i = 0; i < b.wings.length; i++) b.wings[i].rotation.z = (i === 0 ? -1 : 1) * flap;
}
