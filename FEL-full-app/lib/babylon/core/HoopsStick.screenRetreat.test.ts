// lane/touch-2k (owner card v14 #1, 2026-12-03: "Right runs right: read the backwards dribble by screen direction"). The 1v1 high view is
// swung 32.7° toward the sideline (the rig's measurement, docs/CONSOLE-1V1-AUDIT.md §3.1), so with the backpedal read against the FACING a
// push to screen-right from the check was 123° off a rim-facing handler: locked into the backpedal at 3.04 m/s with TURBO held while
// screen-left sprinted at 6.39 m/s. Read by screen direction the two are the same, and a pull toward the bottom of the screen still
// backpedals. Off (the facing read, every device but touch by default) is today's game exactly.
import { afterEach, describe, expect, it } from 'vitest';
import { DribbleController } from './BasketballCore';
import { retreatScreenRead, retreatScreenOn, retreatCapK, HOOPS_RETREAT_SCREEN, RETREAT_SCREEN_CONE_DEG, HOOPS_RETREAT_SPEED_K } from './HoopsStick';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';

const DT = 1 / 60, D2R = Math.PI / 180, SKEW = 32.7;
afterEach(() => resetFeelForTests());

/** The audit's retreat-cone run: a handler facing the rim (facing 0 = +Z), a screen bearing b (clockwise from screen-up) held 1 s with
 *  TURBO from a standstill; screen-up is SKEW° round from the rim. `screen`: the backpedal read by screen direction. */
function run(b: number, screen: boolean): { speed: number; facingTurnedDeg: number } {
  const d = new DribbleController(); d.setFacing(0);
  const off = (b + SKEW) * D2R, back = (180 + SKEW) * D2R;
  if (screen) d.screenBack = { x: Math.sin(back), z: Math.cos(back) };
  for (let t = 0; t < 1; t += DT) d.update(DT, Math.sin(off), -Math.cos(off), true);
  let turn = (d.facing / D2R) % 360; if (turn > 180) turn -= 360; if (turn < -180) turn += 360;
  return { speed: Math.hypot(d.vel.x, d.vel.z), facingTurnedDeg: turn };
}

describe('the backpedal by screen direction (hoops.retreatScreenRead)', () => {
  it('the control: read against the facing, screen-right backpedals at ~3.04 m/s and screen-left sprints at ~6.39 (the audit\'s numbers)', () => {
    const r = run(90, false), l = run(270, false);
    expect(r.speed).toBeCloseTo(3.04, 1); expect(Math.abs(r.facingTurnedDeg)).toBeLessThan(1);
    expect(l.speed).toBeCloseTo(6.39, 1);
  });
  it('read by screen direction: right and left run the same speed, every mirrored pair of bearings the same, 15° apart all the way round', () => {
    expect(run(90, true).speed).toBeCloseTo(run(270, true).speed, 2);
    expect(run(90, true).speed).toBeGreaterThan(6);
    for (let b = 0; b <= 180; b += 15) expect(run(b, true).speed, `bearing ${b} vs ${360 - b}`).toBeCloseTo(run((360 - b) % 360, true).speed, 1);
  });
  it('a pull toward the bottom of the screen is still the backpedal: capped, the chest kept to the rim — straight down and 45° either side', () => {
    for (const b of [135, 180, 225]) { const r = run(b, true); expect(r.speed, `bearing ${b}`).toBeCloseTo(3.04, 1); expect(Math.abs(r.facingTurnedDeg)).toBeLessThan(1); }
  });
  it('the pure read: the cone round screen-down, and only against the facing', () => {
    expect(RETREAT_SCREEN_CONE_DEG).toBe(55);
    // screen-down = −z here; a handler facing +z
    expect(retreatScreenRead(0, 1, 0, 1, 0, -1)).toBe(true);               // stick down (stick +y = −z): the backpedal
    expect(retreatScreenRead(1, 0, 0, 1, 0, -1)).toBe(false);              // sideways: run
    expect(retreatScreenRead(0, 0.5, 0, 1, 0, -1)).toBe(false);            // not committed (≤ 0.6)
    expect(retreatScreenRead(0, 1, 0, -1, 0, -1)).toBe(false);             // down, but he faces down already: a run, not a backpedal
    const a = (RETREAT_SCREEN_CONE_DEG + 3) * D2R;
    expect(retreatScreenRead(Math.sin(a), Math.cos(a), 0, 1, 0, -1)).toBe(false);   // just outside the cone
  });
  it('off (screenBack null) is the facing read exactly: the same cap function as before', () => {
    expect(retreatCapK(0, 1, 0, 1)).toBe(HOOPS_RETREAT_SPEED_K);
    const a = new DribbleController(), b = new DribbleController(); a.setFacing(0.4); b.setFacing(0.4); b.screenBack = null;
    for (let i = 0; i < 90; i++) { const x = Math.sin(i / 9), y = Math.cos(i / 13); a.update(DT, x, y, i % 30 < 15); b.update(DT, x, y, i % 30 < 15); }
    expect([b.vel.x, b.vel.z, b.facing]).toEqual([a.vel.x, a.vel.z, a.facing]);
  });
  it('the switch: ships at 1 (a touch screen only — the pad and the keys as before); 2 every device; 0 nobody', () => {
    expect(HOOPS_RETREAT_SCREEN).toBe(1);
    expect(retreatScreenOn(true)).toBe(true); expect(retreatScreenOn(false)).toBe(false);
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('hoops.retreatScreenRead', 2); expect(retreatScreenOn(false)).toBe(true);
    setFeelOverride('hoops.retreatScreenRead', 0); expect(retreatScreenOn(true)).toBe(false);
  });
});
