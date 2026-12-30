// rigExtras (lane/rig-bar, 2026-12-25; owner: "Make sure the skeleton meets the bar as well"): the joints a finished body has on top of its 22.
//
// THE 22 STAY: names, order, parents, bind, and every clip's pose on them. The build (scripts/avatar/hero-one/rig_step.py) adds 30 finger joints
// and ten helpers a side that share one joint's turn between them, so a turned forearm is not a wrung cloth and a bent elbow keeps its flesh. A
// helper only takes skin from its own parent: left at rest it IS its parent, so a body whose extras nobody drives is the 22-joint body.
// This file: which file a body loads (`anim.rigExtras`), the check at import, and the driver. The driver reads the 22 after every layer has written
// them (just before the scene picks what to draw) and writes only the extras. docs/RIG-BAR.md has the numbers.
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { urlLook } from '../scene/QualityTier';
import { sceneModeId } from '../scene/lookPolicy';
import { isCastOneUrl } from '../core/castOne';
import { isHeroOneUrl } from '../core/playerBody';
import { bareBoneName, boneNode } from './boneLookup';
import { RAD, about, add, ballThing, cross, dot, fingerTurn, fromVec, inv, len, mul, ringThing, fingerRoom, rollTo, rollFor, bendFor, handTurn, slerp, sub, toVec, turn, unit, wrap, type GripHand, type HandFacts, type HandShape, type Q, type Thing, type V } from './handGrip';
import { EXTRA_PARENT, FINGERS, SIDES } from './rigNames';
import { seenIron, type Iron } from './seenIron';
import { HAND_SHAPES, shapeForClip, type HandShapeName } from './handShapes';

/** anim.rigExtras: 1 = a finished player loads the file with the extended skeleton and it is driven; 0 = the file and the skeleton of today. */
export const RIG_EXTRAS = 0;
/** Only where it was looked at and measured (owner, 2026-12-29: the Dunk Contest, Dunk Duel and Karate Endless stay as they are): the scene's own mode, not
 *  the last one played, so a Closet opened after a match has the plain body. A scene with no mode has it off. */
export const RIG_MODES: ReadonlySet<string> = new Set(['onevone', 'threevthree']);
export function readRigExtras(scene: { metadata?: unknown }): number { if (!RIG_MODES.has(sceneModeId(scene) ?? '')) return 0; const u = urlLook('anim.rigExtras'); return u !== null && Number.isFinite(u) ? u : feel('anim.rigExtras', RIG_EXTRAS); }
/** The finished players' files have a twin with the extended skeleton beside them (`x.glb` -> `x.rig.glb`), made by scripts/avatar/rig/onto.py. Pure: the
 *  file to fetch for a body. Any other body, or the knob at 0: the same one. */
export function rigFileFor(url: string, on: number): string { return on >= 0.5 && (isHeroOneUrl(url) || isCastOneUrl(url)) ? url.replace(/\.glb$/, '.rig.glb') : url; }

export interface RigDrive { shoulderSwing: number; shoulderRoll: number; elbowA: number; elbowB: number; armRoll: number; elbowRollA: number; elbowRollB: number; foreA: number; foreB: number; foreC: number; hipSwing: number; hipRoll: number; kneeA: number; kneeB: number; elbowPush: number; kneePush: number }
export interface FelRig { v: number; drive: RigDrive; hands: Record<'Left' | 'Right', HandFacts> }
interface Tagged { metadata?: unknown }
/** What the file says of its extended skeleton (glTF extras on the Armature), or null: a plain 22-joint body. */
export function felRigOf(nodes: readonly Tagged[]): FelRig | null {
  for (const n of nodes) { const r = (n.metadata as { gltf?: { extras?: { felRig?: FelRig } } } | null | undefined)?.gltf?.extras?.felRig; if (r) return r; }
  return null;
}
/** GATE 0 for an extended skeleton: what is wrong with it, [] when nothing is. A body that does not say it is one is not asked. */
export function auditExtras(skeleton: Pick<Skeleton, 'bones'>, rig: FelRig | null): string[] {
  if (!rig) return [];
  const bad: string[] = [], at = new Map(skeleton.bones.map((b) => [bareBoneName(b.name), b]));
  if (rig.v !== 1) bad.push(`felRig version ${rig.v}`);
  for (const [n, p] of EXTRA_PARENT) {
    const b = at.get(n); if (!b) { bad.push(`missing ${n}`); continue; }
    const q = b.getParent(); if (!q || bareBoneName(q.name) !== p) bad.push(`${n} hangs from ${q ? bareBoneName(q.name) : 'nothing'}, not ${p}`);
  }
  for (const k of ['shoulderSwing', 'shoulderRoll', 'elbowA', 'elbowB', 'armRoll', 'elbowRollA', 'elbowRollB', 'foreA', 'foreB', 'foreC', 'hipSwing', 'hipRoll', 'kneeA', 'kneeB', 'elbowPush', 'kneePush'] as const) if (!Number.isFinite(rig.drive?.[k])) bad.push(`drive.${k} is not a number`);
  for (const s of SIDES) { const h = rig.hands?.[s]; if (!h || h.curl?.length !== 5 || h.pads?.length !== 5 || h.tip?.length !== 5 || !(h.pts?.length >= 6) || h.ball?.length !== 3) bad.push(`hands.${s} is incomplete`); }
  return bad;
}

// ── the driver ──
const q4 = (q: Quaternion): Q => [q.x, q.y, q.z, q.w];
/** d = swing · twist, the twist about `ax` first. The twist follows `last` past the half turn, so it never flips sides on a hard roll. */
export function swingTwist(d: Q, ax: V, last = 0): { swing: V; twist: number } {
  let a = 2 * Math.atan2(d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2], d[3]); a = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const swing = toVec(mul(d, about(ax, -a)));
  if (a - last > Math.PI && a - 2 * Math.PI > -TWIST_MAX) a -= 2 * Math.PI; else if (last - a > Math.PI && a + 2 * Math.PI < TWIST_MAX) a += 2 * Math.PI;
  return { swing, twist: a };
}
const TWIST_MAX = 250 * Math.PI / 180;
/** Where the point of the elbow and the kneecap go: away from the fold, growing with the bend. */
const push = (ax: V, s: V, m: number): V => { const d = sub(ax, turn(fromVec(s), ax)), c = len(d), k = m * Math.min(1, c * c / 2) / Math.max(c, 1e-6); return [d[0] * k, d[1] * k, d[2] * k]; };
const scale = (v: V, k: number): V => [v[0] * k, v[1] * k, v[2] * k];
interface Bit { n: TransformNode; p0: V; q0: Q }
/** How quickly a hand gets there (s); `held`: the hand that has the ball follows it into the shot (0.07 left the palm 3 cm off at the release);
 *  `out`: while its palm is still inside the thing; `iron`: one finger (the thumb too) that is in the ring's bar. `assumption:` */
/** Going up for a shot, the free hand turns its palm to the held ball from this far off, so it lands turned (m from the ball: all the way, not at all). `assumption:` */
const READY = { full: 0.22, none: 0.5, clip: /shot|pullup|gather|stepback|fade|hop/i };
const TIME = { fingers: 0.06, turn: 0.07, held: 0.04, out: 0.02, iron: 0.012 };
/** A ball on its way: the free hand is also ready for where it will be this much later (s), when it did not jump there (m a frame). `assumption:` measured on
 *  a jumper's gather: 0 left a finger 57 mm in the ball for a frame as it landed, 0.02 leaves 13, 0.035 leaves 67.
 *  `reaching`: a hand on its way to the iron moves faster than this (m/s); one that hangs from it only trembles. */
const SOON = { sec: 0.02, jump: 0.25, reaching: 1 };
/** A thing within this of the palm turns the hand to it; fully at the second (m). `assumption:` by eye. */
export const REACH_FAR = 0.15, REACH_NEAR = 0.05;
/** The extras fade out between these camera distances (m), then rest and cost nothing. A phone draws a hand of 10 px there. `assumption:` */
export const FAR = { mobile: [9, 11], desktop: [22, 26] } as const;

export class RigExtras {
  private readonly b = new Map<string, Bit>();
  private readonly hands: Record<'Left' | 'Right', GripHand>;
  private readonly state: Record<'Left' | 'Right', { flex: V[]; spread: number[]; turn: Q; roll: number; bend: number; key: string; grip: { roll: number; bend: number; flex: V[] } | null }>;
  private readonly last = new Map<string, number>();
  private resting = false;
  constructor(skeleton: Skeleton, readonly rig: FelRig) {
    for (const n of [...EXTRA_PARENT.keys(), 'Hips', ...SIDES.flatMap((s) => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot'].map((x) => s + x))]) {
      const node = boneNode(skeleton, n); if (!node) throw new Error(`[FEL-RIG] no ${n}`);
      this.b.set(n, { n: node, ...restOf(skeleton, n) });
    }
    const hand = (s: 'Left' | 'Right'): GripHand => {
      const at: V[] = [], ax: Q[] = [], t = this.b.get(`${s}HandTurn`)!;
      for (const f of FINGERS) { let p = t.p0, q = t.q0; for (const k of [1, 2, 3]) { const j = this.b.get(`${s}Hand${f}${k}`)!; p = add(p, turn(q, j.p0)); q = mul(q, j.q0); at.push(p); ax.push(q); } }
      return { ...rig.hands[s], side: s === 'Left' ? 1 : -1, at, ax };
    };
    this.hands = { Left: hand('Left'), Right: hand('Right') };
    const st = (s: 'Left' | 'Right') => ({ flex: rig.hands[s].curl.map((c) => [...c] as V), spread: [0, 0, 0, 0, 0], turn: [0, 0, 0, 1] as Q, roll: 0, bend: 0, key: '', grip: null });
    this.state = { Left: st('Left'), Right: st('Right') };
  }
  hand(s: 'Left' | 'Right'): GripHand { return this.hands[s]; }
  /** Put a hand in a shape: `thing` in the Hand joint's own frame, `near` 0..1 how much it counts. `snap`: with nothing held,
   *  the wrist's own bend toward the palm (degrees); only what the clip lacks is added. `turned`: how much the turn counts. `soon`: where the
   *  thing will be in a moment. dt < 0: at once. */
  setHand(s: 'Left' | 'Right', shape: HandShape, thing: Thing | null, near: number, dt: number, key = '', snap = 0, turned = near, soon: Thing | null = null): void {
    const st = this.state[s], h = this.hands[s];
    const down = snap > 0 ? Math.max(0, Math.min(SNAP.most, snap - this.bentNow(s) / RAD)) * RAD : 0, k = (sec: number): number => (dt < 0 ? 1 : 1 - Math.exp(-dt / sec));
    if (!thing || Math.max(near, turned) <= 0) { st.grip = null; st.key = ''; } else if (!st.grip || !key || key !== st.key) { st.grip = { roll: rollFor(h, soon ?? thing, st.roll), bend: NaN, flex: [] }; st.key = key; }
    const slow = thing && shape === HAND_SHAPES.hold ? TIME.held : TIME.turn, g = st.grip, was = st.turn, inside = (T: Q): boolean => !!thing && (h.pts.some((p) => thing.room(turn(T, p)) < -0.002) || [1, 2, 3, 4].some((f) => fingerRoom(h, T, f, st.flex[f], st.spread[f], thing) < -0.002));
    // the turn about the forearm takes its time; the bend at the wrist and the fingers answer to where the hand IS, so they clear the thing on the way too
    const roll = g ? g.roll * turned : 0; st.roll += (roll - st.roll) * k(g && dt >= 0 && inside(was) ? TIME.out : slow);
    const moved = !g || Number.isNaN(g.bend) || Math.abs(roll - st.roll) > 1e-4; if (g && moved) g.bend = soon ? Math.min(bendFor(h, thing!, st.roll), bendFor(h, soon, st.roll)) : bendFor(h, thing!, st.roll);
    const bend = g ? down + (g.bend - down) * turned : down; let stuck = !!g && dt >= 0 && inside(handTurn(h, st.roll, st.bend)); st.bend += (bend - st.bend) * k(stuck ? TIME.out : slow);
    st.turn = handTurn(h, st.roll, st.bend); if (g && (moved || !g.flex.length || Math.abs(bend - st.bend) > 1e-4)) g.flex = wrap(h, st.turn, thing!, shape);
    stuck = !!g && dt >= 0 && inside(st.turn); const kf = k(stuck ? TIME.out : TIME.fingers);
    const bar = !!g && dt >= 0 && !thing!.round, kIron = k(TIME.iron), kfs = [0, 1, 2, 3, 4].map((f) => (bar && fingerRoom(h, st.turn, f, st.flex[f], st.spread[f], thing!) < -0.002 ? kIron : kf));
    for (let f = 0; f < 5; f++) { const kf = kfs[f]; st.spread[f] += (shape.spread[f] - st.spread[f]) * kf; for (let k = 0; k < 3; k++) { const want = g ? shape.flex[f][k] + (g.flex[f][k] - shape.flex[f][k]) * near : shape.flex[f][k]; st.flex[f][k] += (want - st.flex[f][k]) * kf; } }
  }
  /** How far this hand is bent toward its palm at the wrist right now, from the forearm's line (radians). */
  bentNow(s: 'Left' | 'Right'): number { const h = this.hands[s], j = this.b.get(`${s}Hand`)!, now = turn(inv(rotOf(j.n)), unit(j.p0)), e = bendAxis(h); return -Math.atan2(dot(e, cross(h.fore, now)), dot(h.fore, now)); }
  /** What a hand is doing (probes and tests). */
  handState(s: 'Left' | 'Right'): { flex: V[]; spread: number[]; turn: Q } { return this.state[s]; }
  /** Write every added joint from the 22 as they stand. w: 1 = all of it, 0 = at rest. fingers false: the hands as the file has them. */
  apply(w = 1, fingers = true): void {
    if (w <= 0) { if (!this.resting) for (const n of EXTRA_PARENT.keys()) { const j = this.b.get(n)!; this.put(j, j.q0, j.p0); } this.resting = true; return; }
    this.resting = false; const D = this.rig.drive, bit = (n: string): Bit => this.b.get(n)!;
    // a joint's own turn from its rest, seen in its own axes (from) or its parent's (before)
    const own = (n: string): Q => { const j = bit(n); return mul(inv(j.q0), rotOf(j.n)); };
    const st = (key: string, d: Q, ax: V) => { const r = swingTwist(d, ax, this.last.get(key) ?? 0); this.last.set(key, r.twist); return r; };
    const set = (n: string, q: Q, p?: V): void => { const j = bit(n); this.put(j, w < 1 ? slerp(j.q0, q, w) : q, p ? add(j.p0, p, w) : j.p0); };
    for (const s of SIDES) {
      const arm = own(`${s}Arm`), fore = own(`${s}ForeArm`), x = unit(bit(`${s}ForeArm`).p0), y = unit(bit(`${s}Hand`).p0), hand = bit(`${s}Hand`), f0 = bit(`${s}ForeArm`).q0;
      const T: Q = fingers ? this.state[s].turn : [0, 0, 0, 1], a = st(`${s}Arm`, arm, x), f = st(`${s}ForeArm`, fore, y);
      const h = st(`${s}Hand`, mul(mul(rotOf(hand.n), T), inv(hand.q0)), y), th = f.twist + h.twist, back = inv(arm), out = inv(fore), sA = turn(f0, f.swing), o = push(y, f.swing, D.elbowPush);
      set(`${s}ArmTwist`, mul(back, mul(fromVec(scale(a.swing, D.shoulderSwing)), about(x, a.twist * D.shoulderRoll + th * D.armRoll))));
      set(`${s}ArmElbow`, mul(fromVec(scale(sA, D.elbowA)), about(x, th * D.elbowRollA)), turn(f0, o));
      set(`${s}ForeArmElbow`, mul(out, mul(fromVec(scale(f.swing, D.elbowB)), about(y, th * D.elbowRollB))), turn(out, o));
      for (const [n, k] of [['ForeArmTwist', D.foreA], ['ForeArmTwist2', D.foreB], ['ForeArmTwist3', D.foreC]] as const) set(s + n, mul(out, mul(fromVec(f.swing), about(y, th * k))));
      set(`${s}HandTurn`, T);
      const leg = own(`${s}UpLeg`), low = own(`${s}Leg`), z = unit(bit(`${s}Leg`).p0), v = unit(bit(`${s}Foot`).p0), l0 = bit(`${s}Leg`).q0, u = st(`${s}UpLeg`, leg, z), k = st(`${s}Leg`, low, v), kb = inv(low), kp = push(v, k.swing, D.kneePush);
      set(`${s}UpLegTwist`, mul(inv(leg), mul(fromVec(scale(u.swing, D.hipSwing)), about(z, u.twist * D.hipRoll))));
      set(`${s}UpLegKnee`, fromVec(scale(turn(l0, k.swing), D.kneeA)), turn(l0, kp));
      set(`${s}LegKnee`, mul(kb, mul(fromVec(scale(k.swing, D.kneeB)), about(v, k.twist))), turn(kb, kp));
      const g = this.hands[s], me = this.state[s];
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const n = `${s}Hand${FINGERS[i]}${j + 1}`, r = bit(n).q0; set(n, fingers ? mul(r, fingerTurn(g.curl[i][j], me.flex[i][j], j ? 0 : me.spread[i], g.side)) : r); }
    }
  }
  private put(j: Bit, q: Q, p: V): void { (j.n.rotationQuaternion ??= new Quaternion()).set(q[0], q[1], q[2], q[3]); j.n.position.set(p[0], p[1], p[2]); }
}
/** After a shot the wrist is bent this far down over the fingers, for this long (s); at most `most` degrees are added to the clip's own. `assumption:` */
export const SNAP = { deg: 62, sec: 0.9, most: 55 } as const;
/** Two hands on one ball: how far (degrees round the holding forearm) the ball may ride toward the second hand. `assumption:` */
export const LEAN = { most: 40, near: 0.24, far: 0.34, time: 0.1 } as const;
const bendAxis = (h: GripHand): V => unit(cross(h.fore, h.palm));
/** Where a held ball rides round the holder's forearm so the second hand can reach it too: degrees, and how much that hand counts (0: it is away). */
export function leanTo(h: GripHand, other: GripHand, toOther: (c: V) => V): { deg: number; w: number } {
  const L = len(other.ball), along = dot(other.ball, other.fore); let best = Infinity, deg = 0, at = Infinity;
  for (let a = -LEAN.most; a <= LEAN.most; a += 5) { const k = toOther(turn(about(h.fore, a * RAD), h.ball)); if (!handled(k, other)) continue; const e = (len(k) - L) ** 2 + 0.5 * (dot(k, other.fore) - along) ** 2 + (a * 0.0008) ** 2 + (Math.max(0, Math.abs(rollTo(other, k)) - 80) * 0.002) ** 2; if (e < best) { best = e; deg = a; at = len(k); } }
  return { deg, w: ease((LEAN.far - at) / (LEAN.far - LEAN.near)) };
}
const rotOf = (n: TransformNode): Q => q4(n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation));
/** A joint's place and turn at rest, from the skin's own bind (a spawn overwrites the nodes' first pose). */
function restOf(skeleton: Skeleton, name: string): { p0: V; q0: Q } {
  const i = skeleton.bones.findIndex((b) => bareBoneName(b.name) === name), b = skeleton.bones[i], par = b.getParent();
  const m = b.getAbsoluteInverseBindMatrix().clone().invert(), l = par ? m.multiply(par.getAbsoluteInverseBindMatrix()) : m, q = new Quaternion(), p = new Vector3(), k = new Vector3();
  l.decompose(k, q, p); q.normalize(); return { p0: [p.x, p.y, p.z], q0: q4(q) };
}

/** Where this hand takes an iron: the knuckles `along` the forearm's line, the iron on the palm's side (`palm`, the Hand joint's frame), its surface `off` that line. */
export const rimAt = (f: HandFacts): { along: number; palm: Vector3; off: number } => ({ along: dot(f.knuckles, f.fore), palm: Vector3.FromArray(unit(add(f.palm, f.fore, -dot(f.palm, f.fore)))), off: dot(f.knuckles, f.palm) + 0.015 });
// ── on a body in a scene ──
export interface RigExtrasHandle { readonly extras: RigExtras; step(dt: number): void; dispose(): void }
/** Drive a spawned body's extras. A body without them, or the knob at 0: nothing is mounted, null. */
export function installRigExtras(o: { scene: Scene; root: TransformNode; skeleton: Skeleton; clip: () => string; tier: string }): RigExtrasHandle | null {
  const { scene, root, skeleton } = o; if (!(readRigExtras(scene) >= 0.5)) return null;
  const rig = felRigOf([root, ...root.getDescendants(false)]); if (!rig) return null;
  const extras = new RigExtras(skeleton, rig), nodes = { Left: boneNode(skeleton, 'LeftHand')!, Right: boneNode(skeleton, 'RightHand')! };
  for (const s of SIDES) { const f = rig.hands[s], b = f.ball, along = dot(b, f.fore); Object.assign(nodes[s].metadata ??= {}, { felPalm: Vector3.FromArray(b), felPalmAt: { along, off: len(add(b, f.fore, -along)), fore: Vector3.FromArray(f.fore) }, felRimAt: rimAt(f) }); }      // ballRig.palmOffsetOf: this body's own palm
  const past: { Left: V | null; Right: V | null } = { Left: null, Right: null }, pastIron: { Left: V | null; Right: V | null } = { Left: null, Right: null }; let ball: AbstractMesh | null = null, iron: Iron | null = null, look = 0, freed = Infinity, held: string | null = null, lean = 0; const v = new Vector3(), u = new Vector3(), far = o.tier === 'mobile' ? FAR.mobile : FAR.desktop;
  const find = (): void => { if (ball?.isDisposed()) ball = null; if (--look > 0 && ball) return; look = 60; ball ??= scene.meshes.find((m) => (m.metadata as { felPalmMirrorLeft?: boolean } | null)?.felPalmMirrorLeft) ?? null; iron = seenIron(scene, root.getAbsolutePosition()); };
  // a layer that turned a shoulder last may have left the joints under it where they were: the hands are read off the arm as it will be drawn
  const chain: TransformNode[] = []; for (const s of SIDES) { const up: TransformNode[] = []; for (let q: TransformNode | null = nodes[s]; q; q = q.parent as TransformNode | null) up.unshift(q); for (const q of up) if (!chain.includes(q)) chain.push(q); }
  const step = (dt: number): void => {
    const cam = scene.activeCamera; if (!root.isEnabled()) return;
    const d = cam ? Vector3.Distance(cam.globalPosition, nodes.Right.getAbsolutePosition()) : 0, w = Math.max(0, Math.min(1, (far[1] - d) / (far[1] - far[0])));
    if (w <= 0) { extras.apply(0); return; }
    find(); for (const q of chain) q.computeWorldMatrix(true);
    const mine = ball && (ball.parent === nodes.Left ? 'Left' : ball.parent === nodes.Right ? 'Right' : null), clip = o.clip();
    if (mine) { held = mine; freed = 0; } else if (held) { freed += Math.max(0, dt); if (freed > SNAP.sec) held = null; }
    if (mine) {      // the second hand draws the ball a little toward itself, so both palms can lie on it
      const o = mine === 'Left' ? 'Right' : 'Left', M = nodes[mine].getWorldMatrix().multiply(nodes[o].getWorldMatrix().clone().invert());
      const to = leanTo(extras.hand(mine), extras.hand(o), (c) => { Vector3.TransformCoordinatesToRef(v.set(c[0], c[1], c[2]), M, v); return [v.x, v.y, v.z]; }), palm = nodes[mine].metadata.felPalm as Vector3;
      const seated = Vector3.Distance(ball!.position, palm) < 0.002; lean += (to.deg * to.w - lean) * (dt < 0 ? 1 : 1 - Math.exp(-dt / LEAN.time)); palm.copyFrom(Vector3.FromArray(turn(about(rig.hands[mine].fore, lean * RAD), rig.hands[mine].ball))); if (seated) ball!.position.copyFrom(palm);
    } else if (lean !== 0) { lean = 0; for (const s of SIDES) (nodes[s].metadata.felPalm as Vector3).copyFrom(Vector3.FromArray(rig.hands[s].ball)); }
    for (const s of SIDES) {
      const n = nodes[s]; let thing: Thing | null = null, soon: Thing | null = null, near = 0, turned = 0, after = !mine && !!held && /shot|throw|float|layup|roll|follow|hook|fade/i.test(clip), name: HandShapeName = after ? (held === s ? 'release' : 'loose') : shapeForClip(clip), key = '';
      const M = n.getWorldMatrix(), iM = M.clone().invert(), size = Math.hypot(M.m[0], M.m[1], M.m[2]) || 1;
      const rimWord = mine !== s && (n.metadata as { felOnIron?: boolean | 'off' } | null)?.felOnIron, onIron = !!rimWord;   // rimReach has this hand on the rim: a ball still in the ring beside it is not what it holds
      if (ball?.isEnabled() && !onIron) {
        const r = ballRadius(ball); if (mine === s) v.copyFrom(ball.position); else { ball.computeWorldMatrix(true); Vector3.TransformCoordinatesToRef(ball.getAbsolutePosition(), iM, v); }
        const c: V = [v.x, v.y, v.z], p = past[s]; past[s] = c;
        near = mine === s ? 1 : handled(c, rig.hands[s]) ? ease((REACH_FAR + 0.06 - gapTo(c, rig.hands[s], r / size)) / (REACH_FAR + 0.06 - REACH_NEAR)) : 0;
        turned = mine && mine !== s && READY.clip.test(clip) && handled(c, rig.hands[s]) ? Math.max(near, ease((READY.none - gapTo(c, rig.hands[s], r / size)) / (READY.none - READY.full))) : near;
        if (Math.max(near, turned) > 0) { thing = ballThing(c, r / size); if (p && dt > 0 && len(sub(c, p)) > 0.0005 && len(sub(c, p)) < SOON.jump) soon = ballThing(add(c, sub(c, p), SOON.sec / dt), r / size); name = mine === s ? 'hold' : 'dribble'; key = `${c.map((q) => Math.round(q * 1000))}`; }
      }
      let ringed: V | null = null;
      if (iron && !thing) {
        const { at, R, tube } = iron;
        if (Vector3.DistanceSquared(at, n.getAbsolutePosition()) < (R + 0.3) ** 2) {
          Vector3.TransformCoordinatesToRef(at, iM, v); Vector3.TransformNormalToRef(Vector3.UpReadOnly, iM, u); const c: V = [v.x, v.y, v.z], up = unit([u.x, u.y, u.z]), t = ringThing(c, up, R / size, tube / size), g = t.room(rig.hands[s].knuckles), p = pastIron[s], q = t.aim(rig.hands[s])[1]; ringed = q;
          near = turned = ease((REACH_FAR - g) / (REACH_FAR - REACH_NEAR)); if (near > 0) { thing = t; name = 'rim'; if (p && dt > 0 && len(sub(q, p)) > SOON.reaching * dt / size && len(sub(q, p)) < SOON.jump) soon = ringThing(add(c, sub(q, p), SOON.sec / dt), up, R / size, tube / size); }
        }
      }
      if (rimWord === 'off') turned = 0;   // letting go: the fingers still keep clear of the bar, the palm no longer turns to it (it swung round by up to 108 degrees in a frame)
      pastIron[s] = ringed;
      extras.setHand(s, HAND_SHAPES[name], thing, near, dt, key, after && held === s ? SNAP.deg : 0, turned, soon);
    }
    extras.apply(w);
  };
  let prev = -1; const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);
  // the last step before the scene picks what to draw: every layer that moves the 22 has run, and the skeleton copies its nodes right after
  const obs = scene.onBeforeActiveMeshesEvaluationObservable.add(() => { const t = now(), dt = prev < 0 ? -1 : Math.min(0.1, Math.max(0, (t - prev) / 1000)); prev = t; step(dt); });
  const dispose = (): void => { scene.onBeforeActiveMeshesEvaluationObservable.remove(obs); };
  root.onDisposeObservable.addOnce(dispose);
  return { extras, step, dispose };
}
const ease = (x: number): number => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const gapTo = (c: V, h: HandFacts, r: number): number => Math.max(0, len(sub(c, h.knuckles)) - r);
/** On the palm's side of the hand, or beside it: a ball behind the back of the hand is not one to turn to. */
const handled = (c: V, h: HandFacts): boolean => { const l = h.fore, a = add(c, l, -dot(c, l)), b = add(h.ball, l, -dot(h.ball, l)); return dot(unit(a), unit(b)) > -0.8; };
/** The ball's own size, not its box's: a spinning ball's box grows by half. */
const _s = new Vector3();
function ballRadius(ball: AbstractMesh): number { const e = ball.getBoundingInfo().boundingBox.extendSize, m = ball.getWorldMatrix(); m.decompose(_s); return Math.min(e.x * Math.abs(_s.x), e.y * Math.abs(_s.y), e.z * Math.abs(_s.z)) || 0.12; }
