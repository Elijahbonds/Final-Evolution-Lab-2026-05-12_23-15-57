// THE TAILORED SKIRT'S SWING: THE SOLVER (2026-12-26, docs/OUTFITS.md §9 "Swing"). Pure: typed arrays in, typed arrays out, no Babylon,
// no allocation after `createSwing`. The Babylon half (tailored.ts) owns the outfit-private bones this drives.
//
// WHAT IT IS. Owner's decision card, 2026-12-26, "Contained version": the skirt's bones belong to the OUTFIT, simulated in the outfit's
// loader; the body's rig is not touched (no bone added to it, nothing written to it, no shared animation or physics code changed).
// A skirt panel hangs as a few CHAINS of points. Each chain's top is pinned to a point that rides a body bone (the hips), read-only.
// The points below it are simulated:
//   - gravity, and their own inertia (the simulation is in world space, so a run streams the hem back and a stop swings it through);
//   - a pull towards the panel's tailored shape as the hips carry it (strong at the top, weak at the hem): the coat keeps its cut;
//   - each link keeps its length, and neighbours across a panel keep their distance (cloth does not stretch);
//   - capsules on the body (the two thighs, the two shins, the hips) push the points out: the knee lifts the panel, it does not
//     come through it. OUT is the point's own tailored direction away from the middle of the body, not the nearest way out of
//     the capsule: the front edge of a panel hangs INSIDE the line of the thigh, and the nearest way out of a lifted thigh is
//     inward, between the legs (measured on the rig: the edge tucked in and both thighs came through the cloth).
//
// STABLE BY CONSTRUCTION. Position-based: every constraint moves points, and the speed is what they moved by. There is no stiff
// spring to blow up. A frame is cut into steps of 1/120 s (30 fps: four steps; 60: two; 120: one; an odd frame time is cut into the
// nearest whole number of equal steps), every rate in the step is written per second, and the pin, the shape and the capsules are
// carried smoothly from the last frame's to this one's across the steps. So 30, 60 and 120 fps take the SAME steps and differ only
// in how finely they saw the body move (skirtSwing.test.ts holds them within 2 cm of each other through a run).
// A frame longer than SWING_MAX_DT is cut to it; a pause (longer than SWING_RESET_DT), a teleport (a pin moved more than
// SWING_TELEPORT_M in one frame) or a number that is not finite puts every point back on the tailored shape, at rest.

/** FEEL NUMBERS (new 2026-12-26, judged on the outfits rig's motion sheets only; the owner has not seen them move). */
export interface SwingFeel {
  /** gravity as a share of 9.81 m/s². 1 = real. */
  gravity: number;
  /** the share of its speed a point loses each second to the air (0..1 per second, compounded). */
  drag: number;
  /** how hard each row is pulled to the tailored shape, as the share of the gap closed in 1/60 s: first row under the pin .. the hem. */
  shape: readonly number[];
  /** how far outside a capsule a point is held (metres): the cloth's own thickness and the gap between the points. */
  pad: number;
  /** constraint passes per step. */
  passes: number;
}
export const SWING_FEEL: SwingFeel = { gravity: 1, drag: 0.9, shape: [0.34, 0.2, 0.11], pad: 0.008, passes: 3 };
/** The longest step (s), the longest frame simulated (s), the gap that counts as a pause (s), the jump that counts as a teleport (m). */
export const SWING_STEP = 1 / 120;
export const SWING_MAX_DT = 1 / 15;
export const SWING_RESET_DT = 0.25;
export const SWING_TELEPORT_M = 0.75;
const G = 9.81;

export interface SwingChainDef { /** the pin, and the points hanging from it top to bottom: rest space, metres */ anchor: readonly number[]; points: readonly (readonly number[])[]; panel: string }
export interface SwingSim {
  /** points simulated, chains */
  n: number; chains: number;
  /** per point: the point above it (−1 = the chain's pin), its chain, its row (0 = first under the pin) */
  parent: Int32Array; chainOf: Int32Array; row: Int32Array;
  /** neighbours across a panel at the same row: pairs (i, j) */
  pairs: Int32Array;
  /** world: positions, speeds, and each point's position before the step (scratch) */
  pos: Float32Array; vel: Float32Array; old: Float32Array;
  /** rows, and scratch: each row's middle (3 per row) and each point's way out (3 per point) */
  rows: number; mid: Float32Array; out: Float32Array;
  /** last frame's pins, shape and capsules (world), carried across the steps */
  pin0: Float32Array; shape0: Float32Array; caps0: Float32Array;
  primed: boolean;
  /** how many times it has been put back at rest (a pause, a teleport, a bad number) */
  resets: number;
}

/** The solver's state for these chains. Chains of one panel are neighbours in the order given. */
export function createSwing(chains: readonly SwingChainDef[], capsules: number): SwingSim {
  let n = 0; for (const c of chains) n += c.points.length;
  const parent = new Int32Array(n), chainOf = new Int32Array(n), row = new Int32Array(n), first: number[] = [], pairs: number[] = [];
  let i = 0;
  chains.forEach((c, ci) => { first.push(i); c.points.forEach((_, k) => { parent[i] = k === 0 ? -1 : i - 1; chainOf[i] = ci; row[i] = k; i++; }); });
  for (let ci = 0; ci + 1 < chains.length; ci++) {
    if (chains[ci].panel !== chains[ci + 1].panel) continue;
    const m = Math.min(chains[ci].points.length, chains[ci + 1].points.length);
    for (let k = 0; k < m; k++) pairs.push(first[ci] + k, first[ci + 1] + k);
  }
  return {
    n, chains: chains.length, parent, chainOf, row, pairs: Int32Array.from(pairs), rows: Math.max(0, ...chains.map((c) => c.points.length)), mid: new Float32Array(Math.max(0, ...chains.map((c) => c.points.length)) * 4), out: new Float32Array(n * 3),
    pos: new Float32Array(n * 3), vel: new Float32Array(n * 3), old: new Float32Array(n * 3),
    pin0: new Float32Array(chains.length * 3), shape0: new Float32Array(n * 3), caps0: new Float32Array(capsules * 7), primed: false, resets: 0,
  };
}

/** Put every point on the tailored shape, at rest. */
export function resetSwing(sim: SwingSim, pins: Float32Array, shape: Float32Array, caps: Float32Array): void {
  sim.pos.set(shape); sim.vel.fill(0); sim.pin0.set(pins); sim.shape0.set(shape); sim.caps0.set(caps.subarray(0, sim.caps0.length));
  sim.primed = true; sim.resets++;
}

const dist = (a: Float32Array, i: number, b: Float32Array, j: number): number => Math.hypot(a[i] - b[j], a[i + 1] - b[j + 1], a[i + 2] - b[j + 2]);

/**
 * Advance one frame of `dt` seconds. World space throughout:
 *   pins   3 per chain: where each chain's pin is now
 *   shape  3 per point: where the tailored shape puts each point now (the rest shape carried by the hips)
 *   caps   7 per capsule: ax ay az bx by bz radius
 *   unit   metres per world unit's inverse: 1 on a body drawn at its own size (gravity and the pad scale with it)
 * Returns the steps taken (0 when it reset). Allocates nothing.
 */
export function stepSwing(sim: SwingSim, dt: number, pins: Float32Array, shape: Float32Array, caps: Float32Array, feel: SwingFeel = SWING_FEEL, unit = 1): number {
  const { n, pos, vel, old, parent, chainOf, row, pairs, pin0, shape0, caps0, mid, out } = sim;
  let jumped = !sim.primed || !(dt >= 0) || dt > SWING_RESET_DT;
  for (let c = 0; !jumped && c < sim.chains; c++) if (!(dist(pins, c * 3, pin0, c * 3) <= SWING_TELEPORT_M * unit)) jumped = true;
  if (jumped) { resetSwing(sim, pins, shape, caps); return 0; }
  if (dt <= 1e-6) {                                        // no time has passed (a paused clock): hold, unless the body was moved under it
    for (let c = 0; c < sim.chains * 3; c += 3) if (dist(pins, c, pin0, c) > 1e-4 * unit) { resetSwing(sim, pins, shape, caps); break; }
    return 0;
  }
  const frame = Math.min(dt, SWING_MAX_DT), steps = Math.max(1, Math.round(frame / SWING_STEP)), h = frame / steps;
  const keep = Math.pow(1 - Math.min(Math.max(feel.drag, 0), 0.9999), h), g = G * feel.gravity * unit * h, pad = feel.pad * unit, nc = caps0.length / 7;
  // each point's way out of the body: from the middle of its row of the tailored shape to its own place in it
  mid.fill(0);
  for (let p = 0; p < n; p++) { const m = row[p] * 4, i = p * 3; mid[m] += shape[i]; mid[m + 1] += shape[i + 1]; mid[m + 2] += shape[i + 2]; mid[m + 3] += 1; }
  for (let p = 0; p < n; p++) {
    const m = row[p] * 4, i = p * 3, c = mid[m + 3] || 1, x = shape[i] - mid[m] / c, y = shape[i + 1] - mid[m + 1] / c, z = shape[i + 2] - mid[m + 2] / c, l = Math.hypot(x, y, z);
    if (l > 1e-9) { out[i] = x / l; out[i + 1] = y / l; out[i + 2] = z / l; } else { out[i] = 0; out[i + 1] = 0; out[i + 2] = 0; }
  }
  for (let s = 1; s <= steps; s++) {
    const t = s / steps, u = 1 - t;
    // predict
    for (let i = 0; i < n * 3; i += 3) {
      old[i] = pos[i]; old[i + 1] = pos[i + 1]; old[i + 2] = pos[i + 2];
      vel[i] *= keep; vel[i + 1] = (vel[i + 1] - g) * keep; vel[i + 2] *= keep;
      pos[i] += vel[i] * h; pos[i + 1] += vel[i + 1] * h; pos[i + 2] += vel[i + 2] * h;
    }
    // the tailored shape, carried from last frame's to this one's
    for (let p = 0; p < n; p++) {
      const k0 = feel.shape[Math.min(row[p], feel.shape.length - 1)] ?? 0, k = 1 - Math.pow(1 - k0, h * 60), i = p * 3;
      pos[i] += (shape0[i] * u + shape[i] * t - pos[i]) * k; pos[i + 1] += (shape0[i + 1] * u + shape[i + 1] * t - pos[i + 1]) * k; pos[i + 2] += (shape0[i + 2] * u + shape[i + 2] * t - pos[i + 2]) * k;
    }
    for (let pass = 0; pass < feel.passes; pass++) {
      // each link keeps its length, from the pin down: the lower end comes to the upper (cloth hangs from what holds it)
      for (let p = 0; p < n; p++) {
        const i = p * 3, q = parent[p];
        let ax: number, ay: number, az: number, len: number;
        if (q < 0) { const c = chainOf[p] * 3; ax = pin0[c] * u + pins[c] * t; ay = pin0[c + 1] * u + pins[c + 1] * t; az = pin0[c + 2] * u + pins[c + 2] * t; len = dist(shape, i, pins, c); }
        else { ax = pos[q * 3]; ay = pos[q * 3 + 1]; az = pos[q * 3 + 2]; len = dist(shape, i, shape, q * 3); }
        const dx = pos[i] - ax, dy = pos[i + 1] - ay, dz = pos[i + 2] - az, d = Math.hypot(dx, dy, dz);
        if (d < 1e-9) continue;
        const e = (d - len) / d;
        pos[i] -= dx * e; pos[i + 1] -= dy * e; pos[i + 2] -= dz * e;
      }
      // neighbours across a panel keep their distance
      for (let k = 0; k < pairs.length; k += 2) {
        const i = pairs[k] * 3, j = pairs[k + 1] * 3, len = dist(shape, i, shape, j);
        const dx = pos[j] - pos[i], dy = pos[j + 1] - pos[i + 1], dz = pos[j + 2] - pos[i + 2], d = Math.hypot(dx, dy, dz);
        if (d < 1e-9) continue;
        const w = ((d - len) / d) * 0.5;
        pos[i] += dx * w; pos[i + 1] += dy * w; pos[i + 2] += dz * w; pos[j] -= dx * w; pos[j + 1] -= dy * w; pos[j + 2] -= dz * w;
      }
      // the body pushes the cloth out
      for (let c = 0; c < nc; c++) {
        const o = c * 7;
        const ax = caps0[o] * u + caps[o] * t, ay = caps0[o + 1] * u + caps[o + 1] * t, az = caps0[o + 2] * u + caps[o + 2] * t;
        const bx = caps0[o + 3] * u + caps[o + 3] * t - ax, by = caps0[o + 4] * u + caps[o + 4] * t - ay, bz = caps0[o + 5] * u + caps[o + 5] * t - az;
        const r = caps[o + 6] + pad, bb = bx * bx + by * by + bz * bz;
        // each point, then the MIDDLE of each link (a thigh is as wide as a link is long: it would pass between two points)
        for (let e = 0; e < n * 2; e++) {
          const p = e < n ? e : e - n, i = p * 3, q = parent[p], half = e >= n, ch = chainOf[p] * 3;
          // twice: the nearest place on the capsule's line changes as the point is moved out
          for (let it = 0; it < 2; it++) {
            let mx = pos[i], my = pos[i + 1], mz = pos[i + 2];
            if (half) {
              if (q < 0) { mx = (mx + pin0[ch] * u + pins[ch] * t) / 2; my = (my + pin0[ch + 1] * u + pins[ch + 1] * t) / 2; mz = (mz + pin0[ch + 2] * u + pins[ch + 2] * t) / 2; }
              else { mx = (mx + pos[q * 3]) / 2; my = (my + pos[q * 3 + 1]) / 2; mz = (mz + pos[q * 3 + 2]) / 2; }
            }
            const px = mx - ax, py = my - ay, pz = mz - az;
            const f = bb > 1e-12 ? Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / bb)) : 0;
            const dx = px - bx * f, dy = py - by * f, dz = pz - bz * f, d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= r * r) break;
            const ox = out[i], oy = out[i + 1], oz = out[i + 2];
            if (ox === 0 && oy === 0 && oz === 0) break;
            const b = dx * ox + dy * oy + dz * oz;
            let k = -b + Math.sqrt(Math.max(0, b * b - (d2 - r * r)));
            if (half && q < 0) k *= 2;                          // (the pin does not move: the lower end takes it all)
            pos[i] += ox * k; pos[i + 1] += oy * k; pos[i + 2] += oz * k;
            if (half && q >= 0) { pos[q * 3] += ox * k; pos[q * 3 + 1] += oy * k; pos[q * 3 + 2] += oz * k; }
          }
        }
      }
    }
    // the speed is what it moved by
    let bad = false;
    for (let i = 0; i < n * 3; i++) { vel[i] = (pos[i] - old[i]) / h; if (!Number.isFinite(pos[i]) || !Number.isFinite(vel[i])) bad = true; }
    if (bad) { resetSwing(sim, pins, shape, caps); return 0; }
  }
  pin0.set(pins); shape0.set(shape); caps0.set(caps.subarray(0, caps0.length));
  return steps;
}

/**
 * The shortest turn that takes direction `a` onto direction `b`, as a 3×3 for ROW vectors (v′ = v·R, Babylon's way), written to
 * out[0..8]. Opposite or empty directions give no turn (a link folded straight back is left as it is rather than flipped).
 */
export function turnBetween(ax: number, ay: number, az: number, bx: number, by: number, bz: number, out: Float32Array | number[]): void {
  const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
  out[0] = 1; out[1] = 0; out[2] = 0; out[3] = 0; out[4] = 1; out[5] = 0; out[6] = 0; out[7] = 0; out[8] = 1;
  if (la < 1e-9 || lb < 1e-9) return;
  ax /= la; ay /= la; az /= la; bx /= lb; by /= lb; bz /= lb;
  const c = ax * bx + ay * by + az * bz;
  if (c < -0.9999) return;
  const vx = ay * bz - az * by, vy = az * bx - ax * bz, vz = ax * by - ay * bx, k = 1 / (1 + c);
  // column-vector R = I + [v]× + [v]×² k; the row-vector matrix is its transpose
  out[0] = 1 - k * (vy * vy + vz * vz); out[3] = k * vx * vy - vz; out[6] = k * vx * vz + vy;
  out[1] = k * vx * vy + vz; out[4] = 1 - k * (vx * vx + vz * vz); out[7] = k * vy * vz - vx;
  out[2] = k * vx * vz - vy; out[5] = k * vy * vz + vx; out[8] = 1 - k * (vx * vx + vy * vy);
}

/** The functions on the per-frame path (the test checks their source allocates nothing). */
export const SWING_SIM_FRAME_PATH: readonly ((...a: never[]) => unknown)[] = [stepSwing, turnBetween];
