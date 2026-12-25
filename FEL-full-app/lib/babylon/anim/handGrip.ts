// handGrip (lane/rig-bar, 2026-12-25): a hand on a ball or on the rim. Pure sums, no scene.
//
// WHY. The place every mode puts a held ball (ballRig PALM_OFFSET, measured on an earlier body) is 60 mm INSIDE the left hand and 44 mm inside the
// right of today's bodies, off the little-finger edge (scripts/avatar/rig, 2026-12-25). So a body with fingers says where its own palm holds a
// ball (extras.felRig.hands.*.ball), the hand turns to meet the ball, and each finger closes until it touches it.
// Everything is in the Hand joint's own frame, metres. scripts/avatar/rig/grip.py is the same sum in Python; handGrip.test.ts holds the two together.
export type V = [number, number, number];
export type Q = [number, number, number, number];
const { sin, cos, sqrt, min, max, atan2, PI, acos } = Math;
export const RAD = PI / 180;
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V): number => sqrt(dot(a, a));
export const unit = (a: V): V => { const l = max(len(a), 1e-12); return [a[0] / l, a[1] / l, a[2] / l]; };
export const about = (ax: V, a: number): Q => { const s = sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, cos(a / 2)]; };
export const mul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const inv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
export const turn = (q: Q, v: V): V => {
  const u: V = [q[0], q[1], q[2]], t = cross(u, v), k = 2 * q[3], c = cross(u, t);
  return [v[0] + k * t[0] + 2 * c[0], v[1] + k * t[1] + 2 * c[1], v[2] + k * t[2] + 2 * c[2]];
};
/** A turn as one vector (axis x radians) and back. */
export const fromVec = (v: V): Q => { const a = len(v); return a < 1e-9 ? [0, 0, 0, 1] : about([v[0] / a, v[1] / a, v[2] / a], a); };
export const toVec = (q: Q): V => { const s = q[3] < 0 ? -1 : 1, w = min(1, q[3] * s), n = sqrt(max(0, 1 - w * w)); if (n < 1e-9) return [0, 0, 0]; const a = 2 * acos(w) / n * s; return [q[0] * a, q[1] * a, q[2] * a]; };
export const slerp = (a: Q, b: Q, t: number): Q => mul(a, fromVec(toVec(mul(inv(a), b)).map((x) => x * t) as V));

/** What a body's file says of one hand (extras.felRig.hands). */
export interface HandFacts {
  /** the ball's centre in this palm (a basketball, r 0.12) */ ball: V;
  /** where that ball lies in a hand that has not turned */ under: V; knuckles: V; palm: V; fore: V;
  /** points on the palm's skin */ pts: V[]; /** half thickness of each finger bone on the palm side */ pads: V[]; tip: number[];
  /** degrees each knuckle is closed in the file */ curl: V[];
}
export interface HandShape { flex: V[]; spread: number[] }
/** Something to hold: how far a point is from its surface, and where it lies against a hand at rest. */
export interface Thing { room(p: V): number; aim(h: HandFacts): [V, V] }
export const ballThing = (c: V, r: number): Thing => ({ room: (p) => len(sub(p, c)) - r, aim: (h) => [h.under, c] });
export function ringThing(c: V, up: V, R: number, r: number): Thing {
  const near = (p: V): V => { const d = sub(p, c), o = unit(add(d, up, -dot(d, up))); return add(c, o, R); };
  return { room: (p) => len(sub(p, near(p))) - r, aim: (h) => [add(h.knuckles, h.palm, r + 0.012), near(h.knuckles)] };
}
/** One hand: its facts, and each finger joint's place and axes at rest in the Hand joint's frame (15 of each, thumb to little finger). */
export interface GripHand extends HandFacts { side: 1 | -1; at: V[]; ax: Q[] }

const X: V = [1, 0, 0], Z: V = [0, 0, 1];
/** A finger joint's own turn, from its rest in the file: `flex` degrees closed (0 = flat), `spread` at the first knuckle. */
export function fingerTurn(curl: number, flex: number, spread: number, side: 1 | -1): Q {
  const q = about(X, -curl * RAD), s = spread ? mul(q, about(Z, spread * side * RAD)) : q;
  return mul(s, about(X, flex * RAD));
}
/** The least room between a finger's skin and the thing, at the middle and the end of each bone from `first` on. T: the hand's own turn. */
export function fingerRoom(h: GripHand, T: Q, f: number, flex: V, spread: number, thing: Thing, first = 0): number {
  let p = turn(T, h.at[f * 3]), world = T, least = Infinity;
  for (let k = 0; k < 3; k++) {
    const i = f * 3 + k, ax = h.ax[i];
    // the joint's turn, given in its own axes, carried to the hand's
    world = mul(world, mul(mul(ax, fingerTurn(h.curl[f][k], flex[k], k ? 0 : spread, h.side)), inv(ax)));
    const d: V = k < 2 ? sub(h.at[i + 1], h.at[i]) : turn(ax, [0, h.tip[f], 0]), e = add(p, turn(world, d));
    if (k >= first) for (const u of [0.5, 1]) least = min(least, thing.room([p[0] + (e[0] - p[0]) * u, p[1] + (e[1] - p[1]) * u, p[2] + (e[2] - p[2]) * u]) - h.pads[f][k]);
    p = e;
  }
  return least;
}
export const SEAT = { maxRoll: 130, back: 50, fwd: 20, gap: 0.003, step: 1.5 } as const;
/** How far (degrees) the hand would turn about the forearm's line to bring the palm to a thing at c. */
export function rollTo(h: GripHand, c: V): number { const l = h.fore, flat = (v: V): V => unit(add(v, l, -dot(v, l))), a = flat(h.under), b = flat(c); return atan2(dot(l, cross(a, b)), dot(a, b)) / RAD; }
/** The hand's own turn that lays the palm on the thing: about the forearm's line, then at the wrist. */
export function seat(h: GripHand, thing: Thing): { turn: Q; roll: number; bend: number } {
  const [ref, at] = thing.aim(h), l = h.fore, flat = (v: V): V => unit(add(v, l, -dot(v, l))), a = flat(ref), b = flat(at);
  const roll = max(-SEAT.maxRoll * RAD, min(SEAT.maxRoll * RAD, atan2(dot(l, cross(a, b)), dot(a, b))));
  const A = about(l, roll), e = unit(cross(l, turn(A, h.palm)));
  const room = (w: number): number => { const q = mul(about(e, w * RAD), A); let m = Infinity; for (const p of h.pts) m = min(m, thing.room(turn(q, p))); return m - SEAT.gap; };
  let w = 0;
  if (room(0) < 0) while (w > -SEAT.back && room(w) < 0) w -= SEAT.step;
  else while (w < SEAT.fwd && room(w + SEAT.step) > 0) w += SEAT.step;
  return { turn: mul(about(e, w * RAD), A), roll: roll / RAD, bend: w };
}
/** The fingers: each comes down from straight as one arc until it touches, then the bones past the touch close on. A finger that finds nothing to
 *  touch does what the shape says. -> 5 x 3 degrees. */
export function wrap(h: GripHand, T: Q, thing: Thing, shape: HandShape): V[] {
  const out: V[] = [];
  for (let f = 0; f < 5; f++) {
    const s = shape.spread[f], x = shape.flex[f], a: V = f ? [-22, 0, 0] : [-34, -8, -6], b: V = [x[0] + 12, x[1] + 16, x[2] + 12], k0 = f ? 0 : 1, N = 18;   // 10 steps to the shape, then on to nearly twice it: a ball a few mm further off is still held
    const cur = (u: number): V => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    const room = (v: V, k = k0): number => fingerRoom(h, T, f, v, s, thing, k);
    let n = 0; while (n < N && room(cur((n + 1) / 10)) >= 0) n++;
    if (n === N) { out.push([...x]); continue; }
    let lo = n / 10, up = (n + 1) / 10;
    for (let i = 0; i < 5; i++) { const m = (lo + up) / 2; if (room(cur(m)) >= 0) lo = m; else up = m; }
    const v = cur(lo);
    for (const k of [1, 2]) for (let i = 0; i < 8; i++) { const w: V = [...v]; w[k] += 4; if (w[k] > b[k] + 10 || room(w, k) < 0) break; v[k] = w[k]; }
    out.push(v);
  }
  return out;
}
