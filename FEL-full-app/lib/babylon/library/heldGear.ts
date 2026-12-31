// HANDS THAT HOLD (lane/workout-moves, 2026-12-28). Today's body has no finger bones, so a bench press, a pull-up and a row were done with flat
// open hands. The library shows one body at a time and a grip does not change inside a loop, so the hand is closed once, when the loop starts, by
// moving the hand's own vertices round a bar (a bend along the fingers and the thumb over them), and opened again after. No bone, no morph target,
// nothing per frame. The finished body has finger bones and its own hand shapes (anim/rigExtras.ts): it is left alone.
// What is held is drawn only when the stage asks (knob library.heldGear, ships 1): our own plain bar, dumbbell and kettlebell, carried by the hands.
import { Color3, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, VertexBuffer, type AbstractMesh, type Scene, type Skeleton, type TransformNode } from '@babylonjs/core';
import { findBone } from '../anim/boneLookup';
import { holdOf, type Hold } from '../anim/authored/exerciseHold';
import { heldGearOn } from '../../library/heldGearKnob';
export { heldGearOn, holdOf };

type Side = 'Left' | 'Right';
const SIDES: Side[] = ['Left', 'Right'];
export type Gear = 'bar' | 'handle' | 'dumbbells' | 'kettlebells' | 'trapbar' | 'longbar' | 'plate' | null;

/** Loops whose gear goes through something, so it is not drawn (measured: scripts/library-gear-tests.ts). THIS LIST ONLY SHRINKS: fix the loop, delete its line. */
export const GEARLESS: Readonly<Record<string, string>> = {
  'ex_incline_curl@bar': 'the arms hang behind the bench: a bar would go through the hips and the bench',
  'ex_chest_row@bar': 'the bar meets the bench\'s post and pad',
  'ex_renegade_row@kettlebells': 'the hands are flat on the floor, a bell would be 15 cm under it',
  'ex_renegade_row@dumbbells': 'the hands are flat on the floor, not on the handles',
  'ex_sl_box_squat@dumbbells': 'the arms reach out ahead for balance; the weights belong at the sides', 'ex_sl_box_squat@kettlebells': 'the same', 'ex_step_down_lat@dumbbells': 'the same',
  'ex_kneel_jump_squat@bar': 'the plates go through the floor as it lands on its knees',
};
/** The gear an exercise's own equipment list says is in the hands of a loop that holds something; null: draw nothing (never a guess). */
export function gearFor(clip: string | null, equipment: readonly string[]): Gear {
  const h = clip ? holdOf(clip) : null; if (!h || h.fixed) return null;
  const has = (...e: string[]) => e.some((x) => equipment.includes(x)), drawn = (g: Gear): Gear => (g && `${clip}@${g}` in GEARLESS ? null : g);
  if (h.frame) return drawn(has('trap-bar') ? 'trapbar' : null);
  if (h.pivot) return drawn(has('barbell', 'landmine') ? 'longbar' : has('dumbbell') ? 'dumbbells' : has('kettlebell') ? 'kettlebells' : null);
  if (h.plate) return drawn(has('barbell', 'plate') ? 'plate' : null);   // (the library lists a loose plate as a barbell)
  if (h.bar && has('barbell')) return drawn('bar');
  if (h.one) return drawn(has('kettlebell') ? 'kettlebells' : has('dumbbell') ? 'dumbbells' : null);
  if (h.rest) return drawn(has('barbell', 'ez-bar') ? 'bar' : null);
  if (h.kind === 'bar') return drawn( has('barbell', 'ez-bar') ? 'bar' : has('dumbbell') ? 'dumbbells' : has('kettlebell') ? 'kettlebells' : has('cable') ? 'handle' : null);
  return drawn(has('dumbbell') ? 'dumbbells' : has('kettlebell') ? 'kettlebells' : null);
}

/** where the bar runs through a closed hand: along the fingers and toward the palm, share of the hand's length (wrist to fingertip) */
export const GRIP_AT = { along: 0.47, palm: 0.15 } as const;
const smooth = (v: number, a: number, b: number) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };

/** One hand of a skinned body in the mesh's own bind space: its vertices and its frame (wrist, along the fingers, toward the palm, toward the thumb). */
export interface HandFrame { at: Vector3; along: Vector3; palm: Vector3; thumb: Vector3; len: number; verts: number[] }

export function handFrame(pos: ArrayLike<number>, idx: ArrayLike<number>, wgt: ArrayLike<number>, hand: number, wrist: Vector3, up: Vector3): HandFrame | null {
  const verts: number[] = []; let far = 0;
  const p = (v: number) => new Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
  for (let v = 0; v < pos.length / 3; v++) { let w = 0; for (let e = 0; e < 4; e++) if (idx[v * 4 + e] === hand) w += wgt[v * 4 + e]; if (w < 0.5) continue; verts.push(v); far = Math.max(far, Vector3.Distance(p(v), wrist)); }
  if (verts.length < 40) return null;
  const tip = Vector3.Zero(); let n = 0; for (const v of verts) { const q = p(v); if (Vector3.Distance(q, wrist) > far * 0.88) { tip.addInPlace(q); n++; } }
  tip.scaleInPlace(1 / n);
  const along = tip.subtract(wrist).normalize(), palm = up.scale(-1); palm.subtractInPlace(along.scale(Vector3.Dot(palm, along))).normalize();
  let thumb = Vector3.Cross(along, palm).normalize(), hi = 0, lo = 0;
  // the thumb is the side whose middle third sticks out furthest
  for (const v of verts) { const q = p(v).subtractInPlace(wrist), a = Vector3.Dot(q, along) / far; if (a < 0.25 || a > 0.65) continue; const s = Vector3.Dot(q, thumb); hi = Math.max(hi, s); lo = Math.min(lo, s); }
  if (-lo > hi) thumb = thumb.scale(-1);
  return { at: wrist.clone(), along, palm, thumb, len: far, verts };
}

/** The hand closed round a bar: every vertex of the fingers carried along a bend at the three rows of joints, the thumb laid over them. Writes `out`. */
export function closeHand(pos: ArrayLike<number>, out: Float32Array | number[], h: HandFrame, amount = 1): void {
  const L = h.len, joints: [number, number][] = [[0.52, 72], [0.70, 92], [0.84, 48]], turn = (s: number) => joints.reduce((a, [at, d]) => a + d * smooth(s, at - 0.05, at + 0.05), 0) * amount * (Math.PI / 180);
  // the bent centre line, in steps of a hundredth of the hand
  const line: [number, number, number][] = [[0, 0, 0]]; for (let i = 1; i <= 110; i++) { const t = turn((i - 0.5) / 100), [a, b] = line[i - 1]; line.push([a + Math.cos(t) / 100, b + Math.sin(t) / 100, turn(i / 100)]); }
  // the line the fingers lie along runs from the wrist to their tips, so its own depth under the palm's middle is taken off first
  for (const v of h.verts) {
    const q = new Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]).subtractInPlace(h.at);
    let s = Vector3.Dot(q, h.along) / L, d = Vector3.Dot(q, h.palm) / L, w = Vector3.Dot(q, h.thumb) / L;
    const isThumb = smooth(w, 0.15, 0.21) * (1 - smooth(s, 0.60, 0.68)) * smooth(s, 0.16, 0.30);
    if (isThumb > 0) {   // across the palm's edge, over the fingers' second row
      const a = isThumb * amount, w1 = w - 0.14, d1 = d, c = Math.cos(1.15 * a), sn = Math.sin(1.15 * a);
      w = 0.14 + w1 * c - (d1 - 0.05) * sn * 0.2; d = d1 + w1 * sn + 0.10 * a; s += 0.05 * a;
    } else if (s > 0.42) {
      const i = Math.min(109, Math.max(0, s * 100)), k = Math.floor(i), u = i - k, A = line[k], B = line[k + 1], t = A[2] + (B[2] - A[2]) * u;
      const ca = A[0] + (B[0] - A[0]) * u, cb = A[1] + (B[1] - A[1]) * u;
      s = ca - Math.sin(t) * d; d = cb + Math.cos(t) * d;
    }
    const r = h.along.scale(s * L).addInPlace(h.palm.scale(d * L)).addInPlace(h.thumb.scale(w * L)).addInPlace(h.at);
    out[v * 3] = r.x; out[v * 3 + 1] = r.y; out[v * 3 + 2] = r.z;
  }
}

export interface HeldHandle { show(clip: string | null, gear?: Gear): void; dispose(): void; /** each hand's own line through the fist, toward the thumb (left, right), as posed now: the probe holds it against the bar */ grips(): Vector3[] }

/** Mount on the library's body: `show` closes the hands the loop holds with (and draws the gear asked for), or opens them. Null: a body whose hands
 *  this does not know (finger bones of its own, no skinned body mesh). */
export function mountHeld(scene: Scene, body: { root: TransformNode; meshes: AbstractMesh[]; skeleton: Skeleton }): HeldHandle | null {
  if (body.skeleton.bones.some((b) => /Index|Thumb/i.test(b.name))) return null;
  const skinned = body.meshes.filter((m): m is Mesh => m instanceof Mesh && !!m.skeleton && /^Body|^body|skin/i.test(m.name)).sort((a, b) => b.getTotalVertices() - a.getTotalVertices())[0];
  // (each part of a kit body carries a skeleton object of its own over the same nodes: the hands' bones are the body mesh's)
  const sk = skinned?.skeleton ?? body.skeleton, bones = { Left: findBone(sk, 'LeftHand'), Right: findBone(sk, 'RightHand') }, nodes = { Left: bones.Left?.getTransformNode() ?? null, Right: bones.Right?.getTransformNode() ?? null };
  if (!skinned || !bones.Left || !bones.Right || !nodes.Left || !nodes.Right) return null;
  const raw = skinned.getVerticesData(VertexBuffer.PositionKind), J = skinned.getVerticesData(VertexBuffer.MatricesIndicesKind), W = skinned.getVerticesData(VertexBuffer.MatricesWeightsKind), nrm = skinned.getVerticesData(VertexBuffer.NormalKind);
  if (!raw || !J || !W) return null;
  // the wrist in the mesh's bind space: the bone's own bind, undone
  const wrist = (s: Side) => Vector3.TransformCoordinates(Vector3.Zero(), bones[s]!.getAbsoluteInverseBindMatrix().clone().invert());
  const arm = (s: Side) => { const f = findBone(sk, `${s}ForeArm`); return f ? wrist(s).subtract(Vector3.TransformCoordinates(Vector3.Zero(), f.getAbsoluteInverseBindMatrix().clone().invert())) : Vector3.Right(); };
  const hipsB = findBone(sk, 'Hips'), headB = findBone(sk, 'Head'); if (!hipsB || !headB) return null;
  const at0 = (b: typeof hipsB) => Vector3.TransformCoordinates(Vector3.Zero(), b!.getAbsoluteInverseBindMatrix().clone().invert()), up = at0(headB).subtract(at0(hipsB)); { const a = arm('Right').normalize(); up.subtractInPlace(a.scale(Vector3.Dot(up, a))).normalize(); }
  const base = Float32Array.from(raw), baseN = nrm ? Float32Array.from(nrm) : null, frames = Object.fromEntries(SIDES.map((s) => [s, handFrame(base, J, W, bones[s]!.getIndex(), wrist(s), up)])) as Record<Side, HandFrame | null>;
  if (!frames.Left || !frames.Right) return null;
  let state = '', own = false;
  const shape = (hold: Hold | null) => {
    const k = hold ? `${hold.hands ?? 'both'}${hold.one && hold.asKeyed ? ' cupped' : ''}` : ''; if (k === state) return; state = k;
    if (!own) { own = true; skinned.makeGeometryUnique(); }
    const out = Float32Array.from(base); for (const s of SIDES) if (hold && (!hold.hands || hold.hands === s)) closeHand(base, out, frames[s]!, hold.one && hold.asKeyed ? 0.45 : 1);
    skinned.setVerticesData(VertexBuffer.PositionKind, out, true);
    if (baseN) {   // the light on the closed fingers: the hand's own faces, the rest of the body's as shipped
      const n = Float32Array.from(baseN);
      if (hold) { const ix = skinned.getIndices()!, hot = new Set(SIDES.flatMap((s) => (!hold.hands || hold.hands === s ? frames[s]!.verts : []))), sum = new Map<number, Vector3>();
        for (let i = 0; i < ix.length; i += 3) { if (!hot.has(ix[i]) && !hot.has(ix[i + 1]) && !hot.has(ix[i + 2])) continue; const [a, b, c] = [0, 1, 2].map((e) => Vector3.FromArray(out, ix[i + e] * 3)), f = Vector3.Cross(b.subtract(a), c.subtract(a)); for (let e = 0; e < 3; e++) { const v = ix[i + e]; (sum.get(v) ?? sum.set(v, Vector3.Zero()).get(v)!).addInPlace(f); } }
        for (const v of hot) { const f = sum.get(v); if (!f || f.lengthSquared() < 1e-16) continue; f.normalize().scaleInPlace(facing >= 0 ? 1 : -1).toArray(n, v * 3); } }
      skinned.setVerticesData(VertexBuffer.NormalKind, n, true);
    }
  };
  // which way this file's faces are wound against its own normals
  let facing = 0; if (baseN) { const ix = skinned.getIndices()!; for (let i = 0; i < ix.length; i += 300) { const [a, b, c] = [0, 1, 2].map((e) => Vector3.FromArray(base, ix[i + e] * 3)); facing += Math.sign(Vector3.Dot(Vector3.Cross(b.subtract(a), c.subtract(a)), Vector3.FromArray(baseN, ix[i] * 3))); } }

  // ── the gear ──
  let showing = '';
  let made: { root: Mesh; kind: Exclude<Gear, null> }[] = [], kind: Gear = null, wearing: Hold | null = null, mat: { iron: StandardMaterial; steel: StandardMaterial } | null = null;
  const paint = () => { if (mat) return mat; const m = (n: string, c: Color3, s: number) => { const x = new StandardMaterial(n, scene); x.diffuseColor = c; x.specularColor = new Color3(s, s, s); return x; }; return (mat = { iron: m('heldIron', new Color3(0.10, 0.11, 0.13), 0.10), steel: m('heldSteel', new Color3(0.58, 0.60, 0.64), 0.35) }); };
  const rod = (n: string, len: number, r: number, x: number, m: StandardMaterial, root: Mesh, seg = 16) => { const c = MeshBuilder.CreateCylinder(n, { height: len, diameter: r * 2, tessellation: seg }, scene); c.rotation.z = Math.PI / 2; c.position.x = x; c.material = m; c.parent = root; c.isPickable = false; return c; };
  const build = (g: Exclude<Gear, null>, big: boolean): Mesh => {
    const { iron, steel } = paint(), root = new Mesh(`held_${g}`, scene); root.rotationQuaternion = new Quaternion();
    if (g === 'longbar') {   // from the end on the floor (the root) to past the hands, the plate where the row says
      const [, , long, at] = wearing!.pivot!; rod('heldLong', long, 0.016, long / 2, steel, root); rod('heldFoot', 0.10, 0.035, 0.05, iron, root); rod('heldPlate', 0.045, 0.13, at, iron, root, 28); return root;
    }
    if (g === 'plate') { rod('heldPlate', 0.035, 0.165, 0, iron, root, 32); rod('heldHub', 0.045, 0.045, 0, steel, root, 20); return root; }
    if (g === 'bar' || g === 'handle') { const half = g === 'handle' ? 0.5 : 0.86; rod('heldBar', half * 2, 0.014, 0, steel, root); if (g === 'bar') for (const s of [-1, 1]) { rod('heldPlate', 0.045, big ? 0.215 : 0.13, s * (half - 0.16), iron, root, 28); rod('heldCollar', 0.03, 0.028, s * (half - 0.12), steel, root); } }
    else if (g === 'trapbar') {   // a six-sided frame round the legs: the two handles run front to back inside it, the plates out at the sides
      const side = 0.30, deep = 0.24, wide = 0.42, tube = (x1: number, z1: number, x2: number, z2: number) => { const l = Math.hypot(x2 - x1, z2 - z1), c = MeshBuilder.CreateCylinder('heldFrame', { height: l, diameter: 0.03, tessellation: 12 }, scene); c.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(), new Vector3((x2 - x1) / l, 0, (z2 - z1) / l), new Quaternion()); c.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); c.material = steel; c.parent = root; c.isPickable = false; };
      for (const s of [-1, 1]) { tube(-side * 0.6, s * deep, side * 0.6, s * deep); for (const e of [-1, 1]) tube(e * side * 0.6, s * deep, e * wide, 0); tube(s * side * 0.86, -deep * 0.62, s * side * 0.86, deep * 0.62); rod('heldSleeve', 0.40, 0.018, s * (wide + 0.20), steel, root); rod('heldPlate', 0.045, 0.215, s * (wide + 0.12), iron, root, 28); }
    }
    else if (g === 'dumbbells') { rod('heldGrip', 0.15, 0.015, 0, steel, root); for (const s of [-1, 1]) rod('heldHead', 0.075, 0.055, s * 0.105, iron, root, 6); }
    else { const ring = MeshBuilder.CreateTorus('heldRing', { diameter: 0.115, thickness: 0.028, tessellation: 20 }, scene); ring.rotation.x = Math.PI / 2; ring.position.y = -0.045; ring.material = iron; ring.parent = root; const ball = MeshBuilder.CreateSphere('heldBall', { diameter: 0.185, segments: 12 }, scene); ball.position.y = -0.165; ball.material = iron; ball.parent = root; ring.isPickable = ball.isPickable = false; }
    return root;
  };
  const clear = () => { for (const m of made) m.root.dispose(); made = []; kind = null; };
  /** the bar's place and line in a hand, in the world, from the bone as it is this frame */
  const chain = (n: TransformNode) => { const up: TransformNode[] = []; for (let x: TransformNode | null = n; x; x = x.parent as TransformNode | null) up.unshift(x); for (const x of up) x.computeWorldMatrix(true); };
  const grip = (s: Side) => {
    const h = frames[s]!, inv = bones[s]!.getAbsoluteInverseBindMatrix(), w = nodes[s]!.getWorldMatrix(), P = (v: Vector3) => Vector3.TransformCoordinates(Vector3.TransformCoordinates(v, inv), w);
    const c = h.at.add(h.along.scale(h.len * GRIP_AT.along)).add(h.palm.scale(h.len * GRIP_AT.palm)), at = P(c);
    return { at, thumb: P(c.add(h.thumb.scale(0.1))).subtract(at).normalize(), away: P(c.add(h.along.scale(0.1))).subtract(at).normalize() };
  };
  const place = () => {
    if (!made.length || !wearing) return; chain(nodes.Left!); chain(nodes.Right!);
    const put = (m: Mesh, at: Vector3, x: Vector3, down: Vector3) => { const ax = x.normalizeToNew(), y = down.scale(-1); y.subtractInPlace(ax.scale(Vector3.Dot(y, ax))).normalize(); m.position.copyFrom(at); Quaternion.RotationQuaternionFromAxisToRef(ax, y, Vector3.Cross(ax, y), m.rotationQuaternion!); };
    if (wearing.rest) {   // on the body: across the crooks of the elbows, or on the fronts of the shoulders
      const [aL, aR, fL, fR, sp] = lean.map((n) => { chain(n!); return n!.getAbsolutePosition(); }), hL = grip('Left').at, hR = grip('Right').at, mid = (a: Vector3, b: Vector3) => a.add(b).scaleInPlace(0.5), across = aR.subtract(aL);
      const s = mid(aL, aR), up = s.subtract(sp).normalize(), front = Vector3.Cross(up, across).normalize(); if (Vector3.Dot(front, mid(hL, hR).subtractInPlace(s)) < 0) front.scaleInPlace(-1);
      const at = wearing.rest === 'elbows' ? (() => { const e = mid(fL, fR), inside = mid(s, mid(hL, hR)).subtractInPlace(e); return e.addInPlace(inside.normalize().scaleInPlace(0.06)).addInPlace(front.scaleInPlace(0.065)); })()   // (forward of the elbows too: over them it ran through the shirt)
        : s.addInPlace(front.scaleInPlace(0.115)).addInPlace(up.scaleInPlace(0.065));
      put(made[0].root, at, across, new Vector3(0, -1, 0)); return;
    }
    if (kind === 'trapbar') { const l = grip('Left'), r = grip('Right'); put(made[0].root, l.at.add(r.at).scaleInPlace(0.5), r.at.subtract(l.at), new Vector3(0, -1, 0)); return; }
    if (kind === 'longbar') {   // from its foot on the floor through the hands
      const [x, z] = wearing.pivot!, held = SIDES.filter((s) => !wearing!.hands || wearing!.hands === s).map((s) => grip(s).at), to = held.reduce((a, b) => a.add(b)).scaleInPlace(1 / held.length), from = new Vector3(x, 0.036, z);
      put(made[0].root, from, to.subtract(from), new Vector3(0, -1, 0)); return;
    }
    if (kind === 'plate') {   // its rim in both hands, its face to the front
      const l = grip('Left'), r = grip('Right'), rim = r.at.subtract(l.at).normalize(), face = l.away.add(r.away); face.subtractInPlace(rim.scale(Vector3.Dot(face, rim)));
      put(made[0].root, l.at.add(r.at).scaleInPlace(0.5), face, rim); return;
    }
    if (kind === 'bar' && wearing.hands) { const g = grip(wearing.hands), level = new Vector3(g.thumb.x, 0, g.thumb.z); put(made[0].root, g.at, level, new Vector3(0, -1, 0)); return; }   // (balanced in one fist)
    if (wearing.one) {   // half-way between the hands: a kettlebell by its handle, a dumbbell on end, its upper head in the palms
      const l = grip('Left'), r = grip('Right'), at = l.at.add(r.at).scaleInPlace(0.5), away = wearing.stands === 'down' ? new Vector3(0, -1, 0) : l.away.add(r.away).normalize();
      if (kind === 'kettlebells') put(made[0].root, at, r.at.subtract(l.at), new Vector3(0, wearing.stands === 'up' ? 1 : -1, 0)); else put(made[0].root, at.addInPlace(away.scale(0.07)), away, r.at.subtract(l.at));
      return;
    }
    if (kind === 'bar' || kind === 'handle') { const l = grip('Left'), r = grip('Right'); put(made[0].root, l.at.add(r.at).scaleInPlace(0.5), r.at.subtract(l.at), new Vector3(0, -1, 0)); return; }
    const sides = SIDES.filter((s) => !wearing!.hands || wearing!.hands === s);
    sides.forEach((s, i) => { const g = grip(s); if (made[i]) put(made[i].root, g.at, g.thumb, kind === 'kettlebells' ? new Vector3(0, -1, 0) : g.away); });
  };
  const lean = ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'Spine1'].map((n) => findBone(sk, n)?.getTransformNode() ?? null);
  const obs = scene.onBeforeRenderObservable.add(place);
  return {
    show(clip, gear = null) {
      const now = `${clip}|${gear}`; if (now === showing) return; showing = now;
      const h = clip ? holdOf(clip) : null; shape(h); wearing = h; clear();
      if (!h || !gear) return; kind = gear;
      const n = gear === 'bar' || gear === 'handle' || gear === 'longbar' || gear === 'plate' || h.hands || h.one || h.frame ? 1 : 2; for (let i = 0; i < n; i++) made.push({ root: build(gear, !!h.big), kind: gear });
      place();
    },
    grips: () => { chain(nodes.Left!); chain(nodes.Right!); return SIDES.map((x) => grip(x).thumb); },
    dispose() { scene.onBeforeRenderObservable.remove(obs); clear(); shape(null); mat?.iron.dispose(); mat?.steel.dispose(); mat = null; },
  };
}
