// lane/game-ai-teams: 3v3 off the ball — the spacing spots (the drift and the lift), the three cut reads, the handler's read of a
// cutter, and TeammateBrain with both switches at 0 doing exactly what it did.
import { afterEach, describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import {
  TEAM_SPACING_ON, TEAM_CUTS_ON, CUT_LEVEL, SPOT_ANGLES, pickSpot, spotAt, cutRead, cutterToHit, passLaneClear, teamCutsOn, teamSpacingOn,
  CUT_MIN_RIM_M, HELP_OFF_M, SPACE_TIER,
} from './offballTeamwork';
import { TeammateBrain } from '../core/BasketballCore';

const knobs = (o: Record<string, number>): void => { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, v); };
afterEach(() => resetFeelForTests());
const RIM = { x: 0, z: -0.6 };
const d2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('offballTeamwork: the switches', () => {
  it('both ship ON (lane/game-ai-teams, measured), 0 = the game before; ROOKIE\'s team neither cuts nor takes the spots', () => {
    expect([TEAM_SPACING_ON, TEAM_CUTS_ON]).toEqual([1, 1]);
    expect(teamSpacingOn()).toBe(true); expect(teamCutsOn()).toBe(true);
    knobs({ 'hoops.teamSpacingOn': 0, 'hoops.teamCutsOn': 0 });
    expect(teamSpacingOn()).toBe(false); expect(teamCutsOn()).toBe(false);
    expect(CUT_LEVEL.rookie).toBe(0); expect(SPACE_TIER.rookie).toBe(false); expect(SPACE_TIER.pro).toBe(true);
    expect(CUT_LEVEL.pro).toBeGreaterThan(0); expect(CUT_LEVEL.elite).toBeGreaterThan(0);
  });
});

describe('offballTeamwork: spacing', () => {
  it('five spots: two corners, two wings, the top — mirrored, on the floor side of the rim', () => {
    expect(SPOT_ANGLES.length).toBe(5);
    const s = SPOT_ANGLES.map((_, i) => spotAt(RIM, i, 6));
    expect(s[0].x).toBeCloseTo(-s[4].x, 6); expect(s[1].x).toBeCloseTo(-s[3].x, 6); expect(s[2].x).toBeCloseTo(0, 6);
    for (const p of s) { expect(d2(p, RIM)).toBeCloseTo(6, 6); expect(p.z).toBeGreaterThan(RIM.z); }
  });
  it('the drift and the lift: the ball up top, he fills the empty corner; the ball driving at that corner, he lifts to the top', () => {
    const self = spotAt(RIM, 3, 6);   // the right wing
    const mate = spotAt(RIM, 0, 6);   // the left corner
    expect(pickSpot(self, spotAt(RIM, 2, 7), [mate], RIM, -1)).toBe(4);   // the ball at the top → the right corner (the most room)
    expect(pickSpot(spotAt(RIM, 4, 6), { x: 4.5, z: 1.5 }, [mate], RIM, 4)).toBe(2);   // a baseline drive at him → the top
    expect(pickSpot(spotAt(RIM, 4, 6), { x: -4.5, z: 4 }, [{ x: -2, z: 8 }], RIM, 4)).not.toBe(0);   // never onto the ball's side
  });
  it('a hair more room does not move him (the switch margin)', () => {
    const self = spotAt(RIM, 1, 6);
    const ball = { x: 0.3, z: 7.5 }; const mate = spotAt(RIM, 4, 6);
    const now = pickSpot(self, ball, [mate], RIM, -1);
    expect(pickSpot(self, { x: ball.x + 0.2, z: ball.z }, [mate], RIM, now)).toBe(now);
  });
});

describe('offballTeamwork: the cut reads', () => {
  const self = { x: 4.5, z: 4.5 };   // a wing, 6.6 m from the rim
  const ball = { x: 0, z: 7.5 };     // the top
  it('BACKDOOR: his man up in the passing lane, not between him and the rim', () => {
    const up = { x: self.x - 0.9, z: self.z + 0.6 };   // toward the ball, in its lane
    expect(cutRead(self, up, ball, RIM, 1, false)).toBe('backdoor');
    const between = { x: self.x - 0.6, z: self.z - 0.9 };   // between him and the rim (the deny point): no
    expect(cutRead(self, between, ball, RIM, 2, false)).toBeNull();
    const shaded = { x: self.x - 0.5, z: self.z - 0.3 };   // only shaded to the ball side: no
    expect(cutRead(self, shaded, ball, RIM, 2, false)).toBeNull();
  });
  it('BASKET: his man has left him for the ball (level 2 only)', () => {
    const helping = { x: 1.2, z: 5.6 };   // gone toward the ball
    expect(d2(helping, self)).toBeGreaterThanOrEqual(HELP_OFF_M);
    expect(cutRead(self, helping, ball, RIM, 2, false)).toBe('basket');
    expect(cutRead(self, helping, ball, RIM, 1, false)).toBeNull();
    const sagging = { x: 4.0, z: 1.6 };   // far off but on my rim side, not at the ball: a sag, not help
    expect(cutRead(self, sagging, ball, RIM, 2, false)).toBeNull();
  });
  it('GIVE-AND-GO: he just passed it; never from the paint, never at level 0', () => {
    expect(cutRead(self, { x: self.x, z: self.z - 1 }, ball, RIM, 1, true)).toBe('give_go');
    expect(cutRead({ x: 1, z: 1.5 }, null, ball, RIM, 2, true)).toBeNull();   // already inside CUT_MIN_RIM_M
    expect(d2({ x: 1, z: 1.5 }, RIM)).toBeLessThan(CUT_MIN_RIM_M);
    expect(cutRead(self, { x: 1.2, z: 5.6 }, ball, RIM, 0, true)).toBeNull();
  });
});

describe('offballTeamwork: the handler finds the cutter', () => {
  const handler = { x: 0, z: 7.5 };
  it('an open man cutting at the rim is hit, led to where he will be; a man standing, or covered, or behind a body is not', () => {
    // (the handler's own man counts in the lane as in the swing's read: a pass through him is picked off in flight)
    const mates = [{ x: 3.5, z: 2.5 }, { x: -5, z: 3 }];
    const vel = [{ x: -2.5, z: -2.0 }, { x: 0, z: 0 }];
    const far = [{ x: -0.8, z: 6.6 }, { x: -5, z: 4 }, { x: 6, z: 6 }];   // the handler's man shades the other side: not on the pass's line
    const hit = cutterToHit(handler, mates, vel, RIM, far);
    expect(hit.idx).toBe(0); expect(hit.lead).not.toBeNull();
    expect(d2(hit.lead!, RIM)).toBeLessThan(d2(mates[0], RIM));   // led toward the rim
    expect(cutterToHit(handler, mates, [{ x: 0, z: 0 }, { x: 0, z: 0 }], RIM, far).idx).toBe(-1);   // nobody moving at the rim
    expect(cutterToHit(handler, mates, vel, RIM, far, [false, true]).idx).toBe(-1);   // moving at the rim but not on a cut (a spacer relocating)
    expect(cutterToHit(handler, mates, vel, RIM, far, [true, false]).idx).toBe(0);
    const covered = [...far, { x: hit.lead!.x + 0.4, z: hit.lead!.z }];
    expect(cutterToHit(handler, mates, vel, RIM, covered).idx).toBe(-1);
    const inLane = [...far, { x: (handler.x + hit.lead!.x) / 2, z: (handler.z + hit.lead!.z) / 2 }];
    expect(passLaneClear(handler, hit.lead!, inLane)).toBe(false);
    expect(cutterToHit(handler, mates, vel, RIM, inLane).idx).toBe(-1);
  });
});

describe('offballTeamwork: TeammateBrain', () => {
  /** A spacer's intents over `sec` s, the ball at the top, his man placed off him by `manAt` (he stands: only the read is tested). */
  function run(manAt: (self: Vector3) => Vector3, sec = 3, gng = false) {
    const br = new TeammateBrain(0.3 * Math.PI); if (gng) br.giveAndGo();
    const self = new Vector3(4.5, 0, 4.5), ball = new Vector3(0, 0, 7.5), hoop = new Vector3(0, 0, -0.6);
    const out: string[] = [];
    for (let t = 0; t < sec; t += 1 / 60) {
      const it = br.decide(1 / 60, self, ball, hoop, [self, ball, new Vector3(-4.8, 0, 5.8)], [manAt(self), new Vector3(0.3, 0, 6.6), new Vector3(-4, 0, 4.8)]);
      out.push(`${br.job} ${it.moveX.toFixed(3)} ${it.moveY.toFixed(3)} ${it.sprint}`);
    }
    return { out, br };
  }
  const denying = (s: Vector3) => new Vector3(s.x - 0.9, 0, s.z + 0.6);   // up the line to the ball, in its lane
  it('switches at 0: the game before exactly (a denied man holds his lane spot; a give-and-go is ignored)', () => {
    knobs({ 'hoops.teamSpacingOn': 0, 'hoops.teamCutsOn': 0 });
    const a = run(denying), b = run(denying, 3, true);
    expect(a.out).toEqual(b.out);
    expect(a.br.cutsStarted).toBe(0); expect(a.out.every((s) => !s.startsWith('cut'))).toBe(true);
  });
  it('cuts on: the denied man goes backdoor (after the fresh-brain beat); the passer cuts at once', () => {
    knobs({ 'hoops.teamCutsOn': 1, 'hoops.teamSpacingOn': 0 });
    const bd = run(denying);
    expect(bd.br.lastCut).toBe('backdoor'); expect(bd.br.cutsStarted).toBeGreaterThan(0);
    const gg = run((s) => new Vector3(s.x - 0.3, 0, s.z - 1.1), 0.2, true);
    expect(gg.br.lastCut).toBe('give_go'); expect(gg.out[0].startsWith('cut')).toBe(true);
    const rookie = (() => { const r = new TeammateBrain(0.3 * Math.PI); r.cutLevel = 0; r.giveAndGo(); return r; })();
    rookie.decide(1 / 60, new Vector3(4.5, 0, 4.5), new Vector3(0, 0, 7.5), new Vector3(0, 0, -0.6), [], [denying(new Vector3(4.5, 0, 4.5))]);
    expect(rookie.cutsStarted).toBe(0);
  });
  it('spacing on: he heads for one of the five spots; a ROOKIE rival (spaces = false) keeps his one lane spot', () => {
    knobs({ 'hoops.teamSpacingOn': 1, 'hoops.teamCutsOn': 0 });
    const br = new TeammateBrain(0.3 * Math.PI);
    const self = new Vector3(2, 0, 3), hoop = new Vector3(0, 0, -0.6);
    for (let t = 0; t < 6; t += 1 / 60) {
      const man = new Vector3(self.x - 0.7, 0, self.z - 0.7);   // marked (today's open-lane cut never fires)
      const it = br.decide(1 / 60, self, new Vector3(-2, 0, 7.5), hoop, [self, new Vector3(-5, 0, 3)], [man]); self.x += it.moveX * 4 / 60; self.z -= it.moveY * 4 / 60;
    }
    const nearest = Math.min(...SPOT_ANGLES.map((_, i) => d2(self, spotAt(hoop, i, 6))));
    expect(nearest).toBeLessThan(1.6);
    const rk = new TeammateBrain(0.3 * Math.PI); rk.spaces = false;
    const ref = new TeammateBrain(0.3 * Math.PI);
    knobs({ 'hoops.teamSpacingOn': 0 });
    const p = new Vector3(2, 0, 3), man = new Vector3(1.3, 0, 2.3), ball = new Vector3(-2, 0, 7.5);
    const want = ref.decide(1 / 60, p, ball, hoop, [p], [man]);
    knobs({ 'hoops.teamSpacingOn': 1 });
    expect(rk.decide(1 / 60, p, ball, hoop, [p], [man])).toEqual(want);
  });
});
