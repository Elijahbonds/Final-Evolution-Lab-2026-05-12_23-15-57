// 5-on-5, rec-run realism (owner, decision card 2026-12-26/27): the pure rules — who a player is, help defence, shot selection,
// moving the ball. The whole game with them on is recSession.soak.test.ts.
import { describe, it, expect } from 'vitest';
import { REC, REC_PERSONAS, REC_PERSONA_MIX, recPersona, recTeams, recHash01, recHelp, recTakesShot, recSwingStart, type RecPersonaId } from './recRun';
import { RIM_LOCAL } from './court';
import { rimProtectorSpot } from './roles';
import { SIM } from './fiveSim';
import { SHOOT_MIN_RIM_M } from '../../modes/threevthreeRules';

describe('the switch', () => { it('ships 0', () => { expect(SIM.REC_RUN_ON).toBe(0); }); });

describe('who he is', () => {
  it('five habits; "steady" is the rules as written; every number is a sane share or weight', () => {
    expect(Object.keys(REC_PERSONAS).sort()).toEqual(['gunner', 'hustler', 'jogger', 'passer', 'steady']);
    expect(REC_PERSONAS.steady).toMatchObject({ shotBar: 0, getsBack: 1, boards: 1 });
    for (const p of Object.values(REC_PERSONAS)) {
      expect(p.getsBack).toBeGreaterThan(0); expect(p.getsBack).toBeLessThanOrEqual(1);
      expect(p.helps).toBeGreaterThan(0); expect(p.helps).toBeLessThanOrEqual(1);
      expect(p.boards).toBeGreaterThan(0.5); expect(p.boards).toBeLessThan(2);
      expect(Math.abs(p.shotBar)).toBeLessThan(0.5);
    }
    expect(REC_PERSONAS.gunner.shotBar).toBeLessThan(0); expect(REC_PERSONAS.passer.shotBar).toBeGreaterThan(0);
    expect(REC_PERSONAS.jogger.getsBack).toBeLessThan(REC_PERSONAS.steady.getsBack);
    expect(REC_PERSONAS.hustler.boards).toBeGreaterThan(REC_PERSONAS.steady.boards);
  });
  it('the same number is always the same player; the mix over 10 000 players is the mix written down, within 2 points', () => {
    expect(recPersona(42)).toBe(recPersona(42));
    const n: Record<string, number> = {}; const N = 10000;
    for (let i = 0; i < N; i++) { const id = recPersona(i).id; n[id] = (n[id] ?? 0) + 1; }
    for (const [id, w] of REC_PERSONA_MIX) expect(Math.abs(n[id] / N - w / 100), id).toBeLessThan(0.02);
    expect(REC_PERSONA_MIX.reduce((s, [, w]) => s + w, 0)).toBe(100);
    for (let i = 0; i < 100; i++) { const h = recHash01(i); expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThan(1); }
  });
  it('a game\'s ten: five and five, the same for a seed', () => {
    const t = recTeams(7);
    expect(t[0]).toHaveLength(5); expect(t[1]).toHaveLength(5); expect(recTeams(7)).toEqual(t);
    expect(recTeams(8).flat().map((p) => p.id)).not.toEqual(t.flat().map((p) => p.id));
  });
  it('a habit is an id for code, never a name: no person or brand in it', () => {
    const ids = Object.keys(REC_PERSONAS) as RecPersonaId[];
    for (const id of ids) expect(id).toMatch(/^(steady|gunner|hustler|jogger|passer)$/);   // plain words for a habit, nothing else
  });
});

describe('help defence', () => {
  // the ball at the left elbow driving at the rim; his man beaten (level with him, not between him and the rim)
  const ball = { x: -2.5, z: RIM_LOCAL.z + 4 }, toRim = { x: 2.5, z: -4 }, l = Math.hypot(toRim.x, toRim.z);
  const ballVel = { x: toRim.x / l * 4.5, z: toRim.z / l * 4.5 };
  const beaten = { x: -3.6, z: RIM_LOCAL.z + 4.2 };
  const D = [beaten, { x: 3, z: RIM_LOCAL.z + 2 }, { x: 6.5, z: RIM_LOCAL.z + 1 }, { x: -6.5, z: RIM_LOCAL.z + 6 }, { x: 2.2, z: RIM_LOCAL.z + 0.6 }];
  const all = [true, true, true, true, true];
  it('a beaten drive: the nearest willing man steps to the spot in front of the rim, on the ball\'s line', () => {
    const h = recHelp({ ball, ballVel, defenders: D, onBall: 0, willing: all })!;
    expect(h.helper).toBe(4); expect(h.spot).toEqual(rimProtectorSpot(ball));
    expect(Math.hypot(h.spot.x - RIM_LOCAL.x, h.spot.z - RIM_LOCAL.z)).toBeLessThan(2);
  });
  it('if he will not come (his habit), the next nearest does; if nobody will, nobody does', () => {
    expect(recHelp({ ball, ballVel, defenders: D, onBall: 0, willing: [true, true, true, true, false] })!.helper).toBe(1);
    expect(recHelp({ ball, ballVel, defenders: D, onBall: 0, willing: [true, false, false, false, false] })).toBeNull();
  });
  it('no help when the on-ball man is still in front, when the ball is not going at the rim, or when it is far out', () => {
    const inFront = [{ x: -1.6, z: RIM_LOCAL.z + 2.6 }, ...D.slice(1)];
    expect(recHelp({ ball, ballVel, defenders: inFront, onBall: 0, willing: all })).toBeNull();
    expect(recHelp({ ball, ballVel: { x: 0, z: 0 }, defenders: D, onBall: 0, willing: all })).toBeNull();
    expect(recHelp({ ball, ballVel: { x: -ballVel.x, z: -ballVel.z }, defenders: D, onBall: 0, willing: all })).toBeNull();
    const far = { x: 0, z: RIM_LOCAL.z + REC.HELP_INSIDE_M + 1 };
    expect(recHelp({ ball: far, ballVel: { x: 0, z: -5 }, defenders: D, onBall: 0, willing: all })).toBeNull();
  });
  it('the man guarding the ball is never the helper, and a helper too far away is not sent', () => {
    const lonely = [beaten, ...[1, 2, 3, 4].map((i) => ({ x: 7, z: RIM_LOCAL.z + 7 + i }))];
    expect(recHelp({ ball, ballVel, defenders: lonely, onBall: 0, willing: all })).toBeNull();
  });
});

describe('shot selection off the catch', () => {
  const base = { distToRim: 7.5, shotClock: 18, persona: REC_PERSONAS.steady, roll: 0 };
  it('an open three is taken (0.40 × 3), a smothered one is not (0.2 × 3), until the clock makes him', () => {
    expect(recTakesShot({ ...base, make: 0.4, points: 3 })).toBe(true);
    expect(recTakesShot({ ...base, make: 0.2, points: 3 })).toBe(false);
    expect(recTakesShot({ ...base, make: 0.22, points: 3, shotClock: REC.SHOT_LATE_SEC - 1 })).toBe(true);
    expect(recTakesShot({ ...base, make: 0.05, points: 3, shotClock: REC.SHOT_HEAVE_SEC - 0.5 })).toBe(true);
  });
  it('the bar is points a shot: a 50 % two is not enough, a 55 % two is', () => {
    expect(recTakesShot({ ...base, distToRim: 5, make: 0.5, points: 2 })).toBe(false);
    expect(recTakesShot({ ...base, distToRim: 5, make: 0.55, points: 2 })).toBe(true);
  });
  it('a gunner takes one a steady player passes up; a passer passes up one a steady player takes', () => {
    const iffy = { ...base, make: 0.3, points: 3 }, good = { ...base, make: 0.38, points: 3 };
    expect(recTakesShot(iffy)).toBe(false); expect(recTakesShot({ ...iffy, persona: REC_PERSONAS.gunner })).toBe(true);
    expect(recTakesShot(good)).toBe(true); expect(recTakesShot({ ...good, persona: REC_PERSONAS.passer })).toBe(false);
  });
  it('never from inside the 3-a-side catch-and-shoot range (there he attacks); a good shot is still passed up now and then', () => {
    expect(recTakesShot({ ...base, distToRim: SHOOT_MIN_RIM_M - 0.1, make: 0.9, points: 2 })).toBe(false);
    expect(recTakesShot({ ...base, make: 0.4, points: 3, roll: REC.SHOT_TAKE_P + 0.01 })).toBe(false);
  });
});

describe('moving the ball', () => {
  const mates = [{ open: 2.5, distToRim: 7.7, safe: true }, { open: 3.5, distToRim: 7.7, safe: false }, { open: 1.4, distToRim: 7, safe: true }, { open: 4, distToRim: 2.3, safe: true }];
  it('the most open SAFE man on the perimeter gets it: not the unsafe one, not the big under the rim', () => {
    expect(recSwingStart({ persona: REC_PERSONAS.steady, roll: 0, mates })).toBe(0);
  });
  it('only as often as the number says; a passer more, a gunner less; nobody safe: he keeps it', () => {
    expect(recSwingStart({ persona: REC_PERSONAS.steady, roll: REC.SWING_START_P + 0.01, mates })).toBe(-1);
    expect(recSwingStart({ persona: REC_PERSONAS.passer, roll: REC.SWING_START_P + 0.01, mates })).toBe(0);
    expect(recSwingStart({ persona: REC_PERSONAS.gunner, roll: REC.SWING_START_P - 0.01, mates })).toBe(-1);
    expect(recSwingStart({ persona: REC_PERSONAS.steady, roll: 0, mates: mates.map((m) => ({ ...m, safe: false })) })).toBe(-1);
    expect(recSwingStart({ persona: REC_PERSONAS.steady, roll: REC.SWING_AGAIN_P + 0.01, mates }, REC.SWING_AGAIN_P)).toBe(-1);
  });
  it('the walk-up is slower than the run, and a look is short', () => {
    expect(REC.WALK_UP_MPS).toBeLessThan(SIM.ADVANCE_MPS); expect(REC.WALK_UP_MPS).toBeGreaterThan(2);
    expect(REC.SWING_BEAT_SEC).toBeLessThan(1.5); expect(REC.SWING_MAX).toBeGreaterThanOrEqual(1);
    // the walk-up must fit the eight seconds: half a floor at the walk
    expect(14 / REC.WALK_UP_MPS).toBeLessThan(8);
  });
});
