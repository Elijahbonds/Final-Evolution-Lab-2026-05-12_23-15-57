// The traversal kit's pure model (quality pass 12): ledges, the climb, the vault, the super-jump's charge, the hover board, and the
// solid rule, on small worlds made of boxes. What must hold: a move never puts the feet more than a step under the ground, only
// ends standing on the ground, never touches the world's edge or leaves its sides, and height comes only from a surface.
import { describe, expect, it } from 'vitest';
import { VAULT_GATE } from '@/lib/babylon/core/FreeRunCore';
import { DEFAULT_MOVEMENT } from '@/lib/babylon/adventure/movement/params';
import {
  airGainCap, baseApexOf, clampAir, findLedge, freeAt, glideVy, ledge, newTraverseState, planClimb, planVault, standOn, stepCharge,
  stepHover, stepMove, superLaunchSpeed, superReady, type TraverseWorld,
} from './traverseModel';
import {
  TRAVERSE_CLIMB, TRAVERSE_HOVER_BOARD, TRAVERSE_SUPER_JUMP, TRAVERSE_VAULT, TRAVERSE_VAULT_MIN_SPEED, defaultTraverseTune,
  traverseAnyOn, traverseSwitches, traverseTune,
} from './traverseTune';

const SIM = { stepUp: DEFAULT_MOVEMENT.ground.stepUp, gravity: DEFAULT_MOVEMENT.air.gravity, jumpSpeed: DEFAULT_MOVEMENT.air.jumpSpeed };
const ALL = { climb: true, vault: true, superJump: true, hoverBoard: true };
const T = defaultTraverseTune(SIM, ALL);
const DT = 1 / 60;

interface Box { minX: number; maxX: number; minZ: number; maxZ: number; top: number; edge?: boolean }
/** A floor at y 0 inside ±50 (a void outside it), boxes on it; a box marked `edge` is the world's edge. */
function world(boxes: Box[], floor = 50): TraverseWorld {
  const inBox = (b: Box, x: number, z: number) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
  return {
    groundY(x, z) {
      if (Math.abs(x) > floor || Math.abs(z) > floor) return null;
      let y = 0;
      for (const b of boxes) if (inBox(b, x, z) && b.top > y) y = b.top;
      return y;
    },
    edge: (x, z) => boxes.some((b) => b.edge && inBox(b, x, z)),
    bounds: { minX: -floor, maxX: floor, minZ: -floor, maxZ: floor },
  };
}
/** A box ahead of the origin along +z: from z0 to z0 + depth, `w` wide. */
const ahead = (z0: number, depth: number, top: number, w = 10, edge = false): Box => ({ minX: -w / 2, maxX: w / 2, minZ: z0, maxZ: z0 + depth, top, edge });

/** Run a planned move to its end, checking every step that the feet are never more than a step under the ground. */
function runMove(w: TraverseWorld, s: ReturnType<typeof newTraverseState>, pos: { x: number; y: number; z: number }): { steps: number; maxY: number } {
  const vel = { x: 0, y: 0, z: 0 };
  let steps = 0, maxY = pos.y;
  for (; steps < 600; steps++) {
    const done = stepMove(s, T, pos, vel, DT);
    const g = w.groundY(pos.x, pos.z);
    expect(g, `over ground at step ${steps}`).not.toBeNull();
    expect(g! - pos.y, `feet under the ground at step ${steps} (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`).toBeLessThanOrEqual(T.stepUp + 1e-9);
    maxY = Math.max(maxY, pos.y);
    if (done) break;
  }
  expect(s.move).toBe('none');
  return { steps: steps + 1, maxY };
}

describe('the switches and the numbers', () => {
  it('every switch ships 1 (owner 2026-12-30: "Climb and vault", "Super-jump, hover board")', () => {
    expect([TRAVERSE_CLIMB, TRAVERSE_VAULT, TRAVERSE_SUPER_JUMP, TRAVERSE_HOVER_BOARD]).toEqual([1, 1, 1, 1]);
    expect(traverseSwitches()).toEqual({ climb: true, vault: true, superJump: true, hoverBoard: true });
    expect(traverseAnyOn()).toBe(true);
  });
  it('the knobs read the shipped numbers', () => {
    expect(traverseTune(SIM)).toEqual({ ...defaultTraverseTune(SIM), climb: true, vault: true, superJump: true, hoverBoard: true });
  });
  it('the vault\'s pace gate is the Free Run mode\'s, copied by value', () => {
    expect(TRAVERSE_VAULT_MIN_SPEED).toBe(VAULT_GATE);
  });
  it('the sim\'s own step, gravity and jump are read, not retuned', () => {
    expect([T.stepUp, T.gravity, T.jumpSpeed]).toEqual([DEFAULT_MOVEMENT.ground.stepUp, DEFAULT_MOVEMENT.air.gravity, DEFAULT_MOVEMENT.air.jumpSpeed]);
  });
});

describe('ledges', () => {
  it('finds the face ahead, its top and how far it is', () => {
    const w = world([ahead(0.5, 6, 1.8)]);
    const L = ledge();
    expect(findLedge(w, T, 0, 0, 0, 0, 1, T.groundReachM, L)).toBe(true);
    expect(L.topY).toBe(1.8);
    expect(L.rise).toBeCloseTo(1.8, 9);
    expect(L.faceZ).toBeLessThan(0.5);
    expect(L.faceZ).toBeGreaterThan(0.49);
    expect(L.inZ).toBeGreaterThanOrEqual(0.5);
  });
  it('finds nothing where the way is open, at a step the sim walks up, or past the reach', () => {
    const L = ledge();
    expect(findLedge(world([]), T, 0, 0, 0, 0, 1, T.groundReachM, L)).toBe(false);
    expect(findLedge(world([ahead(0.5, 6, T.stepUp)]), T, 0, 0, 0, 0, 1, T.groundReachM, L)).toBe(false);
    expect(findLedge(world([ahead(2, 6, 1.8)]), T, 0, 0, 0, 0, 1, T.groundReachM, L)).toBe(false);
  });
  it('the world\'s edge and a void are never ledges', () => {
    const L = ledge();
    expect(findLedge(world([ahead(0.5, 6, 1.8, 10, true)]), T, 0, 0, 0, 0, 1, T.groundReachM, L)).toBe(false);
    expect(findLedge(world([], 0.4), T, 0, 0, 0, 0, 1, T.groundReachM, L)).toBe(false);
  });
  it('a top has room to stand only when it is wide and deep enough, level, inside the world and not its edge', () => {
    const big = world([ahead(0.5, 6, 2)]);
    expect(standOn(big, T, 0, 1, 2, 0, 1)).toBe(2);
    expect(standOn(world([ahead(0.5, 0.24, 2)]), T, 0, 1, 2, 0, 1)).toBeNull();          // a fence: the spot is past it
    expect(standOn(world([ahead(0.5, 6, 2, 0.6)]), T, 0, 1, 2, 0, 1)).toBeNull();        // a 0.6 m wide post: no room to the sides
    expect(standOn(world([ahead(0.5, 6, 2, 10, true)]), T, 0, 1, 2, 0, 1)).toBeNull();   // the edge
    expect(standOn(world([ahead(0.5, 6, 2), ahead(1.2, 6, 5)]), T, 0, 1, 2, 0, 1)).toBeNull();   // a taller wall right behind the lip
  });
});

describe('the climb', () => {
  it('from the ground: up the face outside it, over the edge, and standing exactly on the top', () => {
    const w = world([ahead(0.5, 6, 2)]);
    const s = newTraverseState(), pos = { x: 0, y: 0, z: 0 };
    expect(planClimb(w, T, pos, 0, 1, T.groundReachM, T.climbGroundM, s)).toBe(true);
    expect(s.move).toBe('climb');
    expect(s.dur).toBeCloseTo(2 / T.climbSpeed + T.topOutSec, 9);
    const r = runMove(w, s, pos);
    expect(r.steps).toBe(Math.ceil(s.dur / DT - 1e-6));
    expect(pos.y).toBe(2);
    expect(w.groundY(pos.x, pos.z)).toBe(2);
    expect(pos.z).toBeGreaterThan(0.5 + T.standInsetM - 0.02);
    expect(r.maxY).toBeLessThanOrEqual(2 + 1e-9);   // it never rises past the top it climbs to
    expect(s.climbs).toBe(1);
  });
  it('refuses a ledge above the reach, a top with no room, the world\'s edge', () => {
    const s = newTraverseState(), pos = { x: 0, y: 0, z: 0 };
    expect(planClimb(world([ahead(0.5, 6, T.climbGroundM + 0.05)]), T, pos, 0, 1, T.groundReachM, T.climbGroundM, s)).toBe(false);
    expect(planClimb(world([ahead(0.5, 0.24, 2)]), T, pos, 0, 1, T.groundReachM, T.climbGroundM, s)).toBe(false);
    expect(planClimb(world([ahead(0.5, 6, 2, 0.3)]), T, pos, 0, 1, T.groundReachM, T.climbGroundM, s)).toBe(false);
    expect(planClimb(world([ahead(0.5, 6, 2, 10, true)]), T, pos, 0, 1, T.groundReachM, T.climbGroundM, s)).toBe(false);
    expect(s.move).toBe('none');
  });
  it('in the air: caught within the hands\' reach, not above it', () => {
    const w = world([ahead(0.4, 6, 4)]);
    const s = newTraverseState();
    expect(planClimb(w, T, { x: 0, y: 4 - T.grabReachM - 0.05, z: 0 }, 0, 1, T.airReachM, T.grabReachM, s)).toBe(false);
    const pos = { x: 0, y: 4 - T.grabReachM + 0.05, z: 0 };
    expect(planClimb(w, T, pos, 0, 1, T.airReachM, T.grabReachM, s)).toBe(true);
    runMove(w, s, pos);
    expect(pos.y).toBe(4);
  });
  it('a climb at an angle to the face still ends on the top, never in it', () => {
    const w = world([ahead(0.5, 6, 2)]);
    const s = newTraverseState(), pos = { x: 0, y: 0, z: 0 };
    const k = Math.SQRT1_2;
    expect(planClimb(w, T, pos, k, k, T.groundReachM, T.climbGroundM, s)).toBe(true);
    runMove(w, s, pos);
    expect(pos.y).toBe(2);
  });
});

describe('the vault', () => {
  const bench = (): Box => ahead(0.6, 0.55, 0.48 + 0.4);
  it('over a low thin obstacle at a run: up, over at a clearance, down on the far side at the run\'s pace', () => {
    const w = world([bench()]);
    const s = newTraverseState(), pos = { x: 0, y: 0, z: 0 };
    expect(planVault(w, T, pos, 0, 1, 9, s)).toBe(true);
    expect(s.pace).toBe(9);
    const r = runMove(w, s, pos);
    expect(pos.y).toBe(0);
    expect(pos.z).toBeGreaterThan(0.6 + 0.55);
    expect(r.maxY).toBeCloseTo(0.88 + T.vaultClearM, 9);
    expect(s.vaults).toBe(1);
  });
  it('needs the run, a low top, a shallow depth and level ground beyond', () => {
    const s = newTraverseState(), pos = { x: 0, y: 0, z: 0 };
    expect(planVault(world([bench()]), T, pos, 0, 1, T.vaultMinSpeed - 0.1, s)).toBe(false);                 // too slow
    expect(planVault(world([ahead(0.6, 0.55, T.vaultMaxH + 0.1)]), T, pos, 0, 1, 9, s)).toBe(false);          // too tall
    expect(planVault(world([ahead(0.6, T.vaultMaxDepth + 0.4, 1)]), T, pos, 0, 1, 9, s)).toBe(false);         // too deep
    expect(planVault(world([bench(), ahead(1.4, 3, 3)]), T, pos, 0, 1, 9, s)).toBe(false);                    // a wall behind it
    expect(planVault(world([ahead(0.6, 0.55, 1, 10, true)]), T, pos, 0, 1, 9, s)).toBe(false);                // the edge
    expect(planVault(world([bench()], 1.3), T, pos, 0, 1, 9, s)).toBe(false);                                 // a void beyond
    expect(s.move).toBe('none');
  });
  it('the pace is held between the vault\'s own limits', () => {
    const s = newTraverseState();
    expect(planVault(world([bench()]), T, { x: 0, y: 0, z: 0 }, 0, 1, 3, s)).toBe(true);
    expect(s.pace).toBe(T.vaultPaceMin);
    expect(planVault(world([bench()]), T, { x: 0, y: 0, z: 0 }, 0, 1, 20, s)).toBe(true);
    expect(s.pace).toBe(T.vaultPaceMax);
  });
});

describe('the super-jump', () => {
  it('charges only standing still on the ground with dash held, up to a full charge', () => {
    const s = newTraverseState();
    for (let i = 0; i < 10; i++) stepCharge(s, T, true, false, true, DT);      // moving
    expect(s.charge).toBe(0);
    for (let i = 0; i < 10; i++) stepCharge(s, T, true, true, false, DT);      // in the air
    expect(s.charge).toBe(0);
    for (let i = 0; i < 6; i++) stepCharge(s, T, true, true, true, DT);
    expect(s.charge).toBeCloseTo(0.1, 9);
    expect(superReady(s, T)).toBe(false);
    for (let i = 0; i < 600; i++) stepCharge(s, T, true, true, true, DT);
    expect(s.charge).toBe(T.superChargeSec);
    expect(superReady(s, T)).toBe(true);
  });
  it('the charge is kept for the grace after dash is let go, then lost', () => {
    const s = newTraverseState();
    for (let i = 0; i < 60; i++) stepCharge(s, T, true, true, true, DT);
    const n = Math.floor(T.superGraceSec / DT) - 1;
    for (let i = 0; i < n; i++) stepCharge(s, T, false, false, true, DT);
    expect(superReady(s, T)).toBe(true);
    for (let i = 0; i < 3; i++) stepCharge(s, T, false, false, true, DT);
    expect(s.charge).toBe(0);
  });
  it('with the switch off, or on the board, nothing charges', () => {
    const off = defaultTraverseTune(SIM, { climb: true });
    const s = newTraverseState();
    for (let i = 0; i < 60; i++) stepCharge(s, off, true, true, true, DT);
    expect(s.charge).toBe(0);
    s.hover = true;
    for (let i = 0; i < 60; i++) stepCharge(s, T, true, true, true, DT);
    expect(s.charge).toBe(0);
  });
  it('the height is the plain jump\'s at no charge and the cap\'s at a full one, never past it', () => {
    const apex = (v: number) => (v * v) / (2 * T.gravity);
    expect(apex(superLaunchSpeed(T, 0))).toBeCloseTo(baseApexOf(T), 9);
    expect(apex(superLaunchSpeed(T, T.superChargeSec))).toBeCloseTo(T.superApexM, 9);
    expect(apex(superLaunchSpeed(T, 99))).toBeCloseTo(T.superApexM, 9);
    expect(apex(superLaunchSpeed(T, T.superChargeSec / 2))).toBeCloseTo((baseApexOf(T) + T.superApexM) / 2, 9);
    // a cap set under the plain jump never makes the jump lower
    expect(apex(superLaunchSpeed({ ...T, superApexM: 1 }, T.superChargeSec))).toBeCloseTo(baseApexOf(T), 9);
  });
  it('one airtime adds at most the jump and the reach', () => {
    expect(airGainCap(T)).toBeCloseTo(T.superApexM + Math.max(T.grabReachM, T.climbGroundM), 9);
    expect(airGainCap(defaultTraverseTune(SIM, { vault: true }))).toBeCloseTo(baseApexOf(T), 9);
    expect(airGainCap(defaultTraverseTune(SIM, { climb: true }), 0.5)).toBeCloseTo(baseApexOf(T) + 0.5 + Math.max(T.grabReachM, T.climbGroundM), 9);
    // the sim's air dash lifts the plain jump only (a super-jump spends it): the cap is the higher of the two
    expect(airGainCap(T, 1.7)).toBeCloseTo(T.superApexM + Math.max(T.grabReachM, T.climbGroundM), 9);
    expect(airGainCap(T, 4)).toBeCloseTo(baseApexOf(T) + 4 + Math.max(T.grabReachM, T.climbGroundM), 9);
  });
});

describe('the hover board', () => {
  it('is ridden when asked for on the ground, and floats up to its height', () => {
    const s = newTraverseState();
    for (let i = 0; i < 120; i++) stepHover(s, T, true, true, false, DT);
    expect(s.hover).toBe(true);
    expect(s.lift).toBeGreaterThan(T.hoverFloatM * 0.99);
    expect(s.lift).toBeLessThanOrEqual(T.hoverFloatM);
    for (let i = 0; i < 240; i++) stepHover(s, T, false, true, false, DT);
    expect(s.hover).toBe(false);
    expect(s.lift).toBe(0);
  });
  it('nothing gets on a board in the air, and a board in the air is seen through to the landing', () => {
    const s = newTraverseState();
    stepHover(s, T, true, false, false, DT);
    expect(s.hover).toBe(false);
    stepHover(s, T, true, true, false, DT);
    stepHover(s, T, false, false, false, DT);   // the ask has gone, in the air
    expect(s.hover).toBe(true);
    stepHover(s, T, false, true, false, DT);    // landed
    expect(s.hover).toBe(false);
  });
  it('a dash press boosts for its length, then waits', () => {
    const s = newTraverseState();
    stepHover(s, T, true, true, false, DT);
    expect(stepHover(s, T, true, true, true, DT)).toBe(T.hoverBoostMult);
    let n = 0;
    while (stepHover(s, T, true, true, true, DT) > 1) n++;                 // dash held down: no second boost starts
    expect(n * DT).toBeCloseTo(T.hoverBoostSec, 1);
    expect(stepHover(s, T, true, true, true, DT)).toBe(1);                 // still waiting
    for (let i = 0; i < Math.ceil((T.hoverBoostCooldownSec - T.hoverBoostSec) / DT); i++) stepHover(s, T, true, true, false, DT);
    expect(stepHover(s, T, true, true, true, DT)).toBe(T.hoverBoostMult);
  });
  it('the glide caps the fall on the board only', () => {
    const s = newTraverseState();
    expect(glideVy(s, T, -20)).toBe(-20);
    s.hover = true;
    expect(glideVy(s, T, -20)).toBe(-T.hoverGlideSink);
    expect(glideVy(s, T, -1)).toBe(-1);
    expect(glideVy(s, T, 6)).toBe(6);
  });
  it('with the switch off there is no board', () => {
    const off = defaultTraverseTune(SIM, { climb: true });
    const s = newTraverseState();
    expect(stepHover(s, off, true, true, true, DT)).toBe(1);
    expect(s.hover).toBe(false);
    expect(s.lift).toBe(0);
  });
});

describe('the solid rule in the air', () => {
  const w = world([ahead(1, 6, 5), { minX: 20, maxX: 30, minZ: -5, maxZ: 5, top: 6, edge: true }, { minX: -10.15, maxX: -9.85, minZ: -0.15, maxZ: 0.15, top: 6 }]);
  it('a body is free over ground at or under its feet, and a step above them', () => {
    expect(freeAt(w, T, 0, 0, 0)).toBe(true);
    expect(freeAt(w, T, 0, 2, 4.9)).toBe(true);     // within a step of the top
    expect(freeAt(w, T, 0, 2, 4)).toBe(false);
    expect(freeAt(w, T, 25, 0, 30)).toBe(false);    // the edge, at any height
    expect(freeAt(w, T, 0, 60, 0)).toBe(false);     // outside the world
  });
  it('stops at a face whose top is above the feet, keeping the height', () => {
    const prev = { x: 0, y: 1, z: 0.9 }, pos = { x: 0, y: 1.2, z: 1.2 }, vel = { x: 0, y: 6, z: 9 };
    expect(clampAir(w, T, prev, pos, vel)).toBe(true);
    expect(pos.z).toBeLessThan(1);
    expect(pos.y).toBe(1.2);
    expect(vel).toEqual({ x: 0, y: 6, z: 0 });
  });
  it('slides along a face', () => {
    const prev = { x: 0, y: 1, z: 0.95 }, pos = { x: 0.2, y: 1, z: 1.15 }, vel = { x: 9, y: 0, z: 9 };
    expect(clampAir(w, T, prev, pos, vel)).toBe(true);
    expect(pos.x).toBeCloseTo(0.2, 9);
    expect(pos.z).toBeLessThan(1);
    expect(vel).toEqual({ x: 9, y: 0, z: 0 });
  });
  it('passes over a top it is above', () => {
    const prev = { x: 0, y: 5.5, z: 0.9 }, pos = { x: 0, y: 5.4, z: 1.2 }, vel = { x: 0, y: -1, z: 9 };
    expect(clampAir(w, T, prev, pos, vel)).toBe(false);
    expect(pos.z).toBe(1.2);
  });
  it('never crosses the world\'s edge, however high', () => {
    const prev = { x: 19.9, y: 40, z: 0 }, pos = { x: 20.3, y: 40, z: 0 }, vel = { x: 22, y: 0, z: 0 };
    expect(clampAir(w, T, prev, pos, vel)).toBe(true);
    expect(pos.x).toBeLessThan(20);
  });
  it('holds inside the world\'s sides', () => {
    const prev = { x: 0, y: 3, z: -49.8 }, pos = { x: 0, y: 3, z: -50.4 }, vel = { x: 0, y: 0, z: -30 };
    expect(clampAir(w, T, prev, pos, vel)).toBe(true);
    expect(pos.z).toBeGreaterThan(-50);
  });
  it('a 0.3 m post is not jumped through at the sim\'s top fall and dash speeds', () => {
    for (const v of [9, 17, 22, 40]) {
      const prev = { x: -10 - 0.2 - v * DT / 2, y: 1, z: 0 }, pos = { x: prev.x + v * DT, y: 1, z: 0 }, vel = { x: v, y: 0, z: 0 };
      expect(clampAir(w, T, prev, pos, vel), `at ${v} m/s`).toBe(true);
      expect(pos.x).toBeLessThan(-10.15);
    }
  });
  it('a body that did not move is left alone', () => {
    const p = { x: 0, y: 1, z: 0.5 }, vel = { x: 0, y: -3, z: 0 };
    expect(clampAir(w, T, { ...p }, p, vel)).toBe(false);
  });
});
