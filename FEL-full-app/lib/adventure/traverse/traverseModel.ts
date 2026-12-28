/**
 * THE TRAVERSAL KIT, AS A PURE MODEL (quality pass 12; audit Phase 11: "climbing, parkour routes, super-jump, hover boards").
 *
 * Given where a body is and what the world is there, this decides and steps four moves. No Babylon, no clock, no Math.random: the
 * same inputs give the same run. The adapter that hands it the Adventure host's player is traverseHook.ts; the numbers are
 * traverseTune.ts (every one an `assumption:` until played).
 *
 *   climb       a ledge above the feet: from the ground a jump press facing one within a standing reach climbs straight up; in the
 *               air a ledge within the hands' reach is caught and climbed. The body rises OUTSIDE the face, then steps over the
 *               edge onto the top. Only onto a top with room to stand (`standOn`): never a post, a fence, a no-go block or the rim.
 *   vault       a jump press while running at a low, thin obstacle: up, over at a set clearance, down on the far side.
 *   super-jump  standing still with dash held charges it; jump lets it go. Height by charge, up to a cap. From the ground only.
 *   hover board the board's float (drawing only), a short boost on dash, and a capped sink off a ledge (the glide).
 *
 * THE SOLID RULE (`clampAir`). The movement sim's air has no walls: a jump INTO a building's face ends on its roof, and a jump over
 * Venice's 1 m rim falls out of the world (both measured, traverseHost.test.ts). With the kit on, a body in the air is held out of
 * any face whose top is above its feet (by more than the air step, 0.1 m), out of every no-go block and rim at any height, and
 * inside the world's sides. That is what makes a height cap mean something.
 *
 * WHAT CANNOT HAPPEN (traverseModel.test.ts, traverseHost.test.ts): the feet are never more than a step below the ground under
 * them; the body never leaves the bounds; a move only ends standing exactly on the ground; height is only gained from a surface
 * (no move starts another in the air), so one airtime adds at most the jump's apex plus the hands' reach.
 */

import type { TraverseTune } from './traverseTune';

export interface TVec3 { x: number; y: number; z: number }

/** What the model asks of the world. */
export interface TraverseWorld {
  /** The ground under (x, z): the highest surface there, or null over a void. */
  groundY(x: number, z: number): number | null;
  /** (x, z) is the world's edge: a no-go block or a rim. Never stood on, never crossed, at any height. */
  edge(x: number, z: number): boolean;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null;
}

export type TraverseMove = 'none' | 'climb' | 'vault';

export interface TraverseState {
  move: TraverseMove;
  /** Seconds into the move, its length, and (a climb) the length of the rise before the top-out. */
  t: number; dur: number; riseSec: number;
  from: TVec3; faceX: number; faceZ: number; farX: number; farZ: number; to: TVec3;
  /** The top of the face (a climb) or the height the vault passes over at. */
  topY: number;
  yaw: number;
  /** The run's speed a vault carries through (m/s). */
  pace: number;
  /** Super-jump: seconds of charge, seconds of grace left after dash was let go, and "in a super-jump's air". */
  charge: number; grace: number; superAir: boolean;
  /** Hover board: riding it, its float (m, drawing only), the boost's seconds left and its wait. */
  hover: boolean; lift: number; boostT: number; boostCd: number;
  /** How many climbs and vaults have finished (tests; the view's one-beat cue). */
  climbs: number; vaults: number; superJumps: number;
}

export function newTraverseState(): TraverseState {
  return {
    move: 'none', t: 0, dur: 0, riseSec: 0, from: { x: 0, y: 0, z: 0 }, faceX: 0, faceZ: 0, farX: 0, farZ: 0, to: { x: 0, y: 0, z: 0 },
    topY: 0, yaw: 0, pace: 0, charge: 0, grace: 0, superAir: false, hover: false, lift: 0, boostT: 0, boostCd: 0,
    climbs: 0, vaults: 0, superJumps: 0,
  };
}

/** The probes' step along a direction (m). */
const PROBE = 0.1;
/** Inside the world's sides by this much (m). */
const SIDE_INSET = 0.05;
/** The air's sweep step (m): thinner than the thinnest solid (a lamp post is 0.3 m). */
const SWEEP = 0.12;

export function inBounds(w: TraverseWorld, x: number, z: number): boolean {
  const b = w.bounds;
  return !b || (x >= b.minX + SIDE_INSET && x <= b.maxX - SIDE_INSET && z >= b.minZ + SIDE_INSET && z <= b.maxZ - SIDE_INSET);
}

/** May a body with its feet at `y` be at (x, z)? Not over a void, not in a face more than a step above the feet, not on the edge. */
export function freeAt(w: TraverseWorld, t: Pick<TraverseTune, 'stepUp'>, x: number, z: number, y: number): boolean {
  if (!inBounds(w, x, z)) return false;
  const g = w.groundY(x, z);
  if (g === null || g - y > t.stepUp) return false;
  return !w.edge(x, z);
}

// ── ledges ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Ledge {
  /** The last free point before the face, and the first point inside it. */
  faceX: number; faceZ: number; inX: number; inZ: number;
  /** The face's top, how far above the feet it is, and how far ahead the face is (m). */
  topY: number; rise: number; dist: number;
}
export const ledge = (): Ledge => ({ faceX: 0, faceZ: 0, inX: 0, inZ: 0, topY: 0, rise: 0, dist: 0 });

/**
 * The first face ahead of (x, z) along the unit direction (dx, dz), within `reach`: ground more than a step above feet at `y`.
 * False when the way is open that far, or when what blocks it is the world's edge or a void (never a ledge).
 */
export function findLedge(w: TraverseWorld, t: Pick<TraverseTune, 'stepUp'>, x: number, y: number, z: number, dx: number, dz: number, reach: number, out: Ledge): boolean {
  for (let d = PROBE; d <= reach + 1e-9; d += PROBE) {
    const qx = x + dx * d, qz = z + dz * d;
    if (!inBounds(w, qx, qz)) return false;
    const g = w.groundY(qx, qz);
    if (g === null) return false;
    if (g - y <= t.stepUp) continue;
    // the face is between d − PROBE (free) and d (blocked): close in on it
    let lo = d - PROBE, hi = d, top = g;
    for (let i = 0; i < 6; i++) {
      const m = (lo + hi) / 2, gm = w.groundY(x + dx * m, z + dz * m);
      if (gm !== null && gm - y > t.stepUp) { hi = m; top = gm; } else lo = m;
    }
    out.faceX = x + dx * lo; out.faceZ = z + dz * lo; out.inX = x + dx * hi; out.inZ = z + dz * hi;
    if (w.edge(out.inX, out.inZ)) return false;
    out.topY = top; out.rise = top - y; out.dist = lo;
    return true;
  }
  return false;
}

/**
 * Room to stand at (x, z) on a top at about `topY`, arriving along (dx, dz): the ground there and a little further on, and to each
 * side, is that top (within a step), inside the world and not its edge. Returns the height to stand at, or null.
 */
export function standOn(w: TraverseWorld, t: Pick<TraverseTune, 'stepUp' | 'standRoomM'>, x: number, z: number, topY: number, dx: number, dz: number): number | null {
  if (!inBounds(w, x, z) || w.edge(x, z)) return null;
  const g = w.groundY(x, z);
  if (g === null || Math.abs(g - topY) > t.stepUp) return null;
  const r = t.standRoomM;
  const ok = (px: number, pz: number): boolean => {
    if (!inBounds(w, px, pz)) return false;
    const q = w.groundY(px, pz);
    return q !== null && Math.abs(q - g) <= t.stepUp && !w.edge(px, pz);
  };
  if (!ok(x + dx * 0.3, z + dz * 0.3) || !ok(x - dz * r, z + dx * r) || !ok(x + dz * r, z - dx * r)) return null;
  return g;
}

const L = ledge();

/**
 * Plan a climb from `pos` along (dx, dz): a ledge within `reach` whose top is above the feet by more than a step and at most
 * `maxRise`, with room to stand on it. Fills the state and returns true; the state is untouched on false.
 */
export function planClimb(w: TraverseWorld, t: TraverseTune, pos: TVec3, dx: number, dz: number, reach: number, maxRise: number, s: TraverseState): boolean {
  if (!findLedge(w, t, pos.x, pos.y, pos.z, dx, dz, reach, L)) return false;
  if (L.rise > maxRise + 1e-9) return false;
  const sx = L.inX + dx * t.standInsetM, sz = L.inZ + dz * t.standInsetM;
  const sy = standOn(w, t, sx, sz, L.topY, dx, dz);
  if (sy === null) return false;
  s.move = 'climb'; s.t = 0;
  s.from.x = pos.x; s.from.y = pos.y; s.from.z = pos.z;
  s.faceX = L.faceX; s.faceZ = L.faceZ; s.farX = L.inX; s.farZ = L.inZ;
  s.to.x = sx; s.to.y = sy; s.to.z = sz;
  s.topY = L.topY;
  s.riseSec = Math.max(0.08, L.rise / t.climbSpeed);
  s.dur = s.riseSec + t.topOutSec;
  s.yaw = Math.atan2(dx, dz);
  s.pace = 0;
  return true;
}

/**
 * Plan a vault from `pos` along (dx, dz) at `speed`: a face within the ground reach, no taller than the vault's height, no deeper
 * than its depth, with level ground to land on beyond it. Fills the state and returns true.
 */
export function planVault(w: TraverseWorld, t: TraverseTune, pos: TVec3, dx: number, dz: number, speed: number, s: TraverseState): boolean {
  if (speed < t.vaultMinSpeed) return false;
  if (!findLedge(w, t, pos.x, pos.y, pos.z, dx, dz, t.groundReachM, L)) return false;
  if (L.rise > t.vaultMaxH + 1e-9) return false;
  let maxTop = L.topY, farX = 0, farZ = 0, landY = 0, found = false;
  for (let d = PROBE; d <= t.vaultMaxDepth + PROBE + 1e-9; d += PROBE) {
    const qx = L.inX + dx * d, qz = L.inZ + dz * d;
    if (!inBounds(w, qx, qz)) return false;
    const g = w.groundY(qx, qz);
    if (g === null || w.edge(qx, qz)) return false;
    if (g - pos.y > t.vaultMaxH + 1e-9) return false;          // something taller stands behind it
    if (g - pos.y > t.stepUp) { if (g > maxTop) maxTop = g; continue; }
    if (pos.y - g > t.vaultMaxDrop) return false;
    farX = qx; farZ = qz; landY = g; found = true;
    break;
  }
  if (!found) return false;
  // level ground to land on, a little past the obstacle
  const lx = farX + dx * t.vaultLandM, lz = farZ + dz * t.vaultLandM;
  const gl = w.groundY(lx, lz);
  if (gl === null || Math.abs(gl - landY) > t.stepUp) return false;
  for (let k = 0; k <= 5; k++) {
    const px = farX + dx * t.vaultLandM * (k / 5), pz = farZ + dz * t.vaultLandM * (k / 5);
    if (!inBounds(w, px, pz) || w.edge(px, pz)) return false;
    const g = w.groundY(px, pz);
    if (g === null || Math.abs(g - gl) > t.stepUp) return false;
  }
  s.move = 'vault'; s.t = 0;
  s.from.x = pos.x; s.from.y = pos.y; s.from.z = pos.z;
  s.faceX = L.faceX; s.faceZ = L.faceZ; s.farX = farX; s.farZ = farZ;
  s.to.x = lx; s.to.y = gl; s.to.z = lz;
  s.topY = maxTop + t.vaultClearM;
  s.pace = Math.min(t.vaultPaceMax, Math.max(t.vaultPaceMin, speed));
  const d1 = Math.hypot(L.faceX - pos.x, L.faceZ - pos.z), d2 = Math.hypot(farX - L.faceX, farZ - L.faceZ), d3 = t.vaultLandM;
  s.riseSec = Math.max(0.08, d1 / s.pace);
  s.dur = s.riseSec + d2 / s.pace + Math.max(0.08, d3 / s.pace);
  s.yaw = Math.atan2(dx, dz);
  return true;
}

const smooth = (u: number): number => u * u * (3 - 2 * u);

/**
 * One step of the move under way: writes the body's place and its velocity (the place's change over the step, for the camera).
 * Returns true on the step the move ends; the body is then exactly at `s.to` and the caller puts it on the ground there.
 */
export function stepMove(s: TraverseState, t: TraverseTune, pos: TVec3, vel: TVec3, dt: number): boolean {
  const ox = pos.x, oy = pos.y, oz = pos.z;
  s.t += dt;
  const done = s.t >= s.dur - 1e-9;
  if (done) { pos.x = s.to.x; pos.y = s.to.y; pos.z = s.to.z; }
  else if (s.move === 'climb') {
    if (s.t < s.riseSec) {
      // up the face, outside it: the first third of the rise also closes the gap to the face
      const u = s.t / s.riseSec, k = Math.min(1, u * 3);
      pos.x = s.from.x + (s.faceX - s.from.x) * k; pos.z = s.from.z + (s.faceZ - s.from.z) * k;
      pos.y = s.from.y + (s.topY - s.from.y) * smooth(u);
    } else {
      // over the edge, at the top's height
      const v = (s.t - s.riseSec) / Math.max(1e-6, s.dur - s.riseSec);
      pos.x = s.faceX + (s.to.x - s.faceX) * v; pos.z = s.faceZ + (s.to.z - s.faceZ) * v;
      pos.y = s.topY + (s.to.y - s.topY) * v;
    }
  } else {
    const landSec = Math.max(0.08, t.vaultLandM / Math.max(1e-6, s.pace));
    const overSec = s.dur - s.riseSec - landSec;
    if (s.t < s.riseSec) {
      const u = s.t / s.riseSec;
      pos.x = s.from.x + (s.faceX - s.from.x) * u; pos.z = s.from.z + (s.faceZ - s.from.z) * u;
      pos.y = s.from.y + (s.topY - s.from.y) * smooth(u);
    } else if (s.t < s.riseSec + overSec) {
      const u = (s.t - s.riseSec) / Math.max(1e-6, overSec);
      pos.x = s.faceX + (s.farX - s.faceX) * u; pos.z = s.faceZ + (s.farZ - s.faceZ) * u;
      pos.y = s.topY;
    } else {
      const u = (s.t - s.riseSec - overSec) / landSec;
      pos.x = s.farX + (s.to.x - s.farX) * u; pos.z = s.farZ + (s.to.z - s.farZ) * u;
      pos.y = s.topY + (s.to.y - s.topY) * smooth(u);
    }
  }
  if (dt > 0) { vel.x = (pos.x - ox) / dt; vel.y = (pos.y - oy) / dt; vel.z = (pos.z - oz) / dt; }
  if (done) {
    if (s.move === 'climb') s.climbs++; else s.vaults++;
    s.move = 'none';
  }
  return done;
}

// ── the super-jump ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** One step of the charge: it builds standing still on the ground with dash held, is kept a beat after dash is let go, else is lost. */
export function stepCharge(s: TraverseState, t: TraverseTune, held: boolean, still: boolean, grounded: boolean, dt: number): void {
  if (!t.superJump || !grounded || s.hover) { s.charge = 0; s.grace = 0; return; }
  if (held && still) { s.charge = Math.min(t.superChargeSec, s.charge + dt); s.grace = t.superGraceSec; return; }
  if (s.grace > 0) { s.grace = Math.max(0, s.grace - dt); if (s.grace > 0) return; }
  s.charge = 0;
}

/** Is there a super-jump to let go? */
export const superReady = (s: TraverseState, t: TraverseTune): boolean => t.superJump && s.charge >= t.superMinChargeSec - 1e-9;

/** The ordinary jump's apex (m): v² / 2g. */
export const baseApexOf = (t: Pick<TraverseTune, 'jumpSpeed' | 'gravity'>): number => (t.jumpSpeed * t.jumpSpeed) / (2 * t.gravity);

/** The take-off speed of a jump charged for `charge` seconds: the ordinary jump's at none, the cap's at full. Never below the ordinary. */
export function superLaunchSpeed(t: TraverseTune, charge: number): number {
  const k = Math.min(1, Math.max(0, charge / Math.max(1e-6, t.superChargeSec)));
  const base = baseApexOf(t), apex = base + (Math.max(base, t.superApexM) - base) * k;
  return Math.sqrt(2 * t.gravity * apex);
}

/** The most one airtime can lift the feet above the surface it left (m): the higher of the plain jump with `plainExtra` from the sim's
 *  own air (its air dash) and a full super-jump (which spends that dash), then the hands' reach if climbing is on. A wall taller
 *  than this above every surface beside it cannot be topped. */
export function airGainCap(t: TraverseTune, plainExtra = 0): number {
  const plain = baseApexOf(t) + plainExtra;
  const jump = t.superJump ? Math.max(plain, t.superApexM) : plain;
  return jump + (t.climb ? Math.max(t.grabReachM, t.climbGroundM) : 0);
}

// ── the hover board ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * One step of the board: on the ground it is ridden when asked for; in the air it stays as it was (a glide is seen through, and
 * nothing gets on a board in the air). The float eases in and out; a dash press on the ground starts a boost when none is waiting.
 * Returns the top-speed multiplier for this step.
 */
export function stepHover(s: TraverseState, t: TraverseTune, ask: boolean, grounded: boolean, dash: boolean, dt: number): number {
  if (!t.hoverBoard) { s.hover = false; s.lift = 0; s.boostT = 0; s.boostCd = 0; return 1; }
  if (grounded) s.hover = ask;
  const k = 1 - Math.exp(-t.hoverEase * Math.max(0, dt));
  s.lift += ((s.hover ? t.hoverFloatM : 0) - s.lift) * k;
  if (s.lift < 1e-4 && !s.hover) s.lift = 0;
  if (s.boostT > 0) s.boostT = Math.max(0, s.boostT - dt);
  if (s.boostCd > 0) s.boostCd = Math.max(0, s.boostCd - dt);
  if (s.hover && grounded && dash && s.boostCd <= 0) { s.boostT = t.hoverBoostSec; s.boostCd = t.hoverBoostCooldownSec; }
  return s.hover && s.boostT > 0 ? Math.max(1, t.hoverBoostMult) : 1;
}

/** The glide: on the board, the fall is never faster than the sink. Returns the vertical speed to keep. */
export const glideVy = (s: TraverseState, t: TraverseTune, vy: number): number => (s.hover && vy < -t.hoverGlideSink ? -t.hoverGlideSink : vy);

// ── the solid rule ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Hold an airborne body out of the solids: it moved from `prev` to `pos` this step; walk that line and stop each axis where the
 * next point is not free (so it slides along a face). Writes the held place into `pos` and zeroes the stopped parts of `vel`.
 * Returns true when anything was stopped. The height is never changed here.
 */
export function clampAir(w: TraverseWorld, t: Pick<TraverseTune, 'stepUp'>, prev: TVec3, pos: TVec3, vel: TVec3): boolean {
  const dx = pos.x - prev.x, dz = pos.z - prev.z, dy = pos.y - prev.y;
  const len = Math.hypot(dx, dz);
  if (len < 1e-9) return false;
  const n = Math.min(24, Math.max(1, Math.ceil(len / SWEEP)));
  let cx = prev.x, cz = prev.z, stopX = false, stopZ = false;
  for (let i = 1; i <= n; i++) {
    const y = prev.y + dy * (i / n);
    const tx = stopX ? cx : prev.x + dx * (i / n), tz = stopZ ? cz : prev.z + dz * (i / n);
    if (tx === cx && tz === cz) break;
    if (freeAt(w, t, tx, tz, y)) { cx = tx; cz = tz; continue; }
    if (!stopX && tz !== cz && freeAt(w, t, cx, tz, y)) { stopX = true; cz = tz; continue; }
    if (!stopZ && tx !== cx && freeAt(w, t, tx, cz, y)) { stopZ = true; cx = tx; continue; }
    stopX = true; stopZ = true;
    break;
  }
  if (!stopX && !stopZ) return false;
  pos.x = cx; pos.z = cz;
  if (stopX) vel.x = 0;
  if (stopZ) vel.z = 0;
  return true;
}
