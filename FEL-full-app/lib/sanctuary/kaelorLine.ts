/**
 * THE KAELOR LINE, IN-ENGINE (lane/models-k, models pass phase 8; docs/MODELS-PASS-AUDIT.md §5 phase 8, F9; the owner's call 1 = A,
 * 2026-12-22, docs/OWNER-DECISIONS.md "the models pass: Kaelor").
 *
 * Kaelor is not a creature of its own: it is the last, flying stage every partner grows into. At stage 2 a PARTNER (the creature the
 * player raises; never a resident or a Coast visitor) grows Kaelor's frame in its own colours and with its own head:
 *
 *   wings     two broad wings swept back, a membrane over three finger bones (reads.ts membraneWing), in place of the stage's own
 *   tail      a long tapering tail ending in a fin (the sprout, which had none, grows one)
 *   horn      one swept horn on the brow (the War line's twin horns stay beside it)
 *   plate     a light chest plate
 *
 * and a FINISH on that frame, which the Sanctuary's care picks (call 2: the care, not the player), once its chapter has opened it:
 *
 *   ember   the War line (power, fire)      glowing ember veins along the wing bones, the wings and the tail; a bigger horn
 *   sand    the Swift line (hang time)      longer, pale wings; sand-gold banding on the wings, the back and the tail
 *   tide    the Sage line (water, fins)     fins at the elbows and along the tail; a water-blue sheen on the wings and the back
 *   court   no line ahead (climbing)        claws on every foot; crisp painted court lines across the wings
 *
 * Ember and Court are open from the start (assumption, the audit's §9); Sand opens with Chapter 6 and Tide with Chapter 7 (the card).
 * A line whose finish is not open yet shows the bare frame. Names stay [PLACEHOLDER]: "Kaelor" and the finish names are working ids,
 * never shown in game text by this file.
 *
 * Built from the garden body's own parts at build time (body.ts calls growKaelorFrame from ONE hook, before the trim and the bake), so
 * the one-mesh bake (bodyBake.ts), the trim's merge, the growth look, the planted gait and the evolution's ease all carry it unchanged.
 * Knob art.kaelorLine: 0 = no partner grows the frame (today exactly: the callers pass no `kaelor` and the hook never runs).
 */

import { Color3, Mesh, MeshBuilder, StandardMaterial, Vector3, type AbstractMesh, type Scene, type TransformNode } from '@babylonjs/core';
import type { AdventureSave } from '@/lib/babylon/adventure/contracts';
import { feel } from '@/lib/feel-panel/feel';
import type { Branch, BodySpec } from './body';
import { membraneWing, type AddNode, type AddPart } from './reads';

/** art.kaelorLine: 1 = a partner at stage 2 grows Kaelor's frame and its line's finish; 0 = as before. Ships 0 (coordinator, 2026-12-22): the
 *  `sanctuary` phone row holds in every finish (docs/FEEL-PANEL.md "models-k"), but on the evidence sheets the wings read as
 *  thin sticks, not wings. Off until the frame reads as Kaelor and the owner has seen it. */
export const ART_KAELOR_LINE = 0;
export function kaelorLineOn(): boolean { return feel('art.kaelorLine', ART_KAELOR_LINE) >= 0.5; }

export type KaelorFinish = 'ember' | 'sand' | 'tide' | 'court';
export const KAELOR_FINISHES: readonly KaelorFinish[] = ['ember', 'sand', 'tide', 'court'];

/** The care line's finish (call 2: the care picks it). No line ahead = Court. */
export const FINISH_OF_LINE: Readonly<Record<Branch | 'none', KaelorFinish>> = { war: 'ember', swift: 'sand', sage: 'tide', none: 'court' };

/** The chapter that opens each finish (null: open from the start). Sand Ch6 and Tide Ch7 are the card's; Ember and Court from the
 *  start is an assumption (the card names no chapter for them). Story ids are `chNN` (story/ch2.ts: 'ch02'). */
export const FINISH_OPENS: Readonly<Record<KaelorFinish, string | null>> = { ember: null, court: null, sand: 'ch06', tide: 'ch07' };

/** What a body needs to grow the frame: the finishes the story has opened. Absent/null on a BodySpec = no frame. */
export interface KaelorSpec { opened: readonly KaelorFinish[] }

type Story = Pick<AdventureSave['story'], 'chapterId' | 'flags'>;

const chapterNo = (id: string | null | undefined): number => { const m = /^ch(\d+)$/.exec(id ?? ''); return m ? Number(m[1]) : NaN; };

/** Has the story reached chapter `id` (it is the current chapter, it is done, or a later chapter is current or done)? Pure. */
export function chapterReached(story: Story | null | undefined, id: string): boolean {
  if (!story) return false;
  const want = chapterNo(id);
  if (story.chapterId === id || story.flags?.[`chapter.${id}.done`] === true) return true;
  if (!Number.isFinite(want)) return false;
  if (chapterNo(story.chapterId) >= want) return true;
  for (const [k, v] of Object.entries(story.flags ?? {})) {
    const m = /^chapter\.(ch\d+)\.done$/.exec(k);
    if (m && v === true && chapterNo(m[1]) >= want) return true;
  }
  return false;
}

/** The finishes this story has opened. Pure. */
export function openedFinishes(story: Story | null | undefined): KaelorFinish[] {
  return KAELOR_FINISHES.filter((f) => { const ch = FINISH_OPENS[f]; return ch === null || chapterReached(story, ch); });
}

/** The finish a body shows: its line's, if that is open; else null (the bare frame). Pure. */
export function finishFor(branch: Branch | null | undefined, opened: readonly KaelorFinish[]): KaelorFinish | null {
  const f = FINISH_OF_LINE[branch ?? 'none'];
  return opened.includes(f) ? f : null;
}

/** The hook the callers spread into a PARTNER's BodySpec: null with the knob at 0 (no frame, today exactly). */
export function kaelorFor(story: Story | null | undefined): KaelorSpec | null {
  return kaelorLineOn() ? { opened: openedFinishes(story) } : null;
}

// ── the frame ───────────────────────────────────────────────────────────────────────────────────────────────────────────

type Shape = BodySpec['shape'];

/** Per shape, in body scale k: a wing's span from its shoulder, the tail's length, the brow horn's place on the head. [new, this lane]
 *  The spans and tails are held so the grown body stays inside the road capsule's reach (1.05 m, creatureBody.test.ts) in every finish. */
export const FRAME: Readonly<Record<Shape, { span: number; tail: number; tailR: number; horn: readonly [number, number, number] }>> = {
  quad: { span: 0.68, tail: 0.48, tailR: 0.065, horn: [0, 0.15, 0.1] },
  strider: { span: 0.66, tail: 0.55, tailR: 0.05, horn: [0, 0.13, 0.07] },
  round: { span: 0.62, tail: 0.5, tailR: 0.065, horn: [0, 0.17, 0.12] },
};
/** The wings' sweep back and lift (rad): raised in a V so the membrane shows its face to the side and to the play camera above.
 *  [new, this lane] */
export const SWEEP = 0.32, LIFT = 0.5;
/** Sand's longer wings; Ember's bigger horn. [new, this lane] */
export const SAND_SPAN = 1.15, EMBER_HORN = 1.5;

/** Everything the hook hands over from buildGardenBody (body.ts), at the point the parts are built and not yet merged or baked. */
export interface FrameCtx {
  scene: Scene;
  spec: Pick<BodySpec, 'id' | 'shape' | 'stage' | 'branch' | 'kaelor'>;
  k: number;
  /** body.ts's hip height (the legs' length) and the War line's mass. */
  hipY: number;
  mass: number;
  meshes: AbstractMesh[];
  add: AddPart;
  node: AddNode;
  pose: TransformNode;
  head: TransformNode;
  tail: TransformNode | null;
  wings: TransformNode[];
  legs: TransformNode[];
  /** The body's colour material (its colour is the frame's). */
  body: StandardMaterial;
}

export interface FrameOut { tail: TransformNode; finish: KaelorFinish | null; added: number }

const mats = new WeakMap<Scene, Map<string, StandardMaterial>>();
function mat(scene: Scene, hex: string, emissive = 0, spec = 0.12): StandardMaterial {
  let m = mats.get(scene);
  if (!m) { m = new Map(); mats.set(scene, m); }
  const key = `${hex}_${emissive}_${spec}`;
  const have = m.get(key);
  if (have && scene.materials.includes(have)) return have;   // (a material disposed with an own-material body is rebuilt)
  const s = new StandardMaterial(`sanct_kaelor_${hex.slice(1)}_${emissive}`, scene);
  s.diffuseColor = Color3.FromHexString(hex);
  s.specularColor = new Color3(spec, spec, spec);
  if (emissive) s.emissiveColor = Color3.FromHexString(hex).scale(emissive);
  m.set(key, s);
  return s;
}
const mix = (a: string, b: string, t: number): string => Color3.Lerp(Color3.FromHexString(a), Color3.FromHexString(b), t).toHexString();

/** The finish's colours on the frame (each a hex; `glow` the emissive share). Pure. */
export function finishPalette(bodyHex: string, finish: KaelorFinish | null): { bone: string; boneGlow: number; skin: string; plate: string; horn: string; mark: string; markGlow: number } {
  const base = { bone: bodyHex, boneGlow: 0, skin: mix(bodyHex, '#ffffff', 0.35), plate: mix(bodyHex, '#ffffff', 0.7), horn: '#e8c766', mark: '#ffffff', markGlow: 0 };
  switch (finish) {
    case 'ember': return { ...base, bone: '#ff7a1a', boneGlow: 0.9, skin: mix(bodyHex, '#2a0a04', 0.6), plate: mix(bodyHex, '#fde2c4', 0.65), mark: '#ff9a3c', markGlow: 0.9 };
    case 'sand': return { ...base, bone: '#d4a017', skin: '#f3e3b5', plate: '#f8efd8', mark: '#d4a017', markGlow: 0.1 };
    case 'tide': return { ...base, skin: mix(bodyHex, '#0ea5e9', 0.55), plate: mix(bodyHex, '#cffafe', 0.7), mark: '#22d3ee', markGlow: 0.2 };
    case 'court': return { ...base, bone: mix(bodyHex, '#1f2937', 0.5), plate: '#e2e8f0', mark: '#f8fafc', markGlow: 0.25 };
    default: return base;
  }
}

/** The torso as body.ts builds it (centre height, half sizes), per shape, in k (the War line's mass widens and deepens it). Pure. */
function torso(shape: Shape, hipY: number, k: number, mass: number): { cy: number; hx: number; hy: number; hz: number; cz: number } {
  if (shape === 'quad') return { cy: hipY + 0.16 * k, hx: 0.25 * k * mass, hy: 0.22 * k * mass, hz: 0.4 * k, cz: 0 };
  if (shape === 'strider') return { cy: hipY + 0.2 * k, hx: 0.21 * k * mass, hy: 0.28 * k * mass, hz: 0.25 * k, cz: 0 };
  return { cy: 0.33 * k, hx: 0.33 * k * mass, hy: 0.29 * k * mass, hz: 0.31 * k, cz: 0 };
}

/** A point at angle `a` (rad back from straight out) and radius `r` in a wing's space (sx = -1 left, 1 right). */
const wingPt = (sx: number, a: number, r: number, y: number): Vector3 => new Vector3(sx * Math.cos(a) * r, y, -Math.sin(a) * r);

/** Dispose every part under a node (not the node: the body keeps posing it) and drop them from `meshes`. */
function clearUnder(n: TransformNode, meshes: AbstractMesh[]): void {
  for (const c of n.getChildren(undefined, true).slice()) c.dispose(false, false);
  for (let i = meshes.length - 1; i >= 0; i--) if (meshes[i].isDisposed()) meshes.splice(i, 1);
}

/**
 * Grow Kaelor's frame and its finish on a body being built (body.ts's hook). Replaces the stage's wings and tail with the frame's, adds
 * the horn and the plate, then the finish's parts. Returns the tail node (new on the sprout) and the finish shown. Build time only.
 */
export function growKaelorFrame(c: FrameCtx): FrameOut {
  const { scene, k, add, node, meshes } = c;
  const shape = c.spec.shape;
  const id = `${c.spec.id}_k`;
  const finish = finishFor(c.spec.branch, c.spec.kaelor?.opened ?? []);
  const pal = finishPalette(c.body.diffuseColor.toHexString(), finish);
  const F = FRAME[shape];
  const before = meshes.length;
  const bone = mat(scene, pal.bone, pal.boneGlow);
  const skin = mat(scene, pal.skin, 0.04);
  const mark = mat(scene, pal.mark, pal.markGlow);
  const tube = (name: string, parent: TransformNode, pts: Vector3[], r: number, m: StandardMaterial): void => {
    add(MeshBuilder.CreateTube(`${id}_${name}`, { path: pts, radius: r, tessellation: 5, cap: Mesh.CAP_ALL }, scene), parent, m, 0, 0, 0);
  };
  const t0 = torso(shape, c.hipY, k, c.mass);

  // the wings: swept back and lifted, a membrane over three finger bones, on the stage's own wing nodes (the flap and the ease keep them)
  const span = F.span * k * (finish === 'sand' ? SAND_SPAN : 1);
  for (let i = 0; i < c.wings.length; i++) {
    const sx = i === 0 ? -1 : 1, w = c.wings[i];
    clearUnder(w, meshes);
    const s = node(`kwing${sx}`, w, 0, 0.02 * k, 0);
    s.rotation.y = sx * SWEEP; s.rotation.z = sx * LIFT;
    membraneWing(scene, id, sx, s, span, k, add, node, bone, skin);
    const y = 0.018 * k;   // just above the skin (reads.ts lays it at 0.01 k)
    if (finish === 'ember') {
      // ember veins: two glowing lines through the membrane between the bones
      for (const [a, r] of [[0.37, 0.58], [0.87, 0.46]] as const) tube(`vein${sx}${a}`, s, [wingPt(sx, a, 0.08 * span, y), wingPt(sx, a + 0.05, 0.3 * span, y), wingPt(sx, a, r * span, y)], 0.007 * k, mark);
    } else if (finish === 'sand') {
      // sand-gold banding: two bands across the membrane
      for (const r of [0.3, 0.48]) { const pts: Vector3[] = []; for (let j = 0; j <= 6; j++) pts.push(wingPt(sx, 0.12 + j / 6, r * span, y)); tube(`band${sx}${r}`, s, pts, 0.012 * k, mark); }
    } else if (finish === 'court') {
      // court lines: two straight lines and a three-point arc, crisp and white
      for (const [a, r] of [[0.37, 0.6], [0.87, 0.48]] as const) tube(`line${sx}${a}`, s, [wingPt(sx, a, 0.1 * span, y), wingPt(sx, a, r * span, y)], 0.006 * k, mark);
      const arc: Vector3[] = []; for (let j = 0; j <= 8; j++) arc.push(wingPt(sx, 0.12 + j / 8, 0.4 * span, y));
      tube(`arc${sx}`, s, arc, 0.006 * k, mark);
    }
  }

  // the tail: long, tapering, ending in a fin; the sprout grows a tail node of its own
  let tail = c.tail;
  if (tail) clearUnder(tail, meshes);
  else tail = node('ktail', c.pose, 0, t0.cy - 0.1 * k, -t0.hz + 0.03 * k);
  const L = F.tail * k, r0 = F.tailR * k;
  const path = [new Vector3(0, 0, 0), new Vector3(0, 0.04 * L, -0.35 * L), new Vector3(0, 0.04 * L, -0.7 * L), new Vector3(0, 0.14 * L, -L)];
  const rAt = (u: number): number => r0 * (1 - 0.75 * u);
  add(MeshBuilder.CreateTube(`${id}_tail`, { path, radiusFunction: (j: number) => rAt(j / (path.length - 1)), tessellation: 8, cap: Mesh.CAP_ALL }, scene), tail, c.body, 0, 0, 0);
  const fin = add(MeshBuilder.CreateSphere(`${id}_fin`, { diameterX: 0.2 * k, diameterY: 0.025 * k, diameterZ: 0.17 * k, segments: 6 }, scene), tail, skin, 0, 0.14 * L, -L - 0.03 * k);
  fin.rotation.x = -0.15;
  if (finish === 'ember') tube('tailvein', tail, path.map((p, j) => p.add(new Vector3(0, rAt(j / (path.length - 1)) * 0.95, 0))), 0.008 * k, mark);
  else if (finish === 'sand') {
    for (const u of [0.3, 0.55, 0.8]) {
      const at = u < 0.35 ? Vector3.Lerp(path[0], path[1], u / 0.35) : u < 0.7 ? Vector3.Lerp(path[1], path[2], (u - 0.35) / 0.35) : Vector3.Lerp(path[2], path[3], (u - 0.7) / 0.3);
      const ring = add(MeshBuilder.CreateTorus(`${id}_ring${u}`, { diameter: rAt(u) * 2.05, thickness: 0.016 * k, tessellation: 12 }, scene), tail, mark, at.x, at.y, at.z);
      ring.rotation.x = Math.PI / 2;
    }
  } else if (finish === 'tide') {
    for (const [u, h] of [[0.45, 0.1], [0.75, 0.08]] as const) {
      const at = Vector3.Lerp(path[1], path[3], (u - 0.35) / 0.65);
      const f = add(MeshBuilder.CreateSphere(`${id}_tfin${u}`, { diameterX: 0.016 * k, diameterY: h * k, diameterZ: 0.12 * k, segments: 5 }, scene), tail, mark, at.x, at.y + rAt(u) + h * k * 0.3, at.z);
      f.rotation.x = -0.5;
    }
  }

  // the brow horn (swept back), bigger on Ember
  const hornMat = mat(scene, pal.horn, 0.08, 0.4);
  const hs = finish === 'ember' ? EMBER_HORN : 1;
  const horn = add(MeshBuilder.CreateCylinder(`${id}_horn`, { diameterTop: 0, diameterBottom: 0.07 * k * hs, height: 0.2 * k * hs, tessellation: 8 }, scene), c.head, hornMat, F.horn[0] * k, F.horn[1] * k + 0.06 * k * (hs - 1), F.horn[2] * k);
  horn.rotation.x = -0.6;

  // the chest plate: a light shell on the chest (the sprout's on its belly, under the face)
  const plateMat = mat(scene, pal.plate, 0.05, 0.3);
  const plateAt = shape === 'quad' ? { y: t0.cy - 0.02 * k, z: t0.hz * 0.78, w: 0.3, h: 0.22, tilt: -0.5 }
    : shape === 'strider' ? { y: t0.cy + 0.02 * k, z: t0.hz * 0.82, w: 0.26, h: 0.3, tilt: -0.2 }
      : { y: t0.cy - 0.17 * k, z: t0.hz * 0.78, w: 0.3, h: 0.16, tilt: 0.5 };
  const plate = add(MeshBuilder.CreateSphere(`${id}_plate`, { diameterX: plateAt.w * k * c.mass, diameterY: plateAt.h * k, diameterZ: 0.07 * k, segments: 8 }, scene), c.pose, plateMat, 0, plateAt.y, plateAt.z);
  plate.rotation.x = plateAt.tilt;

  // the finish on the body
  const back = (n: number, x: number): Vector3[] => {
    // a line over the back's curve at a fixed x, from the shoulders to the hips
    const pts: Vector3[] = [];
    for (let j = 0; j <= n; j++) {
      const z = t0.cz + t0.hz * (0.6 - 1.2 * (j / n));
      const s = 1 - (z / t0.hz) ** 2 - (x / t0.hx) ** 2;
      pts.push(new Vector3(x, t0.cy + t0.hy * Math.sqrt(Math.max(0, s)) + 0.006 * k, z));
    }
    return pts;
  };
  if (finish === 'tide') tube('sheen', c.pose, back(6, 0), 0.02 * k, mat(scene, '#a5f3fc', 0.25));
  if (finish === 'sand') {
    // three sand-gold bands across the back
    for (const zf of [0.25, 0, -0.25]) {
      const z = t0.hz * zf, pts: Vector3[] = [];
      for (let j = 0; j <= 6; j++) {
        const x = t0.hx * 0.8 * (-1 + (2 * j) / 6);
        const s = 1 - (z / t0.hz) ** 2 - (x / t0.hx) ** 2;
        pts.push(new Vector3(x, t0.cy + t0.hy * Math.sqrt(Math.max(0, s)) + 0.006 * k, z));
      }
      tube(`bband${zf}`, c.pose, pts, 0.014 * k, mark);
    }
  }
  if (finish === 'ember') tube('backvein', c.pose, back(6, 0), 0.008 * k, mark);
  if (finish === 'tide' || finish === 'court') {
    for (let i = 0; i < c.legs.length; i++) {
      const leg = c.legs[i], sx = i % 2 === 0 ? -1 : 1;
      const legLen = shape === 'round' ? 0.08 * k : c.hipY;
      if (finish === 'tide' && i < 2) {
        // fins at the elbows (the front legs; the strider's and the sprout's two)
        const f = add(MeshBuilder.CreateSphere(`${id}_efin${i}`, { diameterX: 0.014 * k, diameterY: 0.1 * k, diameterZ: 0.12 * k, segments: 5 }, scene), leg, mark, sx * 0.065 * k, -legLen * 0.4, -0.05 * k);
        f.rotation.x = 0.5;
      }
      if (finish === 'court') {
        // climbing claws: three on each foot
        const tipY = shape === 'round' ? -0.07 * k : -legLen + 0.025 * k;
        const tipZ = shape === 'quad' ? 0.12 * k : shape === 'strider' ? 0.15 * k : 0.12 * k;
        for (const dx of [-0.035, 0, 0.035]) {
          const cl = add(MeshBuilder.CreateCylinder(`${id}_claw${i}${dx}`, { diameterTop: 0, diameterBottom: 0.024 * k, height: 0.06 * k, tessellation: 5 }, scene), leg, mat(scene, '#1f2937', 0, 0.3), dx * k, tipY, tipZ);
          cl.rotation.x = Math.PI / 2 + 0.4;
        }
      }
    }
  }
  return { tail, finish, added: meshes.length - before };
}
