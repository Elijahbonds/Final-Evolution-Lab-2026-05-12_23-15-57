// CLIP FORM (lane/workout-moves, 2026-12-28): could a coach teach from this loop? The reading beside clipQuality.ts, from the whole body and its
// skin on every frame, where that one reads fifteen joints: what holds the body up (feet, hands, knees) stays where it is, on the floor and
// not in it; no joint past what a person has; no elbow or knee that turns over; the loop closes in speed as well as in place; the two hands on
// one bar move as one; the bar goes where a bar goes; nothing sinks into the bench.
//
// It reads the authored keys (the stage adds the foot planter, a short clip blend and the prop). Pure: numbers in, numbers out.
// The rig that fills a FormLoop is scripts/probes/library-audit/form-rig.ts; the guard is scripts/library-clip-form-tests.ts.

export const FORM_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'] as const;
export type FormBone = (typeof FORM_BONES)[number];
export const FORM_FPS = 30;
const B = FORM_BONES.length;
const I = Object.fromEntries(FORM_BONES.map((b, i) => [b, i])) as Record<FormBone, number>;

/** A loop as numbers. `p`: each joint's place (n x bones x 3). `r`: how each bone has turned from the bind stance, as a 3x3 by rows
 *  (n x bones x 9), in the world's axes: +x the body's right, +y up, +z its front. `s`: the skin's outermost points (n x points x 3). */
export interface FormLoop { n: number; p: Float32Array; r: Float32Array; s: Float32Array }
export interface FormBody { name: string; stand: FormLoop; /** the bone of each skin point */ skin: number[] }
/** A box of the prop the stage draws (lib/library/demo.ts PROP_SHAPES), its x already the body's. */
export interface FormBox { w: number; h: number; d: number; x?: number; y: number; z: number; rx?: number; cyl?: boolean; ball?: boolean }

export interface FormReading {
  /** seconds */ sec: number;
  /** m: the farthest a foot that is down goes while it is down, and which point of it */ footSlide: number; footSlideAt: string;
  /** m: the same for a hand that is down */ handSlide: number; handSlideAt: string;
  /** m: the deepest any skin goes under the floor, and what */ sink: number; sinkAt: string;
  /** s: the longest stretch nothing touches the floor (or the prop) though the body is not in flight, and m: how high it hangs */ floatSec: number; floatGap: number;
  /** m: the deepest any skin goes into the prop */ prop: number; propAt: string;
  /** degrees past a person's range, the worst joint */ over: number; overAt: string;
  /** degrees in one frame that an elbow's or a knee's bend turns round its limb */ flip: number; flipAt: string;
  /** degrees in one frame, a spike a bone's turn makes over its neighbours, and how many times theirs */ jerk: number; jerkX: number; jerkAt: string;
  /** m/s: the jump in speed at the seam over the largest anywhere else in the loop */ kick: number; kickAt: string;
  /** m: how much the gap between the hands changes, and how far one end of the bar is over (or ahead of) the other */ barGap: number; barTilt: number;
  /** m: the bar's fore and aft travel, and its farthest from over the middle of the feet */ barDrift: number; barOff: number;
  /** degrees a foot that carries the body is pitched, heel up (+) at most and at least */ heelUp: number; heelDown: number;
  /** degrees the knee points off the line of its own foot, foot down and the knee bent */ kneeOff: number; kneeOffAt: string;
  /** s the load (the hands and the hips) goes down, up, and stands still */ down: number; up: number; still: number;
  /** m/s: the fastest a hand and the hips go */ handTop: number; hipTop: number;
}

/** A person's range, degrees. Generous on purpose: the ends reported for trained people, plus the rig's own reading error. */
export const RANGE = {
  knee: [-6, 158], elbow: [-8, 152], ankleUp: 42, ankleDown: 68, wrist: 100, neck: 75, hipFlex: 138, hipExt: 38, hipOut: 72, kneeSide: 14, spine: 115,
} as const;
/** m: this near the floor is down */
export const NEAR = 0.015;

type V = [number, number, number];
const len = (v: V) => Math.hypot(v[0], v[1], v[2]);
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: V): V => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const DEG = 180 / Math.PI;
const ang = (a: V, b: V) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))) * DEG;

export function formReader(body: FormBody, o: FormLoop) {
  const n = o.n, m = n - 1, S = body.skin.length;
  const P = (f: number, b: number): V => { const k = (f * B + b) * 3; return [o.p[k], o.p[k + 1], o.p[k + 2]]; };
  const Sk = (f: number, k: number): V => { const a = (f * S + k) * 3; return [o.s[a], o.s[a + 1], o.s[a + 2]]; };
  /** the image of a bind-world direction carried by bone b */
  const dir = (f: number, b: number, v: V): V => { const k = (f * B + b) * 9, r = o.r; return [r[k] * v[0] + r[k + 1] * v[1] + r[k + 2] * v[2], r[k + 3] * v[0] + r[k + 4] * v[1] + r[k + 5] * v[2], r[k + 6] * v[0] + r[k + 7] * v[1] + r[k + 8] * v[2]]; };
  /** bone b's turn against bone a's, as a turn vector in degrees about the bind stance's axes */
  const rel = (f: number, a: number, b: number): V => {
    const A = (f * B + a) * 9, C = (f * B + b) * 9, r = o.r, M: number[] = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M.push(r[A + i] * r[C + j] + r[A + 3 + i] * r[C + 3 + j] + r[A + 6 + i] * r[C + 6 + j]);
    return turnVec(M);
  };
  /** how far bone b turns from frame f to g, degrees */
  const step = (f: number, g: number, b: number): number => { const A = (f * B + b) * 9, C = (g * B + b) * 9; let t = 0; for (let i = 0; i < 9; i++) t += o.r[A + i] * o.r[C + i]; return Math.acos(Math.max(-1, Math.min(1, (t - 1) / 2))) * DEG; };
  return { n, m, S, P, Sk, dir, rel, step };
}
/** a rotation matrix (by rows) as axis x degrees */
function turnVec(M: number[]): V {
  const c = Math.max(-1, Math.min(1, (M[0] + M[4] + M[8] - 1) / 2)), a = Math.acos(c), s = Math.sin(a);
  if (a < 1e-5) return [0, 0, 0];
  if (s > 1e-3) { const k = (a / (2 * s)) * DEG; return [(M[7] - M[5]) * k, (M[2] - M[6]) * k, (M[3] - M[1]) * k]; }
  const x = Math.sqrt(Math.max(0, (M[0] + 1) / 2)), y = Math.sqrt(Math.max(0, (M[4] + 1) / 2)) * (M[1] < 0 ? -1 : 1), z = Math.sqrt(Math.max(0, (M[8] + 1) / 2)) * (M[2] < 0 ? -1 : 1);
  return [x * a * DEG, y * a * DEG, z * a * DEG];
}

/** The box's own depth at a point (m, + inside), 0 outside. */
function inBox(b: FormBox, v: V): number {
  const a = b.rx ?? 0, dx = v[0] - (b.x ?? 0), dy = v[1] - b.y, dz = v[2] - b.z, c = Math.cos(a), s = Math.sin(a);
  const y = dy * c + dz * s, z = -dy * s + dz * c;
  if (b.ball) return Math.max(0, b.h / 2 - Math.hypot(dx, dy, dz));
  if (b.cyl) { const r = b.h / 2 - Math.hypot(y, z); return Math.abs(dx) < b.w / 2 ? Math.max(0, r) : 0; }
  return Math.max(0, Math.min(b.w / 2 - Math.abs(dx), b.h / 2 - Math.abs(y), b.d / 2 - Math.abs(z)));
}

const SIDES = ['Left', 'Right'] as const;
/** Read a loop: every frame at 30 a second, the last the first again. */
export function readForm(body: FormBody, o: FormLoop, box: readonly FormBox[] = []): FormReading {
  const { n, m, S, P, Sk, dir, rel, step } = formReader(body, o), F = FORM_FPS;
  const R: FormReading = { sec: m / F, footSlide: 0, footSlideAt: '', handSlide: 0, handSlideAt: '', sink: 0, sinkAt: '', floatSec: 0, floatGap: 0, prop: 0, propAt: '', over: 0, overAt: '', flip: 0, flipAt: '', jerk: 0, jerkX: 0, jerkAt: '', kick: 0, kickAt: '', barGap: 0, barTilt: 0, barDrift: 0, barOff: 0, heelUp: 0, heelDown: 0, kneeOff: 0, kneeOffAt: '', down: 0, up: 0, still: 0, handTop: 0, hipTop: 0 };
  const nameOf = (k: number) => FORM_BONES[body.skin[k]];

  // ── the floor and the prop ──
  const low = new Array<number>(n).fill(9);
  for (let f = 0; f < n; f++) for (let k = 0; k < S; k++) {
    const v = Sk(f, k); if (v[1] < low[f]) low[f] = v[1];
    if (-v[1] > R.sink) { R.sink = -v[1]; R.sinkAt = `${nameOf(k)}@${f}`; }
    for (const b of box) { const d = inBox(b, v); if (d > R.prop) { R.prop = d; R.propAt = `${nameOf(k)}@${f}`; } if (d > 0 || (b.h > 0.03 && inBox({ ...b, w: b.w + 0.06, h: b.h + 0.06, d: b.d + 0.06 }, v) > 0)) low[f] = Math.min(low[f], 0); }
  }
  // a limb that is down stays put: each point of the sole (or the palm) against where it first touched, for as long as it touches
  for (const [part, bones] of [['foot', ['Foot', 'ToeBase']], ['hand', ['Hand']]] as const) for (const s of SIDES) {
    const want = new Set(bones.map((b) => I[`${s}${b}` as FormBone]));
    for (let k = 0; k < S; k++) {
      if (!want.has(body.skin[k])) continue;
      let at: V | null = null;
      for (let f = 0; f < n; f++) {
        const v = Sk(f, k); if (v[1] > NEAR) { at = null; continue; }
        at ??= v; const d = Math.hypot(v[0] - at[0], v[2] - at[2]);
        if (part === 'foot' ? d > R.footSlide : d > R.handSlide) { if (part === 'foot') { R.footSlide = d; R.footSlideAt = `${nameOf(k)}@${f}`; } else { R.handSlide = d; R.handSlideAt = `${nameOf(k)}@${f}`; } }
      }
    }
  }
  // hanging in the air: nothing down though the hips are not flying (a jump's hips rise and fall at 9.8; a float's hardly move)
  for (let f = 0, run = 0, gap = 9; f <= n; f++) {
    const up = f < n && low[f] > 0.02, hip = f < m ? Math.abs(P(f + 1, 0)[1] - P(f, 0)[1]) * F : 0;
    if (up && hip < 0.25) { run++; gap = Math.min(gap, low[f]); if (run / F > R.floatSec) { R.floatSec = run / F; R.floatGap = gap; } } else { run = 0; gap = 9; }
  }

  // ── the joints ──
  const past = (v: number, at: string) => { if (v > R.over) { R.over = v; R.overAt = at; } };
  const axis = { Left: [-1, 0, 0] as V, Right: [1, 0, 0] as V };
  for (let f = 0; f < m; f++) for (const s of SIDES) {
    const up = I[`${s}UpLeg`], leg = I[`${s}Leg`], foot = I[`${s}Foot`], toe = I[`${s}ToeBase`], arm = I[`${s}Arm`], fore = I[`${s}ForeArm`], hand = I[`${s}Hand`];
    const kn = rel(f, up, leg); past(kn[0] - RANGE.knee[1], `${s} knee bent@${f}`); past(RANGE.knee[0] - kn[0], `${s} knee back@${f}`); past(Math.hypot(kn[1], kn[2]) - RANGE.kneeSide, `${s} knee sideways@${f}`);
    const thigh = dir(f, up, [0, -1, 0]), D = [dot(thigh, dir(f, 0, [1, 0, 0])), dot(thigh, dir(f, 0, [0, 1, 0])), dot(thigh, dir(f, 0, [0, 0, 1]))];
    const flex = Math.atan2(D[2], -D[1]) * DEG, out = Math.asin(Math.max(-1, Math.min(1, D[0] * (s === 'Left' ? -1 : 1)))) * DEG;
    if (Math.abs(out) < 60) { past((flex < -120 ? flex + 360 : flex) - RANGE.hipFlex, `${s} hip bent@${f}`); past((flex < -120 ? 0 : -flex) - RANGE.hipExt, `${s} hip back@${f}`); }
    past(out - RANGE.hipOut, `${s} hip out@${f}`);
    // the elbow: the angle, and which way it bends against the crease (the upper arm's own turn is the solver's, so only the angle is a range)
    const bend = ang(sub(P(f, fore), P(f, arm)), sub(P(f, hand), P(f, fore))); past(bend - RANGE.elbow[1], `${s} elbow@${f}`);
    past(ang(dir(f, fore, axis[s]), dir(f, hand, axis[s])) - RANGE.wrist, `${s} wrist@${f}`);
    // the ankle: the foot against the shin, + the toes up
    const a = 90 - ang(dir(f, leg, [0, -1, 0]), dir(f, foot, [0, 0, 1])); past(-a - RANGE.ankleUp, `${s} ankle up@${f}`); past(a - RANGE.ankleDown, `${s} ankle down@${f}`);
    // a foot that carries weight: its pitch, and the knee over it
    let sole = 9; for (let k = 0; k < S; k++) if (body.skin[k] === foot || body.skin[k] === toe) sole = Math.min(sole, Sk(f, k)[1]);
    if (sole < NEAR) {
      const fd = dir(f, foot, [0, 0, 1]), pitch = -Math.asin(Math.max(-1, Math.min(1, fd[1]))) * DEG; R.heelUp = Math.max(R.heelUp, pitch); R.heelDown = Math.min(R.heelDown, pitch);
      const hipP = P(f, up), knP = P(f, leg), anP = P(f, foot), line = unit(sub(anP, hipP)), kv = sub(knP, hipP), side = sub(kv, line.map((x) => x * dot(kv, line)) as V);
      if (kn[0] > 35 && Math.hypot(side[0], side[2]) > 0.06 && Math.hypot(fd[0], fd[2]) > 0.5) { const off = Math.abs(((Math.atan2(side[0], side[2]) - Math.atan2(fd[0], fd[2])) * DEG + 540) % 360 - 180); if (off > R.kneeOff) { R.kneeOff = off; R.kneeOffAt = `${s}@${f}`; } }
    }
  }
  for (let f = 0; f < m; f++) { past(ang(dir(f, I.Spine2, [0, 1, 0]), dir(f, I.Head, [0, 1, 0])) - RANGE.neck, `neck@${f}`); past(ang(dir(f, 0, [0, 1, 0]), dir(f, I.Spine2, [0, 1, 0])) - RANGE.spine, `back@${f}`); }

  // ── from one frame to the next ──
  const wrap = (f: number) => ((f % m) + m) % m;
  for (const [a, b, c] of [['LeftArm', 'LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg', 'RightFoot']] as const) {
    const side = (f: number): V | null => { const p = P(f, I[a]), q = P(f, I[b]), r = P(f, I[c]), l = sub(r, p), u = unit(l), k = sub(q, p), h = sub(k, u.map((x) => x * dot(k, u)) as V); return len(h) > 0.05 && len(l) > 0.08 ? unit(h) : null; };
    for (let f = 0; f < m; f++) { const x = side(f), y = side(wrap(f + 1)); if (!x || !y) continue; const l0 = unit(sub(P(f, I[c]), P(f, I[a]))), l1 = unit(sub(P(wrap(f + 1), I[c]), P(wrap(f + 1), I[a]))); const t = ang(x, y) - ang(l0, l1); if (t > R.flip) { R.flip = t; R.flipAt = `${b}@${f}`; } }
  }
  for (let b = 0; b < B; b++) {
    const w = Array.from({ length: m }, (_, f) => step(f, wrap(f + 1), b));
    for (let f = 0; f < m; f++) { const nb = Math.max(w[wrap(f - 2)], w[wrap(f + 2)]), up = w[f] - nb; if (up > R.jerk) { R.jerk = up; R.jerkX = w[f] / (nb + 2); R.jerkAt = `${FORM_BONES[b]}@${f}`; } }
  }
  for (const b of [I.Head, I.LeftHand, I.RightHand, I.LeftForeArm, I.RightForeArm, I.LeftFoot, I.RightFoot, I.LeftLeg, I.RightLeg, I.Hips]) {
    const turn = (f: number) => { const a = P(wrap(f - 1), b), c = P(wrap(f), b), d = P(wrap(f + 1), b); return Math.hypot(d[0] - 2 * c[0] + a[0], d[1] - 2 * c[1] + a[1], d[2] - 2 * c[2] + a[2]) * F; };
    const at = turn(0); let most = 0; for (let f = 2; f < m - 1; f++) most = Math.max(most, turn(f));
    if (at - most > R.kick) { R.kick = at - most; R.kickAt = FORM_BONES[b]; }
  }

  // ── the hands as one bar, and the load ──
  let gapLo = 9, gapHi = 0, zLo = 9, zHi = -9; const load: number[] = [];
  for (let f = 0; f < n; f++) {
    const grip = (h: number): V => { const w = P(f, h), d = dir(f, h, h === I.LeftHand ? [-1, 0, 0] : [1, 0, 0]); return [w[0] + d[0] * 0.08, w[1] + d[1] * 0.08, w[2] + d[2] * 0.08]; };
    const L = grip(I.LeftHand), r = grip(I.RightHand), g = len(sub(L, r)), mid = (L[2] + r[2]) / 2; gapLo = Math.min(gapLo, g); gapHi = Math.max(gapHi, g); zLo = Math.min(zLo, mid); zHi = Math.max(zHi, mid);
    R.barTilt = Math.max(R.barTilt, Math.abs(L[1] - r[1]), Math.abs(L[2] - r[2]));
    const feet = (P(f, I.LeftFoot)[2] + P(f, I.LeftToeBase)[2] + P(f, I.RightFoot)[2] + P(f, I.RightToeBase)[2]) / 4; R.barOff = Math.max(R.barOff, Math.abs(mid - feet));
    load.push((L[1] + r[1]) / 2 + P(f, 0)[1]);
  }
  R.barGap = gapHi - gapLo; R.barDrift = zHi - zLo;
  const v = Array.from({ length: m }, (_, f) => (load[f + 1] - load[f]) * F), top = Math.max(...v.map(Math.abs), 0.05);
  for (const x of v) { if (x > top * 0.08) R.up += 1 / F; else if (x < -top * 0.08) R.down += 1 / F; else R.still += 1 / F; }
  for (let f = 0; f < m; f++) { for (const h of [I.LeftHand, I.RightHand]) R.handTop = Math.max(R.handTop, len(sub(P(f + 1, h), P(f, h))) * F); R.hipTop = Math.max(R.hipTop, len(sub(P(f + 1, 0), P(f, 0))) * F); }
  return R;
}
