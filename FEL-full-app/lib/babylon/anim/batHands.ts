// batHands (lane/bat-elbow, 2026-12-29): the batter's hands closed on the handle.
//
// WHY. The bat is strung through a point 7 cm past each wrist (modes/baseballBat.ts), and the hands stay the clip's: flat, open, the palm 60 to 90
// degrees off the handle, the two fists changing places along it through the swing. So the bat looked stuck to two open hands.
//
// WHAT. After the bat is placed, each hand is put on it: the lead hand over the knob, the rear hand above it, the thumb toward the barrel, the
// fingers closed round it (the hand's own vertices, moved once, the way library/heldGear.ts closes a hand round a bar). The arm reaches for that place with its elbow on the side
// it had, and half of the hand's roll is taken by the forearm, as a real one does. THE BAT DOES NOT MOVE FOR IT: it is placed first, from the clip's own
// hands, and those are put back once the picture is drawn, so the bat, the ball and the result never see this.
import { Matrix, Quaternion, Vector3, VertexBuffer, type AbstractMesh, type Mesh, type Observer, type Scene, type TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { handFrame, type HandFrame } from '../library/heldGear';
import { reachArm } from './HandIK';

export const BAT_HANDS_ON = 1;   // on since 2026-12-29 (owner: "Switch on what's built")
export const batHandsOn = (): boolean => feel('anim.batHandsOn', BAT_HANDS_ON) >= 0.5;

/** Where each fist closes, metres up from the knob's end: a fist is 9 cm wide, so they touch. New numbers. */
export const FIST_AT = { lead: 0.045, rear: 0.135 } as const;
/** A handle lies slantwise across the palm, from the pad under the little finger to the first joint of the index: `shape` degrees are closed into the
 *  fist, and the hand may turn `give` more or less on it before the wrist has to bend. New numbers. */
export const GRIP_SLANT = { shape: 20, give: 30 } as const;
/** Where the handle runs through the closed fist, shares of the hand's length (wrist to fingertip): along it at the middle of the palm, and out from the palm. */
export const FIST_HOLE = { along: 0.47, palm: 0.15 } as const;
/** The three rows of finger joints (share of the hand's length at the middle finger) and how far each closes, degrees. */
const ROWS = [[0.52, 72], [0.70, 92], [0.84, 48]] as const;
/** The share of the hand's roll that the forearm takes. New number. */
export const ROLL_IN_FOREARM = 0.5;
/** Seconds to take the bat again once both hands are back on it. New number. */
export const TAKE_SEC = 0.12;

const SIDES = ['Left', 'Right'] as const;
type Side = (typeof SIDES)[number];
const RAD = Math.PI / 180;

/**
 * The hand's own frame, from the palm. handFrame draws the line from the wrist's joint to the fingertips, and on the women's body that joint lies off
 * the palm's thumb edge, so the little finger read as the thumb. Here the line runs through the middle of the palm.
 */
export function palmFrame(pos: ArrayLike<number>, h: HandFrame): HandFrame {
  const p = (v: number) => new Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]).subtractInPlace(h.at);
  const mean = (lo: number, hi: number) => {   // the middle of a slice of the hand: halfway between its edges, not where the points are thickest
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, s = 0, n = 0;
    for (const v of h.verts) { const q = p(v), x = Vector3.Dot(q, h.along) / h.len; if (x < lo || x > hi) continue; const w = Vector3.Dot(q, h.thumb), e = Vector3.Dot(q, h.palm); a = Math.min(a, w); b = Math.max(b, w); c = Math.min(c, e); d = Math.max(d, e); s += x * h.len; n++; }
    return n ? h.along.scale(s / n).addInPlace(h.thumb.scale((a + b) / 2)).addInPlace(h.palm.scale((c + d) / 2)) : null;
  };
  const heel = mean(0.24, 0.36), tips = mean(0.85, 1.01); if (!heel || !tips) return h;
  const along = tips.subtract(heel).normalize(), palm = h.palm.subtract(along.scale(Vector3.Dot(h.palm, along))).normalize(), thumb = Vector3.Cross(along, palm).normalize();
  const at = heel.subtract(along.scale(Vector3.Dot(heel, along)));   // where that line passes the wrist
  let hi = 0, lo = 0; for (const v of h.verts) { const q = p(v).subtractInPlace(at), a = Vector3.Dot(q, along) / h.len; if (a < 0.4 || a > 0.75) continue; const s = Vector3.Dot(q, thumb); hi = Math.max(hi, s); lo = Math.min(lo, s); }
  if (-lo > hi) thumb.scaleInPlace(-1);
  return { at: at.addInPlace(h.at), along, palm, thumb, len: h.len, verts: h.verts };
}

const ease = (x: number, a: number, b: number): number => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const SLANT = Math.tan(GRIP_SLANT.shape * RAD);
/** How much each of the hand's points belongs to the thumb: by the way along the skin from its tip, since the thumb and the index stand side by side. */
export function thumbShare(pos: ArrayLike<number>, tris: ArrayLike<number>, h: HandFrame): Map<number, number> {
  const mine = new Set(h.verts), next = new Map<number, Set<number>>(), key = new Map<string, number>(), same = new Map<number, number>(), V = (v: number) => new Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
  for (const v of h.verts) { const k = [0, 1, 2].map((e) => Math.round((pos[v * 3 + e] / h.len) * 2000)).join(); if (!key.has(k)) key.set(k, v); same.set(v, key.get(k)!); }   // (a seam of the skin's picture splits a point in two)
  const join = (a: number, b: number) => { if (!mine.has(a) || !mine.has(b)) return; const x = same.get(a)!, y = same.get(b)!; if (x === y) return; (next.get(x) ?? next.set(x, new Set()).get(x)!).add(y); (next.get(y) ?? next.set(y, new Set()).get(y)!).add(x); };
  for (let i = 0; i < tris.length; i += 3) { join(tris[i], tris[i + 1]); join(tris[i + 1], tris[i + 2]); join(tris[i + 2], tris[i]); }
  let tip = -1, best = -Infinity; for (const v of h.verts) { const q = V(v).subtractInPlace(h.at), a = Vector3.Dot(q, h.along) / h.len, w = Vector3.Dot(q, h.thumb) / h.len, d = Vector3.Dot(q, h.palm) / h.len; if (a > 0.72) continue; const x = w + 0.7 * d + 0.3 * a; if (x > best) { best = x; tip = same.get(v)!; } }
  const far = new Map<number, number>([[tip, 0]]), open = new Set([tip]);
  while (open.size) { let v = -1, m = Infinity; for (const o of open) if (far.get(o)! < m) { m = far.get(o)!; v = o; } open.delete(v); if (m > 0.6 * h.len) continue; for (const n of next.get(v) ?? []) { const d = m + Vector3.Distance(V(v), V(n)); if (d < (far.get(n) ?? Infinity)) { far.set(n, d); open.add(n); } } }
  const out = new Map<number, number>(); for (const v of h.verts) { const k = 1 - ease((far.get(same.get(v)!) ?? Infinity) / h.len, 0.26, 0.42); if (k > 0) out.set(v, k); }
  return out;
}
/** The hand closed round a handle that lies slantwise across it, the thumb over the fingers. Writes `out`. */
export function closeFist(pos: ArrayLike<number>, tris: ArrayLike<number>, out: Float32Array | number[], h: HandFrame): void {
  const L = h.len, turn = (s: number) => ROWS.reduce((a, [at, d]) => a + d * ease(s, at - 0.05, at + 0.05), 0) * RAD, line: [number, number, number][] = [[0, 0, 0]];
  for (let i = 1; i <= 130; i++) { const t = turn((i - 0.5) / 100), [a, b] = line[i - 1]; line.push([a + Math.cos(t) / 100, b + Math.sin(t) / 100, turn(i / 100)]); }
  const thumb = thumbShare(pos, tris, h);
  // the thumb: turned about its root until it lies across the fingers' second row
  const root = [0.33, 0.13, 0.05], from = new Vector3(0.34, 0.16, 0.14).normalize(), to = new Vector3(0.24, -0.10, 0.28).normalize(), ax = Vector3.Cross(from, to).normalize(), swing = Math.acos(Vector3.Dot(from, to));
  for (const v of h.verts) {
    const q = new Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]).subtractInPlace(h.at), k = thumb.get(v) ?? 0; let s = Vector3.Dot(q, h.along) / L, d = Vector3.Dot(q, h.palm) / L, w = Vector3.Dot(q, h.thumb) / L;
    const s0 = s, w0 = w, d0 = d, s1 = s - w * SLANT;
    if (s1 > 0.42) { const i = Math.min(129, Math.max(0, s1 * 100)), n = Math.floor(i), u = i - n, A = line[n], B = line[n + 1], t = A[2] + (B[2] - A[2]) * u; s = A[0] + (B[0] - A[0]) * u - Math.sin(t) * d0 + w * SLANT; d = A[1] + (B[1] - A[1]) * u + Math.cos(t) * d0; }
    if (k > 0) { const p = new Vector3(s0 - root[0], w0 - root[1], d0 - root[2]).applyRotationQuaternionToRef(Quaternion.RotationAxis(ax, swing * k), new Vector3()), m = ease(k, 0, 0.3); s += (p.x + root[0] - s) * m; w += (p.y + root[1] - w) * m; d += (p.z + root[2] - d) * m; }
    const o = h.along.scale(s * L).addInPlace(h.palm.scale(d * L)).addInPlace(h.thumb.scale(w * L)).addInPlace(h.at); out[v * 3] = o.x; out[v * 3 + 1] = o.y; out[v * 3 + 2] = o.z;
  }
}

/** The straightest an arm may be pulled by the handle, share of its length: past this the fists slide up it instead. New number. */
export const REACH = 0.975;
/** The furthest the fists slide up the handle, metres. New number. */
export const SLIDE = 0.14;
/** The most a hand turns round the handle in a second, degrees. New number: it only bites while the forearm lies along the bat, where the way the hand points is undefined. */
export const ROUND_RATE = 1300;

/** Which way a closed hand points away from the handle (square to it): away from the elbow. Where the forearm lies along the bat that says nothing, so
 *  the hand keeps the way it had (`last`) and turns toward the new one no faster than `most` radians. Pure. */
export function pointsAway(barrel: Vector3, elbow: Vector3, fist: Vector3, last: Vector3 | null, most: number): Vector3 {
  const square = (v: Vector3) => v.subtract(barrel.scale(Vector3.Dot(v, barrel))), want = square(fist.subtract(elbow).normalize()), sure = want.length();
  let from = last ? square(last) : want; if (from.lengthSquared() < 1e-6) from = want; if (from.lengthSquared() < 1e-6) from = square(Math.abs(barrel.y) < 0.9 ? Vector3.Up() : Vector3.Right());
  from = from.normalizeToNew(); if (sure < 1e-4) return from;
  const angle = Math.atan2(Vector3.Dot(Vector3.Cross(from, want), barrel), Vector3.Dot(from, want)), trust = Math.min(1, (sure / 0.5) ** 2), turn = last ? Math.max(-most, Math.min(most, angle * trust)) : angle;
  return from.scale(Math.cos(turn)).addInPlace(Vector3.Cross(barrel, from).scaleInPlace(Math.sin(turn))).normalize();
}
/** The closed hand's two axes for that way: `along` from the wrist to the fingertips, `thumb` across the palm. The handle lies slantwise across them (GRIP_SLANT). */
export function gripAxes(barrel: Vector3, flat: Vector3, elbow: Vector3, fist: Vector3): { along: Vector3; thumb: Vector3 } {
  const d = fist.subtract(elbow).normalize(), rest = GRIP_SLANT.shape * RAD, give = GRIP_SLANT.give * RAD, off = Math.atan2(Vector3.Dot(d, barrel), Math.max(0, Vector3.Dot(d, flat))), t = rest + give * Math.tanh((off - rest) / give), c = Math.cos(t), n = Math.sin(t);
  return { along: flat.scale(c).addInPlace(barrel.scale(n)), thumb: barrel.scale(c).subtractInPlace(flat.scale(n)) };
}
/** How far up the handle the fists must slide for a wrist at `wrist` to stay within `reach` of the shoulder. Pure. */
export function slideFor(shoulder: Vector3, wrist: Vector3, barrel: Vector3, reach: number): number {
  const v = wrist.subtract(shoulder), b = Vector3.Dot(v, barrel), c = v.lengthSquared() - reach * reach; if (c <= 0) return 0;
  return Math.max(0, Math.min(SLIDE, -b - Math.sqrt(Math.max(0, b * b - c))));
}

/** The part of a turn that is about `axis` (unit), and the angle of it, -180 to 180. */
export function rollOf(q: Quaternion, axis: Vector3): number {
  const s = q.w < 0 ? -1 : 1, a = 2 * Math.atan2(s * (q.x * axis.x + q.y * axis.y + q.z * axis.z), s * q.w);
  return a > Math.PI ? a - 2 * Math.PI : a;
}

/** The turn that carries one pair of square axes onto another. */
function turnOnto(a1: Vector3, t1: Vector3, a2: Vector3, t2: Vector3): Quaternion {
  const m = (a: Vector3, t: Vector3) => { const x = a.normalizeToNew(), y = t.subtract(x.scale(Vector3.Dot(t, x))).normalize(); return Quaternion.RotationQuaternionFromAxis(x, y, Vector3.Cross(x, y)); };
  return m(a2, t2).multiply(m(a1, t1).conjugateInPlace()).normalize();
}

interface One { side: Side; arm: TransformNode; fore: TransformNode; hand: TransformNode; f: HandFrame; along: Vector3; thumb: Vector3; palm: Vector3; hole: Vector3; rest: Quaternion; axis: Vector3; flat: Vector3 | null; roll: number | null }
export interface Seen { off: number; slip: number; bend: number; roll: number; w: number }
export interface BatHands { /** after the bat is placed, before the picture */ step(held: boolean): void; dispose(): void; /** each fist's distance from the handle's line and the wrist's bend, last frame: the tests and the probe read it */ seen(): Seen[] }

/** Take hold of `bat` (its barrel along its own +Y, `len` long) with the hands of the body these two nodes belong to. Null: a body whose hands this does not know. */
export function mountBatHands(scene: Scene, nodes: Record<Side, TransformNode>, bat: AbstractMesh, len: number): BatHands | null {
  const skin = scene.meshes.filter((m): m is Mesh => /^Body|skin/i.test(m.name) && !!m.skeleton && m.skeleton.bones.some((b) => b.getTransformNode() === nodes.Left) && m.isVerticesDataPresent(VertexBuffer.MatricesWeightsKind))
    .sort((a, b) => b.getTotalVertices() - a.getTotalVertices())[0];
  if (!skin || skin.skeleton!.bones.some((b) => /Index|Thumb/i.test(b.name))) return null;
  const sk = skin.skeleton!, boneOf = (n: TransformNode) => sk.bones.find((b) => b.getTransformNode() === n)!, back = (n: TransformNode) => boneOf(n).getAbsoluteInverseBindMatrix(), at0 = (n: TransformNode) => Vector3.TransformCoordinates(Vector3.Zero(), back(n).clone().invert());
  const raw = skin.getVerticesData(VertexBuffer.PositionKind), J = skin.getVerticesData(VertexBuffer.MatricesIndicesKind), W = skin.getVerticesData(VertexBuffer.MatricesWeightsKind), nrm = skin.getVerticesData(VertexBuffer.NormalKind);
  const named = (re: RegExp) => sk.bones.find((b) => re.test(b.name) && b.getTransformNode())?.getTransformNode() ?? null, hips = named(/Hips/i), head = named(/Head(?!Top)/i);
  if (!raw || !J || !W || !hips || !head) return null;
  const base = Float32Array.from(raw), baseN = nrm ? Float32Array.from(nrm) : null, side = at0(nodes.Right).subtract(at0(nodes.Left)).normalize(), up = at0(head).subtract(at0(hips)); up.subtractInPlace(side.scale(Vector3.Dot(up, side))).normalize();
  const hands: One[] = [];
  for (const s of SIDES) {
    const hand = nodes[s], fore = hand.parent as TransformNode | null, arm = fore?.parent as TransformNode | null; if (!fore || !arm || !hand.rotationQuaternion || !fore.rotationQuaternion || !arm.rotationQuaternion) return null;
    const whole = handFrame(base, J, W, boneOf(hand).getIndex(), at0(hand), up); if (!whole) return null;
    const f = palmFrame(base, whole), inv = back(hand), dir = (v: Vector3) => Vector3.TransformNormal(v, inv).normalize();
    hands.push({ side: s, arm, fore, hand, f, along: dir(f.along), thumb: dir(f.thumb), palm: dir(f.palm), hole: Vector3.TransformCoordinates(f.at.add(f.along.scale(f.len * FIST_HOLE.along)).add(f.palm.scale(f.len * FIST_HOLE.palm)), inv), rest: hand.rotationQuaternion.clone(), axis: hand.position.normalizeToNew(), flat: null, roll: null });
  }
  let closed = false, own = false, w = 1, kept: [TransformNode, Quaternion][] = [], last: Seen[] = [];
  const shape = (on: boolean) => {
    if (closed === on) return; closed = on; if (!own) { own = true; skin.makeGeometryUnique(); }
    const out = Float32Array.from(base); if (on) for (const h of hands) closeFist(base, skin.getIndices()!, out, h.f); skin.setVerticesData(VertexBuffer.PositionKind, out, true);
    if (!baseN) return; const n = Float32Array.from(baseN);
    if (on) {   // the light on the closed fingers: from the hand's own faces, turned the way this file's normals point
      const ix = skin.getIndices()!, hot = new Set(hands.flatMap((h) => h.f.verts)), sum = new Map<number, Vector3>(); let way = 0;
      const V = (p: Float32Array, i: number) => Vector3.FromArray(p, i * 3), face = (p: Float32Array, i: number) => { const a = V(p, ix[i]); return Vector3.Cross(V(p, ix[i + 1]).subtractInPlace(a), V(p, ix[i + 2]).subtractInPlace(a)); };
      for (let i = 0; i < ix.length; i += 3) { if (!hot.has(ix[i]) && !hot.has(ix[i + 1]) && !hot.has(ix[i + 2])) continue; way += Math.sign(Vector3.Dot(face(base, i), V(baseN, ix[i]))); const g = face(out, i); for (let e = 0; e < 3; e++) { const v = ix[i + e], x = sum.get(v); if (x) x.addInPlace(g); else sum.set(v, g.clone()); } }
      for (const v of hot) { const g = sum.get(v); if (g && g.lengthSquared() > 1e-20) g.normalize().scaleInPlace(way < 0 ? -1 : 1).toArray(n, v * 3); }
    }
    skin.setVerticesData(VertexBuffer.NormalKind, n, true);
  };
  const put = () => { for (const [n, q] of kept) n.rotationQuaternion!.copyFrom(q); kept = []; };
  const obs: Observer<Scene> | null = scene.onAfterRenderObservable.add(() => { if (skin.isDisposed()) scene.onAfterRenderObservable.remove(obs); else put(); });
  const world = (h: One) => { h.arm.computeWorldMatrix(true); h.fore.computeWorldMatrix(true); return h.hand.computeWorldMatrix(true); };
  const barrel = new Vector3(), inv = new Matrix();
  return {
    seen: () => last,
    step(held) {
      if (kept.length) put(); last = [];
      const on = batHandsOn(); if (!held || !on) { w = 0; for (const h of hands) h.flat = h.roll = null; shape(false); return; }
      shape(true); const dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000 || 1 / 60); w = Math.min(1, w + dt / TAKE_SEC); const k = w * w * (3 - 2 * w);
      Vector3.Up().rotateByQuaternionToRef(bat.rotationQuaternion!, barrel); const knob = bat.position.subtract(barrel.scale(len / 2)), size = Math.abs(bat.scaling.y) || 1;
      // each hand's place first (from the clip's own elbow), so that both fists slide up the handle together when an arm would not reach
      const plans = hands.map((h) => {
        const nodesOf = [h.arm, h.fore, h.hand], was = nodesOf.map((n) => n.rotationQuaternion!.clone()); nodesOf.forEach((n, i) => kept.push([n, was[i]]));
        const m = world(h), P = (v: Vector3) => Vector3.TransformCoordinates(v, m), D = (v: Vector3) => Vector3.TransformNormal(v, m).normalize(), wrist0 = h.hand.getAbsolutePosition().clone(), hole = P(h.hole).subtractInPlace(wrist0), axes = [D(h.along), D(h.thumb), D(h.palm)];
        const turned = Math.sign(Vector3.Dot(Vector3.Cross(axes[0], axes[1]), axes[2])) || 1, [a, t, p] = axes.map((x) => Vector3.Dot(hole, x)), sh = h.arm.getAbsolutePosition().clone(), el = h.fore.getAbsolutePosition().clone();
        const chord = wrist0.subtract(sh), pole = el.subtract(sh); pole.subtractInPlace(chord.scale(Vector3.Dot(pole, chord) / Math.max(1e-8, chord.lengthSquared())));
        const spot = knob.add(barrel.scale((h.side === 'Left' ? FIST_AT.lead : FIST_AT.rear) * size));   // (the clips are a right-handed batter's: his left leads)
        const flat = pointsAway(barrel, el, spot, h.flat, ROUND_RATE * RAD * dt), wristAt = (g: { along: Vector3; thumb: Vector3 }, fist: Vector3) => fist.subtract(g.along.scale(a)).subtractInPlace(g.thumb.scale(t)).subtractInPlace(Vector3.Cross(g.along, g.thumb).scaleInPlace(turned * p));
        return { h, nodesOf, was, P, D, sh, el, pole, spot, flat, wristAt, up: slideFor(sh, wristAt(gripAxes(barrel, flat, el, spot), spot), barrel, REACH * (Vector3.Distance(sh, el) + Vector3.Distance(el, wrist0))) };
      });
      const up = Math.max(...plans.map((x) => x.up));
      for (const { h, nodesOf, was, P, D, el, pole, spot, flat, wristAt } of plans) {
        const fist = spot.addInPlace(barrel.scale(up)); let g = gripAxes(barrel, flat, el, fist);
        // the elbow moves with the wrist, and the hand's slant with the elbow: two rounds settle it
        for (let i = 0; i < 2; i++) { reachArm({ shoulder: h.arm, elbow: h.fore, hand: h.hand }, wristAt(g, fist), pole, 1); world(h); if (!i) g = gripAxes(barrel, flat, h.fore.getAbsolutePosition(), fist); }
        h.flat = flat;
        // the hand's own turn on the forearm, half of its roll taken by the forearm (which spins about its own length: the wrist stays)
        h.fore.getWorldMatrix().invertToRef(inv); const L = (v: Vector3) => Vector3.TransformNormal(v, inv).normalize(), q = turnOnto(h.along, h.thumb, L(g.along), L(g.thumb)); let roll = rollOf(q.multiply(h.rest.clone().conjugateInPlace()), h.axis);
        if (h.roll !== null) roll += 2 * Math.PI * Math.round((h.roll - roll) / (2 * Math.PI)); h.roll = roll;   // (the short way on from the last frame, so that half of it does not jump)
        const r = roll * ROLL_IN_FOREARM;
        h.fore.rotationQuaternion!.multiplyInPlace(Quaternion.RotationAxis(h.axis, r)); Quaternion.RotationAxis(h.axis, -r).multiplyToRef(q, h.hand.rotationQuaternion!);
        if (k < 1) nodesOf.forEach((n, i) => { const to = n.rotationQuaternion!.clone(); Quaternion.SlerpToRef(was[i], to, k, n.rotationQuaternion!); });
        world(h); const hole = P(h.hole).subtract(knob), bend = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(D(h.along), h.hand.getAbsolutePosition().subtract(h.fore.getAbsolutePosition()).normalize())))) / RAD;
        const at = Vector3.Dot(hole, barrel); last.push({ off: hole.subtract(barrel.scale(at)).length(), slip: at - (h.side === 'Left' ? FIST_AT.lead : FIST_AT.rear) * size, bend, roll: roll / RAD, w: k });
      }
    },
    dispose() { if (obs) scene.onAfterRenderObservable.remove(obs); put(); if (!skin.isDisposed()) shape(false); },
  };
}
