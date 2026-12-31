// CONTACT (lane/workout-moves, 2026-12-28): what holds the body up, holds still. The loops are solved at their keys and smoothed joint by
// joint between them, so a foot that two keys put on one spot slid 3 to 12 cm on the way from the one to the other, was pitched by whatever the
// shin did, and went up to 11 cm through the floor; a hand on the floor hung off the end of the forearm and went 15 cm through it; the knee's
// cap looked past the knee's own bend. This pass runs once, when a library loop is built (exerciseKit.ts loop()), over every frame of it:
//   · a foot two keys in a row put on one spot stands on it: flat, or on its ball with the heel as high as the key says, or on its toes in a
//     plank; the leg is solved again to reach it, the knee on the side it was
//   · the knee's hinge lies across the plane the leg bends in (the kneecap looks where the knee goes)
//   · no foot goes under the floor, the toes break at the ball
//   · a hand on the floor is a hand on the floor: the palm flat, the wrist over it
//   · two hands that hold one bar are as far apart at the bottom as at the top, level, and square to the body (exerciseHold.ts says who holds what)
// Plain numbers in the frame above the hips (the importer's mirror is outside it), no scene render. A loop owns its keys: the shared solve
// (poseClip.ts perf.poseClipShare) hands out copies.
import { Animation, Quaternion, Vector3, type AnimationGroup, type Skeleton, type TransformNode } from '@babylonjs/core';
import { REF_HIP_JOINT_Y, SMOOTH_FPS } from '../poseClip';
import { bindFrame } from '../bindFrame';
import { boneNode } from '../boneLookup';
import type { ExKey, V3 } from './exerciseKit';
import { holdOf } from './exerciseHold';
import { SKIN_SETS } from './exerciseSkin';

export type Side = 'Left' | 'Right';
const SIDES: Side[] = ['Left', 'Right'];
const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'] as const;
type Bone = (typeof BONES)[number];

/** The shoe under the ankle joint, m on the reference leg (measured on both kits, scripts/probes/library-audit/form-rig.ts): the ankle over the
 *  sole, the ball's joint over it and ahead of the ankle, how far the heel is behind and the toe tip ahead of the ball. */
export const SHOE = { ankle: 0.096, ball: 0.05, reach: 0.139, heel: 0.066, toe: 0.045 } as const;
/** The hand on the floor: the wrist over it, and how far the fingers tip down to meet it (deg), and the thumb's side up. */
const PALM = { wrist: 0.050, tip: 5, roll: 6 } as const;
/** the ankle's height in a plank on its toes (exerciseKit.ts PLANK_ANKLE) */
const PLANK_LIFT = 0.195;
/** m: this far over the floor is not on it; and further than this it is in the air. */
const HOVER = 0.012, HANG = 0.05;
/** degrees a frame: a jump in what the pass adds that is spread out */
const CALM = 9;
const BALL_LEN = Math.hypot(SHOE.reach, SHOE.ankle - SHOE.ball), BALL_ANG = Math.atan2(SHOE.ankle - SHOE.ball, SHOE.reach);
/** The ankle's height with the heel up by `a` (radians), and back: how far the heel is up at an ankle height. */
export const ankleAt = (a: number) => SHOE.ball + BALL_LEN * Math.sin(BALL_ANG + a);
const heelAt = (h: number) => Math.max(0, Math.asin(Math.max(-1, Math.min(1, (h - SHOE.ball) / BALL_LEN))) - BALL_ANG);

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (v: number, a: number, b: number) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** the smallest turn from a to b */
function fromTo(a: Vector3, b: Vector3): Quaternion {
  const u = a.normalizeToNew(), v = b.normalizeToNew(), d = Vector3.Dot(u, v);
  if (d < -0.99999) { const x = Vector3.Cross(Math.abs(u.x) < 0.8 ? V(1, 0, 0) : V(0, 1, 0), u).normalize(); return new Quaternion(x.x, x.y, x.z, 0); }
  const c = Vector3.Cross(u, v); return new Quaternion(c.x, c.y, c.z, 1 + d).normalize();
}
const about = (axis: Vector3, a: number) => Quaternion.RotationAxis(axis.normalizeToNew(), a);
const spin = (v: Vector3, q: Quaternion) => v.applyRotationQuaternion(q);
const off = (v: Vector3, axis: Vector3) => v.subtract(axis.scale(Vector3.Dot(v, axis)));

/** Where a planted limb is, from one key to the next. `flat`: a foot that stands (its heel's height is the ankle's); 'toes': up on the toes, the
 *  shin near the floor; 'held': on its spot, turned as it was authored. */
interface Run { from: number; to: number; at: Vector3; mode: 'stand' | 'toes' | 'held'; base: number; yaw: Vector3; whole: boolean; lift: number; /** how far ahead of the ankle's spot the ball is, with the heel as high as it was keyed */ ahead: number; /** the lowest the ankle was keyed there, m over what it stands on: a body on its back keys its feet clear of the stage's foot planter */ keyed: number }

export interface ContactOpts {
  /** the height a foot stands on, m (a step, a box); left out: the floor, or for a foot keyed higher than 0.2 the lowest key's own */
  stand?: Partial<Record<Side, number>>;
  /** what the palms press on, m over the floor (a bench, a box, a step) */
  palm?: number;
  /** feet and hands that travel on purpose (a slider, a wheel) or are not to be read as standing */
  free?: readonly ('feet' | 'hands' | 'body')[];
}

export function settle(g: AnimationGroup, sk: Skeleton, name: string, keys: readonly ExKey[], duration: number, opts: ContactOpts = {}): void {
  const bf = bindFrame(sk), nodes = BONES.map((b) => boneNode(sk, b) as TransformNode | null);
  if (nodes.some((n) => !n || !bf.bind.has(n))) return;
  const node = nodes as TransformNode[], ix = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<Bone, number>;
  const parent = node.map((n) => node.indexOf(n.parent as TransformNode));
  if (parent.slice(1).some((p, i) => p < 0 || p > i)) return;
  const bind = node.map((n) => bf.bind.get(n)!);
  const top = node[0].parent as TransformNode | null; if (!top) return;
  top.computeWorldMatrix(true);
  const M = top.getWorldMatrix(), inv = M.clone().invert(), root = top.getAbsolutePosition();
  const unitScale = Vector3.TransformNormal(V(0, 1, 0), inv).length();   // frame units a metre
  const U = Vector3.TransformNormal(V(0, 1, 0), inv).normalize();

  // ── the bones, by hand ──
  const P = BONES.map(() => V(0, 0, 0)), Q = BONES.map(() => new Quaternion());
  const lq = bind.map((b) => b.q.clone()), lp = bind.map((b) => b.p.clone());
  const walk = (from = 0) => { for (let i = from; i < BONES.length; i++) { const p = parent[i]; if (p < 0) { P[i].copyFrom(lp[i]); Q[i].copyFrom(lq[i]); } else { lp[i].applyRotationQuaternionToRef(Q[p], P[i]); P[i].addInPlace(P[p]); Q[p].multiplyToRef(lq[i], Q[i]); } } };
  walk();
  const bindP = P.map((p) => p.clone()), bindQ = Q.map((q) => q.clone()), bindInv = Q.map((q) => Quaternion.Inverse(q));
  const X = off(bindP[ix.RightUpLeg].subtract(bindP[ix.LeftUpLeg]), U).normalize();
  let F = off(bindP[ix.LeftToeBase].subtract(bindP[ix.LeftFoot]), U); F = off(F, X).normalize();
  const rootL = Vector3.TransformCoordinates(root, inv);
  const height = (p: Vector3) => Vector3.Dot(p.subtract(rootL), U) / unitScale;   // m over the floor
  const legScale = (height(bindP[ix.LeftUpLeg]) + height(bindP[ix.RightUpLeg])) / 2 / REF_HIP_JOINT_Y || 1;
  const m = unitScale * legScale;   // one reference metre in the frame's units
  /** where bone i carries a direction it had at bind */
  const carried = (i: number, v: Vector3) => spin(v, Q[i].multiply(bindInv[i]));

  // ── the frames ──
  const last = g.to - g.from, N = Math.floor(last + 1e-6), frames = Array.from({ length: N + 1 }, (_, f) => f); if (last - N > 1e-4) frames.push(last);
  const track = (i: number, prop: 'rotationQuaternion' | 'position') => g.targetedAnimations.find((t) => t.target === node[i] && t.animation.targetProperty === prop)?.animation;
  const rot = node.map((_, i) => track(i, 'rotationQuaternion')), pos = track(0, 'position');
  const local = frames.map((f) => node.map((_, i) => (rot[i] ? (rot[i]!.evaluate(g.from + f) as Quaternion).clone().normalize() : bind[i].q.clone())));
  const hipsAt = frames.map((f) => (pos ? (pos.evaluate(g.from + f) as Vector3).clone() : bind[0].p.clone()));
  const pose = (f: number) => { lp[0].copyFrom(hipsAt[f]); for (let i = 0; i < BONES.length; i++) lq[i].copyFrom(local[f][i]); walk(); };
  const touched = new Set<number>();
  /** give bone i this turn in the frame's own axes, and carry what hangs from it */
  const set = (f: number, i: number, q: Quaternion) => { Quaternion.Inverse(Q[parent[i]]).multiplyToRef(q, lq[i]); lq[i].normalize(); local[f][i].copyFrom(lq[i]); touched.add(i); walk(i); };
  const frameOf = (t: number) => clamp(Math.round(t * SMOOTH_FPS), 0, frames.length - 1);

  /** a two-bone limb to a place, its middle joint on the side it was; the end bone keeps its turn */
  const reach = (f: number, a: Bone, b: Bone, c: Bone, to: Vector3) => {
    const A = ix[a], B = ix[b], C = ix[c], end = Q[C].clone(), h = P[A].clone(), k = P[B].clone(), e = P[C].clone();
    const l1 = Vector3.Distance(h, k), l2 = Vector3.Distance(k, e), line = to.subtract(h), old = e.subtract(h);
    const L = clamp(line.length(), Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-5 * unitScale), dir = line.normalizeToNew();
    let side = off(k.subtract(h), old.normalizeToNew()); if (side.length() < 1e-5 * unitScale) side = off(a.endsWith('UpLeg') ? F : F.scale(-1), old.normalizeToNew());
    side = off(spin(side, fromTo(old, dir)), dir).normalize();
    // (a leg that is all but straight has no knee side worth keeping: it bends the way its kneecap looks, or the knee swings round it in one frame)
    if (a.endsWith('UpLeg')) { const w = 1 - smooth(off(k.subtract(h), old.normalizeToNew()).length() / m, 0.015, 0.06), cap = off(carried(A, F), dir); if (w > 0 && cap.length() > 0.3) { const mixd = Vector3.Lerp(side, cap.normalize(), w); if (mixd.length() > 0.1) side = off(mixd, dir).normalize(); } }
    const along = (l1 * l1 - l2 * l2 + L * L) / (2 * L), kn = h.add(dir.scale(along)).add(side.scale(Math.sqrt(Math.max(0, l1 * l1 - along * along)))), at = h.add(dir.scale(L));
    set(f, A, fromTo(k.subtract(h), kn.subtract(h)).multiply(Q[A]));
    set(f, B, fromTo(P[C].subtract(P[B]), at.subtract(P[B])).multiply(Q[B]));
    set(f, C, end);
  };

  /** how far the heel is up on a foot that stands on its toes under a shin near the floor (a plank): square to the shin, less a little */
  const tiptoe = (shin: Vector3) => clamp(Math.PI / 2 - Math.atan2(Vector3.Dot(shin, U), off(shin, U).length()) - 0.10, 0.6, 1.45);
  // ── the feet: which stand, where ──
  const runs: Record<Side, Run[]> = { Left: [], Right: [] };
  const feetFree = opts.free?.includes('feet');
  for (const s of SIDES) {
    if (feetFree) continue;
    const foot = ix[`${s}Foot`], leg = ix[`${s}Leg`], up = ix[`${s}UpLeg`];
    const same = (a?: V3, b?: V3) => !!a && !!b && Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.012;
    let i = 0;
    while (i < keys.length - 1) {
      let j = i; while (j < keys.length - 1 && same(keys[j].feet?.[s], keys[j + 1].feet?.[s]) && same(keys[i].feet?.[s], keys[j + 1].feet?.[s])) j++;
      if (j === i) { i++; continue; }
      // the spot: the ankle as the keys solved it, on the mean of the keys (each reached its own target); what the foot is doing there
      const at = V(0, 0, 0), yaw = V(0, 0, 0), kneeW = V(0, 0, 0); let stand = 0, toes = 0, low = 9, lift = 0, ahead = 0;
      for (let q = i; q <= j; q++) {
        pose(frameOf(keys[q].t)); at.addInPlace(P[foot]);
        const fwd = carried(foot, F), sole = Vector3.Dot(carried(foot, U), U), shin = P[leg].subtract(P[foot]).normalize(), rise = Vector3.Dot(shin, U);
        low = Math.min(low, keys[q].feet![s]![1]); lift += tiptoe(shin) / (j - i + 1); ahead += (Math.cos(BALL_ANG + heelAt(Math.max(SHOE.ankle, height(P[foot]) / legScale - (opts.stand?.[s] ?? 0)))) * BALL_LEN) / (j - i + 1);
        yaw.addInPlace(off(fwd, U));
        const bendAxis = off(P[leg].subtract(P[up]), P[foot].subtract(P[up]).normalize()); kneeW.addInPlace(off(bendAxis, U).scale(1 / m));
        if (rise > 0.34 && sole > 0.35) stand++; else if ((rise <= 0.42 || sole <= 0.35) && sole > -0.4 && Vector3.Dot(fwd, U) < 0.35 && Vector3.Dot(fwd, off(shin, U)) > -0.2) toes++;
      }
      const n = j - i + 1; at.scaleInPlace(1 / n);
      const mode: Run['mode'] = stand + toes <= n / 2 ? 'held' : stand ? 'stand' : 'toes';
      const y = yaw.length() > 0.2 ? yaw.normalizeToNew() : F.clone();
      // the knee over the toes: a leg that bends turns its foot out to the way the knee goes, 25 degrees at most from straight ahead of the foot
      if (mode === 'stand' && kneeW.length() / n > 0.06) { const k = kneeW.normalizeToNew(); const a = Math.atan2(Vector3.Dot(Vector3.Cross(y, k), U), Vector3.Dot(y, k)); if (Math.abs(a) < 0.9) y.copyFrom(spin(y, about(U, clamp(a, -0.44, 0.44)))); }
      runs[s].push({ from: frameOf(keys[i].t), to: frameOf(keys[j].t), at, mode, base: opts.stand?.[s] ?? (mode === 'stand' ? (low > 0.2 ? low - SHOE.ankle : 0) : mode === 'toes' && low > 0.3 ? low - PLANK_LIFT : 0), yaw: y, whole: i === 0 && j === keys.length - 1, lift, ahead: low - (opts.stand?.[s] ?? 0) > 0.2 ? SHOE.reach : ahead, keyed: low > 0.2 || opts.stand?.[s] ? 0 : low });
      i = j;
    }
    // the loop's end and its beginning are one place
    const r = runs[s], a = r[0], z = r[r.length - 1];
    if (r.length > 1 && a.from === 0 && z.to >= frames.length - 2 && Vector3.Distance(a.at, z.at) < 0.03 * m) { const mid = a.at.add(z.at).scale(0.5), yw = a.yaw.add(z.yaw).normalize(); for (const w of [a, z]) { w.at = mid.clone(); w.yaw = yw.clone(); } if (a.mode !== z.mode) z.mode = a.mode; }
  }
  /** the run a frame is in, or leaving or coming to, and how much of it holds (0 to 1) */
  const EASE = 7;
  const hold = <R extends { from: number; to: number }>(r: R[], f: number): [R, number] | null => {
    let best: [R, number] | null = null; const end = frames.length - 1;
    for (let i = 0; i < r.length; i++) {
      // round the loop: a run that ends at the seam eases out over the loop's first frames, one that starts there eases in over its last. Two runs
      // near each other share the frames between them half and half: eased past the middle, the limb jumped from the one spot to the other
      const w = r[i], before = r[(i + r.length - 1) % r.length], after = r[(i + 1) % r.length];
      const room = (x: number) => Math.min(EASE, Math.max(1, (((x % end) + end) % end || end) / 2)), into = w.from - before.to, out = after.from - w.to;
      for (const g of [f, f + end, f - end]) {
        const d = g < w.from ? (w.from - g) / room(into) : g > w.to ? (g - w.to) / room(out) : 0, wt = d <= 0 ? 1 : 1 - smooth(d, 0, 1);
        if (wt > 0 && (!best || wt > best[1])) best = [w, wt];
      }
    }
    return best;
  };

  const mids: (Vector3 | undefined)[] = [];
  const said = holdOf(name), holds = said?.asKeyed ? null : said;   // (asKeyed: the hands turn or cup what they hold as the loop keys them)
  // ── the skin: where the body really ends (exerciseSkin.ts, measured), so a trunk, a knee or a shin rests on the floor, not in it or over it ──
  const joint = (height(bindP[ix.LeftUpLeg]) + height(bindP[ix.RightUpLeg])) / 2, over0 = (height(bindP[ix.Hips]) - joint) / legScale;
  const skin = SKIN_SETS.reduce((a, b) => (Math.abs(b.hipsOverJoint - over0) < Math.abs(a.hipsOverJoint - over0) ? b : a)).points;
  const points = (names: readonly string[]) => names.flatMap((n) => (n in ix ? [['', n]] : [['Left', n], ['Right', n]]).map(([s, part]) => {
    const p = skin[part], out: Vector3[] = []; for (let k = 0; k < p.length; k += 3) out.push(X.scale(p[k] * (s === 'Left' ? -1 : 1) * m).add(U.scale(p[k + 1] * m)).add(F.scale(p[k + 2] * m))); return { i: ix[`${s}${part}` as Bone], out };
  }));
  const TRUNK = points(['Hips', 'Spine2', 'Head', 'UpLeg', 'Leg']), WHOLE = points(Object.keys(skin));
  /** how high the lowest of these points is, m over the floor */
  const lowest = (part: typeof TRUNK) => { let low = 9; for (const { i, out } of part) { const h = height(P[i]), u = spin(U, Quaternion.Inverse(Q[i].multiply(bindInv[i]))); for (const v of out) low = Math.min(low, h + Vector3.Dot(v, u) / unitScale); } return low; };
  /** a lift for each frame, spread over its neighbours so the body eases onto it: never less than asked where `least` says so */
  const eased = (a: number[], least: boolean): number[] => {
    const end = frames.length - 1, at = (x: number[], f: number) => x[((f % end) + end) % end], R = 3, wide = least ? frames.map((_, f) => { let v = 0; for (let d = -R; d <= R; d++) v = Math.max(v, at(a, f + d)); return v; }) : a;
    return frames.map((_, f) => { let v = 0, w = 0; for (let d = -R; d <= R; d++) { const k = R + 1 - Math.abs(d); v += at(wide, f + d) * k; w += k; } return v / w; });
  };
  const shift = (f: number, up: number) => { if (Math.abs(up) < 1e-5) return; hipsAt[f].addInPlace(U.scale(up * unitScale)); raised = true; };
  /** a foot or a hand that leaves its spot goes over the floor, not along it, whether to another spot or back to the same one: how high it is at
   *  least, m. `path` is where the limb goes as it was keyed; a limb that hardly leaves its spot is not lifted. */
  const clear = (r: readonly { from: number; to: number; at: Vector3 }[], path: readonly Vector3[], f: number, high: number): number => {
    const end = frames.length - 1;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], from = a.to, to = i === r.length - 1 ? b.from + end : b.from, g = f < from && i === r.length - 1 ? f + end : f; if (g <= from || g >= to || to - from < 4) continue;
      let d = Vector3.Distance(off(a.at, U), off(b.at, U)); for (let q = from; q <= to; q++) d = Math.max(d, Math.min(Vector3.Distance(off(path[q % end], U), off(a.at, U)), Vector3.Distance(off(path[q % end], U), off(b.at, U))));
      d /= m; if (d < 0.04) return 0; const u = (g - from) / (to - from), k = Math.min(0.3, 5 / (to - from));
      return clamp(0.22 * d, 0.03, high) * smooth(u, 0, k) * (1 - smooth(u, 1 - k, 1));
    }
    return 0;
  };
  /** a standing leg is long: the loops' stance keys the ankles a shoe higher than the bind and leaves the hips where they were, 29 degrees of
   *  knee in every standing lift. The hips go up by what the shoe took, never past a soft knee. */
  const taller = (f: number) => {
    let give = 1, w = 0;
    for (const s of SIDES) {
      const h = hold(runs[s], f); if (!h || h[0].mode !== 'stand') continue;
      const a = P[ix[`${s}UpLeg`]], k = P[ix[`${s}Leg`]], e0 = P[ix[`${s}Foot`]], whole = Vector3.Distance(a, k) + Vector3.Distance(k, e0);
      const e = e0.add(U.scale(Math.max(0, SHOE.ankle + h[0].base - height(e0) / legScale) * m)), now = Vector3.Distance(a, e);
      w = Math.max(w, h[1] * smooth(now / whole, 0.90, 0.96)); give = Math.min(give, Math.max(0, (0.995 * whole - now) / Math.max(0.5, Vector3.Dot(a.subtract(e).normalize(), U)) / m));
    }
    if (w > 0) { const up = U.scale(Math.min(give, 0.035) * w * m); hipsAt[f].addInPlace(up); lp[0].addInPlace(up); walk(); raised = true; }
  };
  let raised = false;
  // the standing legs long first, then the trunk, the knees and the shins out of the floor, over the whole loop so the lift has no step in it
  for (let f = 0; f < frames.length; f++) { pose(f); taller(f); }
  if (!opts.free?.includes('body')) eased(frames.map((_, f) => { pose(f); return Math.max(0, 0.002 - lowest(TRUNK)); }), true).forEach((up, f) => shift(f, up));
  const paths = { Left: [] as Vector3[], Right: [] as Vector3[] }; for (let f = 0; f < frames.length; f++) { pose(f); for (const s of SIDES) paths[s].push(P[ix[`${s}Foot`]].clone()); }
  for (let f = 0; f < frames.length; f++) {
    pose(f);
    for (const s of SIDES) {
      const up = ix[`${s}UpLeg`], leg = ix[`${s}Leg`], foot = ix[`${s}Foot`], toe = ix[`${s}ToeBase`];
      const h = hold(runs[s], f), free0 = Q[foot].clone(); let brk = 0, floor = 0;
      if (h) {
        const [r, w] = h, hNow = height(P[foot]) / legScale - r.base;
        let q = free0, to = r.at.clone();
        if (r.mode === 'held') { to = to.add(U.scale((height(P[foot]) - height(to)) * unitScale)); }
        else {
          const right = Vector3.Cross(U, r.yaw).normalize(), turn = bindQ[foot];   // (a turn about `right` by +a takes the front to the floor: checked by `sgn`)
          const yawQ = fromTo(F, r.yaw), sgn = Vector3.Dot(spin(r.yaw, about(right, 0.1)), U) < 0 ? 1 : -1;
          let a: number;
          if (r.mode === 'stand') {   // the heel as high as the ankle was keyed, and high enough that the shin leans no further over the foot than an ankle lets it
            const shin = P[leg].subtract(P[foot]).normalize(), lean = Math.atan2(Vector3.Dot(shin, r.yaw), Vector3.Dot(shin, U)); a = clamp(Math.max(heelAt(Math.max(hNow, SHOE.ankle, r.keyed)), lean - 0.66), 0, 1.3);
          } else { const d = tiptoe(P[leg].subtract(P[foot])) - r.lift; a = r.lift + Math.sign(d) * Math.max(0, Math.abs(d) - 0.3); }   // (the foot keeps its angle through a push-up: following the shin's few degrees it drew the ankle in 2 cm, and the knee sagged 8)
          if (a < 0.05) a = 0;
          q = about(right, sgn * a).multiply(yawQ).multiply(turn);
          // the ball holds the spot: under the ankle's keyed place when flat; a plank's toes stay where the ankle was keyed, over them
          const ballFlat = r.mode === 'stand' ? r.at.add(r.yaw.scale(r.ahead * m)) : r.at.add(r.yaw.scale(Math.cos(BALL_ANG + r.lift) * BALL_LEN * m));
          const back = r.yaw.scale(-Math.cos(BALL_ANG + a) * BALL_LEN * m).add(U.scale(Math.sin(BALL_ANG + a) * BALL_LEN * m));
          const ballUp = (SHOE.ball * legScale + r.base) * unitScale;
          to = off(ballFlat, U).add(U.scale(Vector3.Dot(rootL, U) + ballUp)).add(back); brk = a; floor = r.base * legScale;
        }
        if (w < 1) { to = Vector3.Lerp(P[foot], to, w); q = Quaternion.Slerp(free0, q, w); brk *= w; }
        reach(f, `${s}UpLeg`, `${s}Leg`, `${s}Foot`, to); set(f, foot, q);
      }
      // the knee's hinge across the leg's plane (thigh and shin turn as one about their own lines; the foot keeps its turn)
      const hipP = P[up], kn = P[leg], an = P[foot], th = kn.subtract(hipP).normalize(), sh = an.subtract(kn).normalize(), bend = Math.acos(clamp(Vector3.Dot(th, sh), -1, 1)), w = smooth(bend, 0.12, 0.5);
      if (w > 0) {
        const n0 = Vector3.Cross(th, sh).normalize(), hinge = off(carried(up, X), th).normalize(), n = Vector3.Dot(n0, hinge) < 0 ? n0.scale(-1) : n0;
        const a = Math.atan2(Vector3.Dot(Vector3.Cross(hinge, n), th), Vector3.Dot(hinge, n)) * w, end = Q[foot].clone(), shinQ = Q[leg].clone();
        set(f, up, about(th, a).multiply(Q[up])); set(f, leg, shinQ);
        const h2 = off(carried(leg, X), sh).normalize(), n2 = off(n, sh).normalize(), b = Math.atan2(Vector3.Dot(Vector3.Cross(h2, n2), sh), Vector3.Dot(h2, n2)) * w;
        set(f, leg, about(P[foot].subtract(P[leg]).normalize(), b).multiply(Q[leg])); set(f, foot, end);
      }
      // the floor: the heel and the ball stay over it, the toes break at the ball and never go in
      const soles = () => { const down = carried(foot, U.scale(-1)), fw = carried(foot, F); const ball = P[toe].add(down.scale(SHOE.ball * m)); const heel = P[foot].add(down.scale(SHOE.ankle * m)).add(fw.scale(-SHOE.heel * m)); return Math.min(height(ball), height(heel)) - floor; };
      const mate = hold(runs[s === 'Left' ? 'Right' : 'Left'], f)?.[1] ?? 0;   // (only while the other foot carries the body: two lifted feet are a float)
      const under = clear(runs[s], paths[s], f, 0.10) * smooth(mate, 0.8, 1) - soles();
      if (under > 0.001 && under < 0.2) { const end = Q[foot].clone(); reach(f, `${s}UpLeg`, `${s}Leg`, `${s}Foot`, P[foot].add(U.scale(under * unitScale))); set(f, foot, end); }
      const fw = carried(foot, F), dip = -Math.asin(clamp(Vector3.Dot(fw, U), -1, 1)), over = height(P[toe]) / legScale - floor - SHOE.ball;
      const open = Math.max(brk, dip * smooth(dip, 0, 0.12) * smooth(Vector3.Dot(carried(foot, U), U), -0.35, -0.05) * (1 - smooth(over, 0.02, 0.10)));
      // (how much of the toe's turn is this pass's: all of it on a foot that is planted or tipped at the floor, none in the air, and in between on the way)
      const own = Math.max(h ? h[1] : 0, smooth(open, 0, 0.15)), toe0 = Q[toe].clone();
      if (own > 0) { const ax = Vector3.Cross(U, off(fw, U).length() > 0.05 ? off(fw, U).normalize() : F).normalize(), s1 = Vector3.Dot(spin(fw, about(ax, -0.1)), U) > Vector3.Dot(fw, U) ? -1 : 1; const q = about(ax, s1 * Math.min(open, 1.05)).multiply(Q[foot]).multiply(Quaternion.Inverse(bindQ[foot]).multiply(bindQ[toe])); set(f, toe, own < 1 ? Quaternion.Slerp(toe0, q, own) : q); }
    }
  }
  if (holds && holds.kind !== 'bar') besideLegs(holds);
  if (!opts.free?.includes('hands')) hands(holds);
  calm(false); calm(true); close();
  if (!opts.free?.includes('body') && !opts.palm && !opts.stand) rest();
  // ── write them back ──
  if (raised) {
    const ks = frames.map((f, k) => ({ frame: g.from + f, value: hipsAt[k] }));
    if (pos) pos.setKeys(ks); else { const a = new Animation(`${name}_Hips_p`, 'position', SMOOTH_FPS, Animation.ANIMATIONTYPE_VECTOR3, Animation.ANIMATIONLOOPMODE_CYCLE); a.setKeys(ks); g.addTargetedAnimation(a, node[0]); }
  }
  for (const i of touched) {
    let prev: Quaternion | null = null;
    const ks = frames.map((f, k) => { const q = local[k][i].clone(); if (prev && Quaternion.Dot(prev, q) < 0) q.scaleInPlace(-1); prev = q; return { frame: g.from + f, value: q }; });
    let a = rot[i];
    if (!a) { a = new Animation(`${name}_${BONES[i]}`, 'rotationQuaternion', SMOOTH_FPS, Animation.ANIMATIONTYPE_QUATERNION, Animation.ANIMATIONLOOPMODE_CYCLE); a.setKeys(ks); g.addTargetedAnimation(a, node[i]); } else a.setKeys(ks);
  }
  void duration;

  /** a body that hangs a few centimetres over the floor for longer than a hop is not in the air: it is set down */
  function rest(): void {
    // (a body that lies: its trunk comes down, its feet and hands stay where they stood)
    const lies: boolean[] = [], kept: Record<Side, [Vector3, Vector3][]> = { Left: [], Right: [] };
    const settleDown = (f: number, down: number) => {
      shift(f, -down); if (!lies[f] || Math.abs(down) < 1e-5) return; pose(f);
      for (const s of SIDES) { const [foot, hand] = kept[s][f], q = Q[ix[`${s}Hand`]].clone(); if (hold(runs[s], f)) reach(f, `${s}UpLeg`, `${s}Leg`, `${s}Foot`, foot); if (height(hand) < 0.12) { reach(f, `${s}Arm`, `${s}ForeArm`, `${s}Hand`, hand); set(f, ix[`${s}Hand`], q); } }
    };
    const end = frames.length - 1, gap = frames.map((_, f) => { pose(f); const low = lowest(WHOLE); lies.push(lowest(TRUNK) - low < 0.012); for (const s of SIDES) kept[s].push([P[ix[`${s}Foot`]].clone(), P[ix[`${s}Hand`]].clone()]); return low; }), down = frames.map(() => 0), first = gap.findIndex((v) => v <= HOVER);
    if (first < 0) { if (Math.max(...gap) < HANG) frames.forEach((_, f) => settleDown(f, Math.min(...gap))); return; }
    for (let k = 0, run: number[] = []; k <= end; k++) {
      const f = (first + k) % end; if (gap[f] > HOVER && k < end) { run.push(f); continue; }
      // (a small hop is a hop: short, and its hips go up and come down again)
      const hips = run.map((x) => Vector3.Dot(hipsAt[x], U) / unitScale), hop = hips.length && run.length <= 11 ? Math.max(...hips) - Math.max(hips[0], hips[hips.length - 1]) : 0;
      if (run.length >= 5 && hop < 0.01 && Math.max(...run.map((x) => gap[x])) < HANG) for (const x of run) down[x] = gap[x] - 0.004;
      run = [];
    }
    down[end] = down[0]; eased(down, false).forEach((v, f) => settleDown(f, v));
  }
  /** the loop's end is its beginning: what the pass left between the two (a run that ends at the seam) is shared by both */
  function close(): void {
    const end = frames.length - 1; if (rot.some((r) => r && 1 - Math.abs(Quaternion.Dot((r.evaluate(g.from) as Quaternion).clone().normalize(), (r.evaluate(g.from + frames[end]) as Quaternion).clone().normalize())) > 1e-3)) return;   // (a loop that was never closed is not this pass's to close)
    local[0].forEach((q, i) => { if (1 - Math.abs(Quaternion.Dot(q, local[end][i])) < 1e-9) return; const mid = Quaternion.Slerp(q, local[end][i], 0.5); q.copyFrom(mid); local[end][i].copyFrom(mid); touched.add(i); });
  }
  /** the pass itself must not jerk: where what it adds to a bone's turn jumps between two frames, the addition is spread over the frames round it;
   *  then each limb is brought back to the place it had, so a planted foot or hand is still planted. `whole`: the same for the finished motion, for
   *  the spikes that were in a loop's own keys (a wrist or an elbow that turned over between two frames). */
  function calm(whole: boolean): void {
    const end = frames.length - 1, wrap = (f: number) => ((f % end) + end) % end;
    const LIMBS: [Bone, Bone, Bone][] = SIDES.flatMap((s): [Bone, Bone, Bone][] => [[`${s}UpLeg`, `${s}Leg`, `${s}Foot`], [`${s}Arm`, `${s}ForeArm`, `${s}Hand`]]).filter(([a]) => whole || touched.has(ix[a as Bone])) as [Bone, Bone, Bone][];
    const was = frames.map((f) => node.map((_, i) => (whole ? Quaternion.Identity() : rot[i] ? (rot[i]!.evaluate(g.from + f) as Quaternion).clone().normalize() : bind[i].q)));
    /** the additions with their jumps spread out, or null when there is none */
    const spread = (add: Quaternion[]): Quaternion[] | null => {
      const steps = (a: Quaternion[]) => Array.from({ length: end }, (_, f) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a[wrap(f)], a[wrap(f + 1)])))) * 57.3);
      const step = steps(add), need = frames.map(() => 0); let any = false;
      for (let f = 0; f < end; f++) if (step[f] > (whole ? 2 * CALM : CALM) && step[f] > 2 * Math.max(step[wrap(f - 2)], step[wrap(f + 2)])) { any = true; const R = Math.min(8, 2 + Math.ceil(step[f] / 12)); for (let d = -R; d <= R + 1; d++) need[wrap(f + d)] = Math.max(need[wrap(f + d)], R); }
      if (!any) return null;
      need[end] = need[0];
      const out = add.map((q0, f) => {
        const R = need[f], sum = new Quaternion(0, 0, 0, 0); if (!R) return q0;
        for (let d = -R; d <= R; d++) { const q = add[wrap(f + d)], k = (R + 1 - Math.abs(d)) * (Quaternion.Dot(q, q0) < 0 ? -1 : 1); sum.addInPlace(q.scale(k)); }
        return sum.length() < 1e-3 ? q0 : sum.normalize();
      });
      return Math.max(...steps(out)) < 0.95 * Math.max(...step) ? out : null;   // (turns too far apart have no middle: an arm swung right round is left alone)
    };
    // where each limb ends, and how its end is turned in the room beside how it was authored
    const ends = LIMBS.map(() => ({ at: [] as Vector3[], q: [] as Quaternion[], old: [] as Quaternion[] }));
    frames.forEach((_, f) => { pose(f); LIMBS.forEach(([, , c], k) => { ends[k].at.push(P[ix[c]].clone()); ends[k].q.push(Q[ix[c]].clone()); }); });
    frames.forEach((_, f) => { for (let i = 0; i < BONES.length; i++) lq[i].copyFrom(was[f][i]); walk(); LIMBS.forEach(([, , c], k) => ends[k].old.push(whole ? Quaternion.Identity() : Q[ix[c]].clone())); });
    // the same for the places: a foot let go of all at once is let go of over a few frames
    const pulled = LIMBS.map(([, , c], k) => {
      if (whole) return false;
      const e = ends[k], from: Vector3[] = []; frames.forEach((_, f) => { for (let i = 0; i < BONES.length; i++) lq[i].copyFrom(was[f][i]); lp[0].copyFrom(hipsAt[f]); walk(); from.push(P[ix[c]].clone()); });
      const add = e.at.map((p, f) => p.subtract(from[f])), step = Array.from({ length: end }, (_, f) => Vector3.Distance(add[f], add[f + 1]) / m), need = frames.map(() => 0); let any = false;
      for (let f = 0; f < end; f++) if (step[f] > 0.05 && step[f] > 2 * Math.max(step[wrap(f - 2)], step[wrap(f + 2)])) { any = true; for (let d = -2; d <= 3; d++) need[wrap(f + d)] = 3; }
      if (!any) return false; need[end] = need[0];
      e.at = add.map((v, f) => { const R = need[f]; if (!R) return e.at[f]; const sum = V(0, 0, 0); let n = 0; for (let d = -R; d <= R; d++) { const w = R + 1 - Math.abs(d); sum.addInPlace(add[wrap(f + d)].scale(w)); n += w; } return from[f].add(sum.scale(1 / n)); });
      return true;
    });
    const last3 = new Set(LIMBS.map(([, , c]) => ix[c])), stirred = new Set<number>();
    for (const i of whole ? BONES.map((_, i) => i).slice(1) : [...touched]) {
      if (last3.has(i)) continue;
      const out = spread(frames.map((_, f) => local[f][i].multiply(Quaternion.Inverse(was[f][i])))); if (!out) continue;
      stirred.add(i); touched.add(i); out.forEach((q, f) => local[f][i].copyFrom(q.multiply(was[f][i])));
    }
    LIMBS.forEach(([a, b, c], k) => {
      const out = spread(ends[k].q.map((q, f) => q.multiply(Quaternion.Inverse(ends[k].old[f])))), e = ends[k];
      if (!out && !pulled[k] && !stirred.has(ix[a]) && !stirred.has(ix[b])) return;
      const toe = c.endsWith('Foot') ? ix[c.replace('Foot', 'ToeBase') as Bone] : -1;
      frames.forEach((_, f) => { pose(f); reach(f, a, b, c, e.at[f]); set(f, ix[c], out ? out[f].multiply(e.old[f]) : e.q[f]); if (toe >= 0) touched.add(toe); });
    });
  }

  // ── the hands ──
  /** the elbow's crease across the plane the arm bends in, the turn carried on through a straight arm; then the hand to `turn(f)`, the forearm
   *  taking its share of the roll (a wrist does not roll: the forearm does) */
  function besideLegs(held: NonNullable<ReturnType<typeof holdOf>>): void {
    // A dumbbell or a kettlebell hanging at the side is wider than the hand (lane/workout-moves, 2026-12-29: 5 cm of it was inside the thigh): the arm hangs
    // that much further out where the thigh is beside it, eased in and out over the frames around.
    const N = frames.length - 1, NEED = 0.185 * m, wrap = (f: number) => ((f % N) + N) % N;
    for (const s of SIDES) {
      if (held.hands && held.hands !== s) continue;
      const hand = ix[`${s}Hand`], fore = ix[`${s}ForeArm`], out = X.scale(s === 'Left' ? -1 : 1), want: number[] = [];
      for (let f = 0; f < N; f++) {
        pose(f); const g = P[hand].add(P[hand].subtract(P[fore]).normalize().scale(0.09 * m)), low = g.subtract(U.scale(0.08 * m)); let w = 0;
        for (const t of SIDES) { const a = P[ix[`${t}UpLeg`]], b = P[ix[`${t}Leg`]], ab = b.subtract(a); for (const p of [g, low]) { const u = clamp(Vector3.Dot(p.subtract(a), ab) / ab.lengthSquared(), 0, 1), r = p.subtract(a.add(ab.scale(u))); if (Vector3.Dot(r, out) > -0.05 * m) w = Math.max(w, NEED - r.length()); } }
        want.push(Math.min(w, 0.12 * m));
      }
      if (Math.max(...want) < 0.004 * m) continue;
      const peak = want.map((_, f) => { let v = 0; for (let k = -5; k <= 5; k++) v = Math.max(v, want[wrap(f + k)]); return v; }), soft = peak.map((_, f) => { let v = 0; for (let k = -5; k <= 5; k++) v += peak[wrap(f + k)] * (1 + Math.cos((Math.PI * k) / 6)); return v / 12; });
      for (let f = 0; f <= N; f++) { const w = soft[f % N]; if (w < 1e-4 * m) continue; pose(f); reach(f, `${s}Arm`, `${s}ForeArm`, `${s}Hand`, P[hand].add(out.scale(w))); }
    }
  }
  /** the bend a loop's keys give a wrist at frame f (the hand bone's z, degrees), eased from key to key */
  function bendAt(s: Side, f: number): number {
    const z = (e: ExKey) => e.bones?.[`${s}Hand`]?.[2] ?? 0; let i = 0; while (i < keys.length - 2 && frameOf(keys[i + 1].t) <= f) i++;
    const a = keys[i], b = keys[i + 1] ?? a; return z(a) + (z(b) - z(a)) * smooth(f, frameOf(a.t), Math.max(frameOf(a.t) + 1, frameOf(b.t)));
  }
  function hands(held: ReturnType<typeof holdOf>): void {
    const spots: Record<Side, { from: number; to: number; at: Vector3; head: Vector3; up: number }[]> = { Left: [], Right: [] };
    const target = (e: ExKey, s: Side): V3 | undefined => (e.rel?.[s] ? undefined : e.handsAt?.[s] ?? e.hands?.[s]);   // (a lying base pose carries hands on the floor; a loop that keys them from the shoulder means those)
    for (const s of SIDES) {
      const hand = ix[`${s}Hand`], fore = ix[`${s}ForeArm`]; let i = 0;
      const deck = opts.palm ?? 0, down = (e: ExKey) => { const v = target(e, s); return v && v[1] <= deck + 0.075 && v[1] > deck - 0.05 ? v : null; };
      while (i < keys.length - 1) {
        const a = down(keys[i]); let j = i;
        while (a && j < keys.length - 1) { const b = down(keys[j + 1]); if (!b || Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.025) break; j++; }
        if (j === i) { i++; continue; }
        const at = V(0, 0, 0), head = V(0, 0, 0); let upW = 0;
        for (let q = i; q <= j; q++) {
          pose(frameOf(keys[q].t)); at.addInPlace(P[hand]);
          const fl = off(P[hand].subtract(P[fore]).normalize(), U), chest = Vector3.Dot(carried(ix.Spine2, F), U), long = off(P[ix.Neck].subtract(P[ix.Hips]).normalize(), U);
          const lie = smooth(fl.length(), 0.6, 0.85), body = Math.abs(chest) < 0.3 || long.length() < 0.3 ? F : chest < 0 ? long : long.scale(-1);
          head.addInPlace(fl.normalizeToNew().scale(lie)).addInPlace(body.normalizeToNew().scale(1 - lie));
          upW += Vector3.Dot(carried(hand, U), U) * lie + (1 - lie);
        }
        const r = { from: frameOf(keys[i].t), to: frameOf(keys[j].t), at: at.scale(1 / (j - i + 1)), head: head.length() > 0.1 ? head.normalize() : F.clone(), up: upW >= 0 ? 1 : -1 };
        spots[s].push(r); i = j;
      }
      const r = spots[s], a = r[0], z = r[r.length - 1];
      if (r.length > 1 && a.from === 0 && z.to >= frames.length - 2 && Vector3.Distance(a.at, z.at) < 0.04 * m) { const mid = a.at.add(z.at).scale(0.5); a.at = mid.clone(); z.at = mid.clone(); z.head = a.head; z.up = a.up; }
    }
    const grip = held?.kind === 'bar' && !held.loose ? held : null; let half = 0, midX = 0; const rail = V(0, 0, 0);
    if (grip) { frames.forEach((_, f) => { pose(f); half += Vector3.Dot(P[ix.RightHand].subtract(P[ix.LeftHand]), X) / 2; midX += Vector3.Dot(P[ix.RightHand].add(P[ix.LeftHand]), X) / 2; rail.addInPlace(P[ix.RightHand].add(P[ix.LeftHand]).scale(0.5 / frames.length)); }); half = grip.grip ? grip.grip * m : half / frames.length; midX /= frames.length; }
    for (const s of SIDES) {
      const up = ix[`${s}Arm`], fore = ix[`${s}ForeArm`], hand = ix[`${s}Hand`], out = s === 'Left' ? -1 : 1, holds = !!held && (!held.hands || held.hands === s);
      const h0 = X.scale(out * 0.975).add(U.scale(-0.222)), n0 = off(U.scale(-1), h0).normalize();
      /** the hand with its knuckles along h and its thumb toward g */
      const turned = (h: Vector3, g1: Vector3) => { const q = fromTo(h0, h), t = off(g1, h).normalize(), c = off(spin(F, q), h).normalize(); return about(h, Math.atan2(Vector3.Dot(Vector3.Cross(c, t), h), Vector3.Dot(c, t))).multiply(q).multiply(bindQ[hand]); };
      const flat = (head: Vector3, face: number) => {
        const side = Vector3.Cross(U, head).normalize(), tip = head.scale(Math.cos(PALM.tip / 57.3)).add(U.scale(-Math.sin(PALM.tip / 57.3))).normalize();
        // the thumb's side: palm down, a right hand's thumb is toward the body's left with the fingers ahead
        const bindThumb = Vector3.Dot(Vector3.Cross(U, X.scale(out)), F) > 0 ? 1 : -1;   // which side of the fingers the thumb is, palm down, in this frame
        return turned(tip, side.scale(bindThumb * face).add(U.scale(Math.sin(PALM.roll / 57.3))).normalize());
      };
      if (!holds && !spots[s].length) {
        // a free hand that would go through the floor lies on it instead, palm or back, whichever was nearer over the whole loop (asked frame by frame
        // the hand turned over in one)
        let side = 0; for (let f = 0; f < frames.length; f++) { pose(f); const w0 = height(P[hand]); if (w0 < 0.24) side += Vector3.Dot(carried(hand, U), U) * (0.24 - w0); }
        const face = side >= 0 ? 1 : -1;
        for (let f = 0; f < frames.length; f++) {
          pose(f); const w0 = height(P[hand]); if (w0 > 0.24) continue;
          const tipH = height(P[hand].add(carried(hand, h0).scale(0.235 * m))), palmH = height(P[hand].add(carried(hand, h0).scale(0.13 * m)).add(carried(hand, n0).scale(0.045 * m)));
          const low = Math.min(tipH, palmH, w0 - PALM.wrist), w = smooth(-low, -0.03, 0.05); if (w <= 0) continue;
          const fd = off(carried(hand, h0), U), fa = off(P[hand].subtract(P[fore]), U).normalizeToNew(), head = Vector3.Lerp(fa, fd.normalizeToNew(), smooth(fd.length(), 0.2, 0.5)).normalize();
          const q = Quaternion.Slerp(Q[hand].clone(), flat(head, face), w);
          if (w0 < PALM.wrist) reach(f, `${s}Arm`, `${s}ForeArm`, `${s}Hand`, P[hand].add(U.scale((PALM.wrist - w0) * unitScale)));
          set(f, hand, q);
        }
        continue;
      }
      // where the wrist goes, then the elbow's turn for the whole loop, then the hand
      const path = frames.map((_, f) => { pose(f); return P[hand].clone(); });
      const want: (Quaternion | null)[] = [], share: number[] = [], turns: (number | null)[] = [];
      for (let f = 0; f < frames.length; f++) {
        pose(f);
        const sp = hold(spots[s], f);
        if (sp) { const [r, w] = sp, to = off(r.at, U).add(U.scale(Vector3.Dot(rootL, U) + (PALM.wrist * legScale + (opts.palm ?? 0)) * unitScale)); reach(f, `${s}Arm`, `${s}ForeArm`, `${s}Hand`, w < 1 ? Vector3.Lerp(P[hand], to, w) : to); }
        else if (grip) {
          const o = s === 'Left' ? ix.RightHand : ix.LeftHand, mid = P[hand].add(P[o]).scale(0.5);   // (the left hand goes first; the right one meets it: the same mean, kept in `mids`)
          const c = (mids[f] ??= off(grip.fixed ? rail : mid, X).add(X.scale(midX))); reach(f, `${s}Arm`, `${s}ForeArm`, `${s}Hand`, c.add(X.scale(out * half)));
        }
        if (spots[s].length) { const lift = clear(spots[s], path, f, 0.06) + PALM.wrist * legScale + (opts.palm ?? 0) - height(P[hand]); if (lift > 0.001 && lift < 0.12 && (!sp || sp[1] < 1)) reach(f, `${s}Arm`, `${s}ForeArm`, `${s}Hand`, P[hand].add(U.scale(lift * unitScale))); }
        const a = P[fore].subtract(P[up]).normalize(), b = P[hand].subtract(P[fore]).normalize(), bend = Math.acos(clamp(Vector3.Dot(a, b), -1, 1));
        if (bend > 0.3) { const n = off(b, a).normalize(), c = off(carried(up, F), a).normalize(); turns.push(Math.atan2(Vector3.Dot(Vector3.Cross(c, n), a), Vector3.Dot(c, n))); } else turns.push(null);
        const near = spots[s].length ? 1 - smooth(height(P[hand]) / legScale - (opts.palm ?? 0), 0.16, 0.32) : 0;   // (a palm that lifts stays flat until the fingers have room to hang)
        if (sp || (near > 0 && !holds)) { const to = sp?.[0] ?? spots[s].reduce((x, y) => (Vector3.Distance(x.at, P[hand]) <= Vector3.Distance(y.at, P[hand]) ? x : y)); want.push(flat(to.head, to.up)); share.push(Math.max(sp?.[1] ?? 0, near)); }
        else if (holds) {
          const t = held!.thumb, g1 = t === 'in' ? X.scale(-out) : t === 'out' ? X.scale(out) : t === 'front' ? F.clone() : off(U.scale(Vector3.Dot(b, F)).subtract(F.scale(Vector3.Dot(b, U))), X).normalize();
          let h = held!.kind === 'bar' || held!.bar ? off(b, g1).normalize() : b.clone();
          if (held!.back) h = spin(h, about(g1, (Vector3.Dot(spin(b, about(g1, 0.1)), F) < Vector3.Dot(b, F) ? 1 : -1) * held!.back / 57.3));
          // (a wrist curl IS the bend: the hand turned in line with the forearm stood dead still, 2026-12-29)
          if (held!.wrists) { const n = spin(n0, turned(h, g1).multiply(bindInv[hand])), a = (bendAt(s, f) * (t === 'out' ? -out : out)) / 57.3; h = h.scale(Math.cos(a)).add(n.scale(Math.sin(a))).normalize(); }
          want.push(turned(h, g1)); share.push(1);
        } else { want.push(null); share.push(0); }
      }
      carry(turns);
      const goals: Quaternion[] = [], roll: (number | null)[] = [], base: number[] = [];
      for (let f = 0; f < frames.length; f++) {
        pose(f); const keep = Q[hand].clone(), q = want[f];
        if (turns.length && turns[f] !== null) { const a = P[fore].subtract(P[up]).normalize(), fq = Q[fore].clone(); set(f, up, about(a, turns[f]!).multiply(Q[up])); set(f, fore, fq); }
        const goal = q ? (share[f] < 1 ? Quaternion.Slerp(keep, q, share[f]) : q) : keep; goals.push(goal);
        const b = P[hand].subtract(P[fore]).normalize(), el = off(spin(carried(up, F), fromTo(P[fore].subtract(P[up]), b)), b), palm = off(spin(F, goal.multiply(bindInv[hand])), b), now = off(carried(fore, F), b);
        const ang = (x: Vector3, y: Vector3) => Math.atan2(Vector3.Dot(Vector3.Cross(x, y), b), Vector3.Dot(x, y));
        const ok = el.length() > 0.08 && palm.length() > 0.08; roll.push(ok ? ang(el, palm) : null); base.push(el.length() > 0.02 ? ang(now, el) : 0);
      }
      // the forearm's roll: from the elbow's crease toward the hand's, two thirds of the way (no jump of a full turn on the way round)
      carry(roll);
      const mean = roll.reduce<number>((x, v) => x + (v ?? 0), 0) / (roll.length || 1), whole = Math.round(mean / (2 * Math.PI)) * 2 * Math.PI;
      for (let f = 0; f < frames.length; f++) {
        pose(f);
        if (roll.length) set(f, fore, about(P[hand].subtract(P[fore]).normalize(), base[f] + (roll[f]! - whole) * 0.66).multiply(Q[fore]));
        set(f, hand, goals[f]);
      }
    }
  }
  /** angles with holes (a straight arm has no elbow plane) filled from their neighbours round the loop, no jump of a full turn */
  function carry(a: (number | null)[]): void {
    const known = a.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0); if (!known.length) { a.length = 0; return; }
    let prev = a[known[0]]!; for (const i of known) { let v = a[i]!; while (v - prev > Math.PI) v -= 2 * Math.PI; while (v - prev < -Math.PI) v += 2 * Math.PI; a[i] = prev = v; }
    const n = a.length, first = known[0], end = known[known.length - 1];
    for (let i = 0; i < n; i++) if (a[i] === null) {
      let lo = i; while (lo >= 0 && a[lo] === null) lo--; let hi = i; while (hi < n && a[hi] === null) hi++;
      const va = lo >= 0 ? a[lo]! : a[end]!, vb = hi < n ? a[hi]! : a[first]!, da = lo >= 0 ? i - lo : i + n - end, db = hi < n ? hi - i : n - i + first;
      a[i] = va + ((vb - va) * da) / (da + db);
    }
  }
}
