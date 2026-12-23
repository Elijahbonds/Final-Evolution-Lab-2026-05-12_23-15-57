/**
 * FOES AND BOSSES THAT MOVE (lane/models-c, models pass phase 4; docs/MODELS-PASS-AUDIT.md §5 phase 4, F4). In-engine stand-ins, built in
 * code from ART-PROMPTS §3b's own words, for the story's boxes and capsules until the art agent's files arrive:
 *
 *   brute        stacked stone with a banner on its back (Stonebanner, the mid-boss, the same body bigger, with a red mantle and a shield across its chest)
 *   skitter      a small hopping critter of brambles
 *   caster       a robed figure with a floating orb it charges
 *   flyer        a darting wind sprite with two fins; a Glint (a light flyer) is a soft glowing orb with two ribbon trails
 *   swarm        a round little blob with big eyes on stubby feet
 *   boss         the Stillwarden: an ancient gatekeeper of carved stone and moss, its two weak points glowing cores SET IN ITS SURFACE
 *                where the def puts them (combat/bosses/defs.ts weakPoints; today they are drawn inside its capsule, F4). The body is
 *                shaped round them; they never move.
 *
 * Each is ONE mesh (lib/sanctuary/bodyBake.ts bakeParts: the parts vertex-coloured, placed each frame from their nodes), so a foe costs
 * a phone no more draws than its placeholder (§5 phase 4's bar), and drawn inside the capsule the game tests against (foeBodies.test.ts
 * pins it, and that each weak point's centre is outside the body's solids, facing out). It moves from its def's own timings, read from
 * the combat system each frame, no number changed: the tell (the telegraph's wind-up, t01 over tellSec) a wind-up lean, the strike a
 * lunge, the recovery its recoverSec, a flinch when it is hit, legs that fold when it falls (the mode still lays a downed body down).
 * Chapter 2's storm tint still paints them: a material set from outside turns the vertex colours off, so the storm grey reads as before.
 *
 * Knob `art.foeBodiesV1` 0 = view.ts's primitives exactly. A body that will not build falls back to them.
 */

import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, type Mesh, type Observer, type Scene } from '@babylonjs/core';
import type { AdventureActor } from '../contracts';
import type { MonsterArchetype } from '../combat/monsters/defs';
import { MONSTERS } from '../combat/monsters/defs';
import { PLACEHOLDER_BOSS } from '../combat/bosses/defs';
import { feel } from '@/lib/feel-panel/feel';
import { bakeParts } from '@/lib/sanctuary/bodyBake';
import type { PlaceholderBody } from './view';

/** art.foeBodiesV1: 1 = the stand-ins that move; 0 = the primitives exactly as before. */
export const ART_FOE_BODIES_V1 = 1;   // lane/creature-size: 0 -> 1 (owner 2026-12-22, "Scale up, then on")
export function foeBodiesV1On(): boolean { return feel('art.foeBodiesV1', ART_FOE_BODIES_V1) >= 0.5; }

export type FoeKind = MonsterArchetype | 'boss';
/** What the body reads of an attack each frame (combat/index.ts telegraphOf: null when not attacking). */
export interface FoeTell { phase: 'windup' | 'strike'; t01: number; attackId: string }
export type FoeTellSource = (id: string) => FoeTell | null;

// ── the shapes, as data (pure: the tests read them) ───────────────────────────────────────────────────────────────────

export type SolidKind = 'box' | 'sphere' | 'cyl' | 'cone';
/** One primitive: its node, its centre and size under that node (m; a cylinder or cone: [bottom diameter, height, top diameter]),
 *  an optional turn (rad), its colour key; `weak` = a weak point (drawn, never counted as the body). */
export interface Solid { kind: SolidKind; node: string; c: [number, number, number]; s: [number, number, number]; rot?: [number, number, number]; col: string; weak?: boolean }
/** A node: its parent ('pose' is the body's pose; 'still' hangs from the pose and never moves), its place under it. */
export interface FoeNode { name: string; parent: string; at: [number, number, number] }
export interface FoeShape { nodes: FoeNode[]; solids: Solid[]; palette: Record<string, { hex: string; glow?: number }> }

/** lane/creature-size: Stonebanner's own colours (a mid-boss, h >= 3): its box was loud red and its first stand-in, brown stone with a small
 *  banner, read quieter; the stone is lighter so the red stands off it, the red brighter. From '#78716c' / '#7f1d1d'. */
const STONE_BIG = '#8f867d', BANNER_RED = '#b91c1c';
const STONE = '#78716c', STONE_DK = '#57534e', MOSS = '#4d7c0f', AMBER = '#f59e0b', EYE = '#fde68a';

/** The stand-in's shape for an archetype at its capsule (r, h); `light` a Glint; `big` a mid-boss. Pure. */
export function foeShape(kind: FoeKind, r: number, h: number, o: { light?: boolean; accent?: string } = {}): FoeShape {
  const nodes: FoeNode[] = [{ name: 'body', parent: 'pose', at: [0, 0, 0] }];
  const solids: Solid[] = [];
  const node = (name: string, parent: string, x: number, y: number, z: number) => { nodes.push({ name, parent, at: [x, y, z] }); };
  const add = (kind2: SolidKind, n: string, c: [number, number, number], s: [number, number, number], col: string, rot?: [number, number, number], weak?: boolean) => {
    solids.push({ kind: kind2, node: n, c, s, col, ...(rot ? { rot } : {}), ...(weak ? { weak } : {}) });
  };
  const accent = o.accent ?? '#7f1d1d';
  const palette: FoeShape['palette'] = { stone: { hex: STONE }, dark: { hex: STONE_DK }, moss: { hex: MOSS }, accent: { hex: accent }, eye: { hex: EYE, glow: 0.9 }, weak: { hex: AMBER, glow: 0.9 } };
  if (kind === 'brute') {
    // stacked stone, broad: legs 0–0.34 h, the torso to 0.83 h, the head to 0.99 h, a wide banner behind it to the capsule's top; a mid-boss
    // (h >= 3) wears a red mantle and carries a red shield. lane/creature-size: rebuilt to fill the box it replaces, still inside the capsule.
    const big = h >= 3;
    if (big) { palette.stone = { hex: STONE_BIG }; palette.accent = { hex: BANNER_RED }; }
    nodes[0].at = [0, 0.34 * h, 0];
    for (const sx of [-1, 1]) {
      node(`leg${sx}`, 'pose', sx * 0.4 * r, 0.34 * h, 0);
      add('box', `leg${sx}`, [0, -0.15 * h, 0], [0.56 * r, 0.3 * h, 0.86 * r], 'dark');
      node(`foot${sx}`, `leg${sx}`, 0, -0.3 * h, 0);   // its own node: it stays flat while the leg swings, so it never digs in
      add('box', `foot${sx}`, [0, 0, 0], [0.42 * r, 0.08 * h, 1.56 * r], 'stone');
    }
    add('box', 'body', [0, 0.08 * h, 0], [1.2 * r, 0.18 * h, 0.9 * r], 'stone');
    add('box', 'body', [0, 0.31 * h, 0], [1.5 * r, 0.3 * h, 1.1 * r], 'stone', [0.05, 0, 0]);
    add('box', 'body', [0, 0.46 * h, 0], [1.6 * r, 0.06 * h, 1.0 * r], big ? 'accent' : 'dark');   // the shoulder stone; the mid-boss's red mantle
    add('box', 'body', [0, 0.185 * h, 0], [1.3 * r, 0.05 * h, 1.0 * r], 'accent');   // a sash
    node('head', 'body', 0, 0.49 * h, 0.08 * r);
    add('box', 'head', [0, 0.08 * h, 0], [0.62 * r, 0.16 * h, 0.62 * r], 'dark');
    for (const sx of [-1, 1]) add('sphere', 'head', [sx * 0.14 * r, 0.09 * h, 0.31 * r], [0.15 * r, 0.15 * r, 0.08 * r], 'eye');
    for (const sx of [-1, 1]) {
      node(`arm${sx}`, 'body', sx * 0.81 * r, 0.44 * h, 0);
      add('box', `arm${sx}`, [0, -0.15 * h, 0], [0.3 * r, 0.3 * h, 0.42 * r], 'stone');
      add('sphere', `arm${sx}`, [-sx * 0.05 * r, -0.34 * h, 0.04 * r], [0.46 * r, 0.44 * r, 0.52 * r], 'dark');
    }
    node('banner', 'body', 0, 0.3 * h, -0.72 * r);
    add('cyl', 'banner', [0, 0.16 * h, 0], [0.08 * r, 0.4 * h, 0.08 * r], 'dark');
    add('box', 'banner', [0, 0.207 * h, -0.08 * r], [0.94 * r, 0.33 * h, 0.04 * r], 'accent');
    if (big) add('box', 'body', [-0.4 * r, 0.235 * h, 0.62 * r], [0.5 * r, 0.37 * h, 0.08 * r], 'accent');   // the mid-boss's shield, strapped across its chest (on the arm it swung into the torso)
  } else if (kind === 'skitter') {
    palette.bramble = { hex: '#3f6212' }; palette.thorn = { hex: accent };
    // lane/creature-size: a taller, rounder critter, thorns to the capsule's top
    nodes[0].at = [0, 0.507 * h, 0];   // its breath stays off the ground
    add('sphere', 'body', [0, 0, 0], [1.7 * r, 0.62 * h, 1.76 * r], 'bramble');
    const thorns: Array<[number, number, number]> = [[0, 1, 0], [0.7, 0.6, 0], [-0.7, 0.6, 0], [0, 0.6, -0.7], [0.5, 0.3, -0.6], [-0.5, 0.3, -0.6]];
    for (const [x, y, z] of thorns) {
      const yaw = Math.atan2(x, z), pitch = Math.acos(Math.max(-1, Math.min(1, y / Math.hypot(x, y, z))));
      add('cone', 'body', [x * 0.6 * r, y * 0.3 * h, z * 0.6 * r], [0.3 * r, 0.38 * h, 0], 'thorn', [pitch, yaw, 0]);
    }
    node('head', 'body', 0, 0.06 * h, 0.6 * r);
    for (const sx of [-1, 1]) add('sphere', 'head', [sx * 0.26 * r, 0.03 * h, 0.2 * r], [0.32 * r, 0.32 * r, 0.16 * r], 'eye');
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
      node(`leg${sx}${sz}`, 'body', sx * 0.48 * r, -0.2 * h, sz * 0.44 * r);
      add('cyl', `leg${sx}${sz}`, [0, -0.15 * h, 0], [0.18 * r, 0.3 * h, 0.18 * r], 'thorn');
    }
  } else if (kind === 'caster') {
    palette.robe = { hex: accent }; palette.skin = { hex: '#d6d3d1' }; palette.orb = { hex: '#c4b5fd', glow: 1 };
    // lane/creature-size: a wider robe with shoulders, a bigger hood and orb
    add('cone', 'body', [0, 0.33 * h, 0], [1.96 * r, 0.66 * h, 0.86 * r], 'robe');
    add('sphere', 'body', [0, 0.64 * h, 0], [1.4 * r, 0.16 * h, 1.0 * r], 'robe');
    node('head', 'body', 0, 0.72 * h, 0);
    add('sphere', 'head', [0, 0.04 * h, 0.04 * r], [0.8 * r, 0.8 * r, 0.8 * r], 'skin');
    add('cone', 'head', [0, 0.12 * h, -0.06 * r], [1.2 * r, 0.3 * h, 0.2 * r], 'robe');
    for (const sx of [-1, 1]) add('sphere', 'head', [sx * 0.15 * r, 0.03 * h, 0.4 * r], [0.15 * r, 0.15 * r, 0.08 * r], 'eye');
    for (const sx of [-1, 1]) {
      node(`arm${sx}`, 'body', sx * 0.6 * r, 0.62 * h, 0.05 * r);
      add('cyl', `arm${sx}`, [0, -0.12 * h, 0.12 * r], [0.24 * r, 0.28 * h, 0.24 * r], 'robe', [0.5, 0, 0]);
    }
    node('orb', 'body', 0, 0.46 * h, 0.68 * r);
    add('sphere', 'orb', [0, 0, 0], [0.56 * r, 0.56 * r, 0.56 * r], 'orb');
  } else if (kind === 'flyer' && o.light) {
    // a Glint: a soft glowing orb, a brighter heart, two ribbon trails behind
    palette.orb = { hex: '#fde68a', glow: 0.8 }; palette.heart = { hex: '#fffbeb', glow: 1 }; palette.ribbon = { hex: '#fcd34d', glow: 0.6 };
    nodes[0].at = [0, 0.5 * h, 0];
    // lane/creature-size: the orb as big as the ball it replaces, the ribbons spread behind it like the old wing
    add('sphere', 'body', [0, 0, 0], [1.44 * r, 1.44 * r, 1.44 * r], 'orb');
    add('sphere', 'body', [0, 0, 0.4 * r], [0.9 * r, 0.9 * r, 0.9 * r], 'heart');
    for (const sx of [-1, 1]) {
      node(`trail${sx}`, 'body', sx * 0.55 * r, 0, -0.2 * r);
      add('box', `trail${sx}`, [sx * 0.36 * r, 0, -0.22 * r], [0.34 * r, 0.05 * r, 0.9 * r], 'ribbon', [0, -sx * 1.02, 0]);
      add('box', `trail${sx}`, [sx * 0.82 * r, 0, -0.54 * r], [0.2 * r, 0.05 * r, 0.6 * r], 'ribbon', [0, -sx * 0.9, 0]);
    }
  } else if (kind === 'flyer') {
    // a wind sprite: a teardrop body, two fins, a tail ribbon
    palette.sprite = { hex: accent }; palette.fin = { hex: '#67e8f9', glow: 0.25 };
    // lane/creature-size: a fuller body with a crest, deeper fins
    nodes[0].at = [0, 0.52 * h, 0];
    add('sphere', 'body', [0, 0, 0], [1.2 * r, 1.2 * r, 1.6 * r], 'sprite');
    add('cone', 'body', [0, 0.52 * r, -0.2 * r], [0.5 * r, 0.6 * r, 0], 'fin', [-0.35, 0, 0]);
    node('head', 'body', 0, 0.1 * r, 0.7 * r);
    add('sphere', 'head', [0, 0, 0], [0.84 * r, 0.8 * r, 0.76 * r], 'sprite');
    for (const sx of [-1, 1]) add('sphere', 'head', [sx * 0.2 * r, 0.1 * r, 0.32 * r], [0.2 * r, 0.2 * r, 0.1 * r], 'eye');
    for (const sx of [-1, 1]) {
      node(`wing${sx}`, 'body', sx * 0.4 * r, 0.1 * r, 0);
      add('sphere', `wing${sx}`, [sx * 0.79 * r, 0, -0.05 * r], [1.58 * r, 0.08 * r, 0.96 * r], 'fin');
    }
    node('tail', 'body', 0, 0, -0.7 * r);
    add('box', 'tail', [0, 0, -0.4 * r], [0.5 * r, 0.05 * r, 0.8 * r], 'fin');
  } else if (kind === 'swarm') {
    palette.blob = { hex: accent }; palette.white = { hex: '#f8fafc' }; palette.pupil = { hex: '#111827' };
    nodes[0].at = [0, 0.15 * h, 0];
    // lane/creature-size: as tall as the ball it replaces
    add('sphere', 'body', [0, 0.3 * h, 0], [1.84 * r, 0.66 * h, 1.76 * r], 'blob');
    node('head', 'body', 0, 0.37 * h, 0.6 * r);
    for (const sx of [-1, 1]) {
      add('sphere', 'head', [sx * 0.32 * r, 0, 0.12 * r], [0.5 * r, 0.5 * r, 0.26 * r], 'white');
      add('sphere', 'head', [sx * 0.32 * r, 0, 0.23 * r], [0.24 * r, 0.24 * r, 0.08 * r], 'pupil');
    }
    for (const sx of [-1, 1]) {
      node(`leg${sx}`, 'pose', sx * 0.4 * r, 0.15 * h, 0.1 * r);
      add('sphere', `leg${sx}`, [0, -0.1 * h, 0.05 * r], [0.4 * r, 0.1 * h, 0.55 * r], 'blob');
    }
  } else {
    // the Stillwarden (PLACEHOLDER_BOSS 1.6 / 4.2 m): its two weak points where the def puts them, the body shaped round them
    const u = h / 4.2, w = r / 1.6;
    nodes[0].at = [0, 1.3 * u, 0];
    for (const sx of [-1, 1]) {
      node(`leg${sx}`, 'pose', sx * 0.42 * w, 1.3 * u, 0);
      add('box', `leg${sx}`, [0, -0.55 * u, 0], [0.74 * w, 1.1 * u, 0.96 * w], 'dark');
      node(`foot${sx}`, `leg${sx}`, 0, -1.14 * u, 0);   // lane/creature-size: broad feet on their own node (flat while the leg swings)
      add('box', `foot${sx}`, [0, 0, 0], [0.8 * w, 0.32 * u, 2.1 * w], 'stone');
    }
    add('box', 'body', [0, 0.25 * u, 0], [1.6 * w, 0.5 * u, 1.2 * w], 'stone');
    add('box', 'body', [0, 1.15 * u, 0], [2.1 * w, 1.35 * u, 1.4 * w], 'stone');   // the chest: its front at z 0.7, the core 0.2 m proud of it
    add('sphere', 'body', [-0.5 * w, 1.86 * u, 0.1 * w], [0.8 * w, 0.18 * u, 0.9 * w], 'moss');
    add('sphere', 'body', [0.3 * w, 0.7 * u, 0.62 * w], [0.6 * w, 0.4 * u, 0.12 * w], 'moss');
    // lane/creature-size: a stone slab on its back and a crown of three stones, up to the capsule's top (it stopped 0.36 m short)
    add('box', 'body', [0, 1.6 * u, -0.85 * w], [1.5 * w, 1.3 * u, 0.4 * w], 'dark');
    add('sphere', 'body', [0, 2.24 * u, -0.85 * w], [1.4 * w, 0.14 * u, 0.44 * w], 'moss');
    node('head', 'body', 0, 1.9 * u, 0);
    add('box', 'head', [0, 0.3 * u, 0], [0.84 * w, 0.64 * u, 0.7 * w], 'dark');
    add('box', 'head', [0, 0.77 * u, -0.1 * w], [0.26 * w, 0.4 * u, 0.3 * w], 'stone');
    for (const sx of [-1, 1]) add('box', 'head', [sx * 0.33 * w, 0.68 * u, -0.1 * w], [0.22 * w, 0.26 * u, 0.28 * w], 'stone');
    add('box', 'head', [0, 0.34 * u, 0.36 * w], [0.5 * w, 0.08 * u, 0.04 * w], 'eye');
    add('sphere', 'body', [-0.95 * w, 1.85 * u, 0], [0.62 * w, 0.5 * u, 0.62 * w], 'stone');   // the whole shoulder
    add('sphere', 'body', [0.85 * w, 1.95 * u, 0], [0.6 * w, 0.46 * u, 0.6 * w], 'dark');     // the cracked one, under its weak point
    for (const sx of [-1, 1]) {
      node(`arm${sx}`, 'body', sx * 1.05 * w, 1.7 * u, 0);
      add('box', `arm${sx}`, [0, -0.55 * u, 0], [0.56 * w, 1.1 * u, 0.7 * w], 'stone');
      add('box', `arm${sx}`, [0, -1.25 * u, 0.05 * w], [0.8 * w, 0.56 * u, 0.86 * w], 'dark');
    }
    node('still', 'pose', 0, 0, 0);
    for (const wp of PLACEHOLDER_BOSS.weakPoints) add('sphere', 'still', [wp.offset.x, wp.offset.y, wp.offset.z], [0.6, 0.6, 0.6], 'weak', undefined, true);
  }
  return { nodes, solids, palette };
}

/** Is a point inside one of the shape's solids (its rest pose; the weak points left out; a solid's own turn is not applied, and a
 *  cylinder or cone counts as its whole cylinder: the boss, whose surface the tests check, is boxes and spheres)? Pure. */
export function insideSolids(shape: FoeShape, p: [number, number, number]): boolean {
  const at = new Map<string, [number, number, number]>([['pose', [0, 0, 0]]]);
  for (const n of shape.nodes) { const q = at.get(n.parent) ?? [0, 0, 0]; at.set(n.name, [q[0] + n.at[0], q[1] + n.at[1], q[2] + n.at[2]]); }
  for (const s of shape.solids) {
    if (s.weak) continue;
    const o = at.get(s.node) ?? [0, 0, 0];
    const x = p[0] - o[0] - s.c[0], y = p[1] - o[1] - s.c[1], z = p[2] - o[2] - s.c[2];
    const [a, b, c] = [s.s[0] / 2, s.s[1] / 2, s.s[2] / 2];
    if (s.kind === 'box' ? Math.abs(x) <= a && Math.abs(y) <= b && Math.abs(z) <= c
      : s.kind === 'sphere' ? (x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2 <= 1
        : Math.abs(y) <= b && Math.hypot(x, z) <= Math.max(a, c)) return true;
  }
  return false;
}

// ── the motion ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Each attack's recovery (s), by id, from the defs (no number changed; a missing one reads this lane's default). */
const RECOVER = new Map<string, number>();
for (const m of Object.values(MONSTERS)) for (const a of m.attacks) RECOVER.set(a.id, a.recoverSec);
for (const p of PLACEHOLDER_BOSS.phases) for (const a of [...p.attacks, p.opener]) RECOVER.set(a.id, a.recoverSec);
const RECOVER_DEFAULT = 0.6;
/** [new, this lane] The flinch on a hit (s), the lean of a wind-up and a lunge (rad), how far the boss's torso may lean (its cores stay set). */
const FLINCH_SEC = 0.28, WINDUP_LEAN = 0.32, LUNGE_LEAN = 0.38, BOSS_LEAN = 0.05;
/** lane/creature-size: a heavy's stride (rad; the others' is 0.5): its broad feet stay under it. [new; was 0.5] */
const HEAVY_SWING = 0.3;

export interface FoeMotion { t: number; hp: number; flinch: number; recover: number; recoverOf: number; wasStrike: boolean; speed: number; lx: number; lz: number; seeded: boolean }
export function foeMotion(): FoeMotion { return { t: 0, hp: NaN, flinch: Infinity, recover: Infinity, recoverOf: RECOVER_DEFAULT, wasStrike: false, speed: 0, lx: 0, lz: 0, seeded: false }; }

/** The wind-up / lunge / recovery lean at this frame (+ forward). Pure. */
export function attackLean(tell: FoeTell | null, m: FoeMotion): number {
  if (tell?.phase === 'windup') return -WINDUP_LEAN * Math.min(1, Math.max(0, tell.t01));
  if (tell?.phase === 'strike') return LUNGE_LEAN;
  if (m.recover < m.recoverOf) return LUNGE_LEAN * (1 - m.recover / m.recoverOf) ** 2;
  return 0;
}

// ── the body ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const matCache = new WeakMap<Scene, Map<string, StandardMaterial>>();
function partMat(scene: Scene, hex: string, glow = 0): StandardMaterial {
  let c = matCache.get(scene);
  if (!c) { c = new Map(); matCache.set(scene, c); }
  const key = `${hex}|${glow}`;
  let m = c.get(key);
  if (!m || m.getScene() !== scene) {
    m = new StandardMaterial(`foe_part_${key}`, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.emissiveColor = Color3.FromHexString(hex).scale(glow || 0.08);   // the bake reads a glow beyond the body's own 0.08 as brightness
    c.set(key, m);
  }
  return m;
}

function solidMesh(scene: Scene, name: string, s: Solid): Mesh {
  const [a, b, c] = s.s;
  switch (s.kind) {
    case 'box': return MeshBuilder.CreateBox(name, { width: a, height: b, depth: c }, scene);
    case 'sphere': return MeshBuilder.CreateSphere(name, { diameterX: a, diameterY: b, diameterZ: c, segments: 6 }, scene);
    case 'cyl': return MeshBuilder.CreateCylinder(name, { diameter: a, height: b, tessellation: 6 }, scene);
    default: return MeshBuilder.CreateCylinder(name, { diameterTop: c, diameterBottom: a, height: b, tessellation: 7 }, scene);
  }
}

/** A foe's stand-in, as the PlaceholderBody every caller takes, plus its shape and motion for the probes and tests. */
export interface FoeBody extends PlaceholderBody { shape: FoeShape; motion: FoeMotion; nodes: Map<string, TransformNode> }

export function buildFoeBody(scene: Scene, a: AdventureActor, kind: FoeKind, tell?: FoeTellSource | null): FoeBody {
  const light = kind === 'flyer' && a.stats?.element === 'light';
  const accent = kind === 'boss' ? '#44403c' : ({ brute: '#7f1d1d', skitter: '#a16207', caster: '#4c1d95', flyer: '#155e75', swarm: '#3f6212' } as const)[kind];
  const shape = foeShape(kind, a.radius, a.height, { light, accent });
  const root = new TransformNode(`adv_${a.id}`, scene);
  const pose = new TransformNode(`adv_${a.id}_pose`, scene);
  pose.parent = root;
  const inner = new TransformNode(`adv_${a.id}_foe`, scene);   // the bake's root: everything that moves hangs below it
  inner.parent = pose;
  const nodes = new Map<string, TransformNode>([['pose', inner]]);
  const parts: Mesh[] = [];
  try {
    for (const n of shape.nodes) {
      const t = new TransformNode(`adv_${a.id}_${n.name}`, scene);
      t.parent = nodes.get(n.parent) ?? inner;
      t.position.set(n.at[0], n.at[1], n.at[2]);
      nodes.set(n.name, t);
    }
    shape.solids.forEach((s, i) => {
      const m = solidMesh(scene, `adv_${a.id}_p${i}`, s);
      const pal = shape.palette[s.col] ?? { hex: '#a8a29e' };
      m.material = partMat(scene, pal.hex, pal.glow ?? 0);
      m.parent = nodes.get(s.node) ?? nodes.get('body')!;
      m.position.set(s.c[0], s.c[1], s.c[2]);
      if (s.rot) m.rotation.set(s.rot[0], s.rot[1], s.rot[2]);
      parts.push(m);
    });
  } catch (e) {
    for (const m of parts) m.dispose();
    root.dispose();
    throw e;
  }
  const baked = bakeParts(scene, inner, parts, { name: `adv_${a.id}_b` });
  const mesh = baked.mesh;
  const own = baked.material;
  const motion = foeMotion();
  const get = (n: string) => nodes.get(n) ?? null;
  const body = get('body')!, head = get('head'), banner = get('banner'), orb = get('orb'), tail = get('tail');
  const legs = [...nodes.entries()].filter(([k]) => k.startsWith('leg')).map(([, v]) => v);
  const feet = [get('foot-1'), get('foot1')].filter((x): x is TransformNode => !!x);   // lane/creature-size: in the legs' order
  const arms = [get('arm-1'), get('arm1')].filter((x): x is TransformNode => !!x);
  const wings = [get('wing-1'), get('wing1')].filter((x): x is TransformNode => !!x);
  const trails = [get('trail-1'), get('trail1')].filter((x): x is TransformNode => !!x);
  const rest = new Map<TransformNode, Vector3>();
  for (const n of nodes.values()) rest.set(n, n.position.clone());
  const isBoss = kind === 'boss', phase = (String(a.id).length % 5) * 0.41;
  const obs: Observer<Scene> | null = scene.onBeforeRenderObservable.add(() => {
    const raw = scene.getEngine().getDeltaTime();   // 0 without a render loop (a frame rendered by hand): read as one 60 Hz frame
    const dt = raw > 0 ? Math.min(0.1, raw / 1000) : 1 / 60;
    const m = motion;
    m.t += dt;
    // a material set from outside (Chapter 2's storm tint) paints the whole body, as it painted the primitives
    if (mesh.material !== own && mesh.useVertexColors) mesh.useVertexColors = false;
    const hp = a.stats?.hp?.cur ?? 1;
    if (m.seeded && hp < m.hp) m.flinch = 0; else m.flinch += dt;
    m.hp = hp;
    const vx = a.vel?.x ?? 0, vz = a.vel?.z ?? 0;
    m.speed += (Math.hypot(vx, vz) - m.speed) * (1 - Math.exp(-8 * dt));
    m.seeded = true;
    const t = tell ? tell(a.id) : null;
    if (t?.phase === 'strike') { m.wasStrike = true; m.recoverOf = RECOVER.get(t.attackId) ?? RECOVER_DEFAULT; }
    else if (m.wasStrike) { m.wasStrike = false; m.recover = 0; }
    else m.recover += dt;
    if (!root.isEnabled()) return;
    const tt = m.t + phase;
    const dead = !(hp > 0);
    const move = Math.min(1, m.speed / 2);
    let lean = attackLean(t, m);
    if (m.flinch < FLINCH_SEC) lean -= 0.22 * Math.sin((m.flinch / FLINCH_SEC) * Math.PI);
    if (isBoss) lean = Math.max(-BOSS_LEAN, Math.min(BOSS_LEAN, lean));
    const rb = rest.get(body)!;
    body.position.copyFrom(rb);
    body.rotation.set(lean, 0, 0);
    body.scaling.set(1, 1 + Math.sin(tt * 2.2) * (kind === 'brute' ? 0.008 : 0.02), 1);   // lane/creature-size: stone breathes less (was 0.02)
    const swing = Math.sin(tt * (5 + 2 * m.speed)) * (feet.length ? HEAVY_SWING : 0.5) * move;
    legs.forEach((l, i) => { l.rotation.x = dead ? (i % 2 ? 0.9 : -0.9) : (i % 2 ? swing : -swing); });
    for (let i = 0; i < feet.length; i++) feet[i].rotation.x = dead ? 0 : -legs[i].rotation.x;
    // lane/creature-size: the bigger bodies' leans kept inside their solids: a heavy drops into its lunge, a robe's hem clears the ground
    if (kind === 'brute') body.position.y -= 0.45 * a.radius * Math.sin(Math.max(0, lean));
    if (kind === 'caster') body.position.y += 0.98 * a.radius * Math.abs(Math.sin(lean));
    // the arms wind up with the tell and come down in the strike (an arm, the caster's, reaches toward its orb)
    const wind = t?.phase === 'windup' ? Math.min(1, t.t01) : 0, strike = t?.phase === 'strike' ? 1 : 0;
    arms.forEach((arm, i) => {
      arm.rotation.x = -1.3 * wind + 0.5 * strike + (move > 0.05 ? (i ? swing : -swing) * 0.6 : Math.sin(tt * 1.4 + i) * 0.05);
      if (m.flinch < FLINCH_SEC) arm.rotation.z = (i ? 1 : -1) * 0.3 * Math.sin((m.flinch / FLINCH_SEC) * Math.PI);
      else arm.rotation.z = 0;
    });
    if (head) { head.rotation.x = 0.25 * wind - 0.15 * strike; head.rotation.y = Math.sin(tt * 0.6) * 0.12 * (1 - wind); }
    if (banner) banner.rotation.x = -lean;   // lane/creature-size: the banner hangs upright while the body leans
    if (banner) banner.rotation.z = Math.sin(tt * 2.6) * 0.07 + move * 0.15;   // lane/creature-size: a big banner sways less (was 0.12)
    if (orb) { const ro = rest.get(orb)!; orb.position.set(ro.x, ro.y + 0.25 * a.height * wind + Math.sin(tt * 3) * 0.03, ro.z); orb.scaling.setAll(1 + 0.6 * wind - 0.4 * strike); }
    if (wings.length) wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(tt * (14 + 10 * wind)) * 0.55; });
    if (tail) tail.rotation.y = Math.sin(tt * 4) * 0.4;
    if (trails.length) trails.forEach((tr, i) => { tr.rotation.y = Math.sin(tt * 3 + i * 1.3) * 0.35; tr.rotation.x = Math.sin(tt * 2.2 + i) * 0.2; });
    if (kind === 'flyer') { body.position.y = rb.y + Math.sin(tt * 2.4) * 0.06 * a.height; body.rotation.x = lean + (t?.phase === 'windup' ? 0.4 * wind : 0); if (light) body.scaling.setAll(1 + Math.sin(tt * 3.1) * 0.06); }
    if (kind === 'swarm') { const j = Math.abs(Math.sin(tt * (6 + 6 * move))); body.scaling.set(1 + 0.06 * j, 1 - 0.1 * j, 1 + 0.06 * j); body.position.y = rb.y + 0.12 * a.height * j * move; }
    if (kind === 'skitter') body.position.y = rb.y + Math.abs(Math.sin(tt * 9)) * 0.1 * a.height * move + 0.5 * a.radius * Math.abs(Math.sin(lean));
    if (dead) { body.position.y = rb.y * 0.7; body.rotation.x = 0; }
  }, undefined, true);   // first: the bake places the vertices from these nodes later in the same frame
  return {
    root, pose, meshes: [mesh], shape, motion, nodes,
    dispose() { if (obs) scene.onBeforeRenderObservable.remove(obs); baked.dispose(); root.dispose(); },
  };
}
