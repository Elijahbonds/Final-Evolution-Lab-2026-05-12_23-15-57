import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { DRIVE_DUNK, slewYaw, wrapYaw, yawTo } from '../core/Biomech';
import { driveDunkPos } from '../core/DriveFlight';
import { flightYaw } from './dunkTurn';

const RIM = { x: 0, z: 0 };
/** One flight as the modes fly it (the body carried on past the ring by `shift`, parked at the hang for 0.4 s): the most he turns from the line he jumped on, in degrees. */
function turned(deg: number, far: number, shift: number, rate = 6): number {
  const a = deg * Math.PI / 180, from = { x: Math.sin(a) * far, z: Math.cos(a) * far }, line = yawTo(from, RIM), dt = 1 / 60;
  let yaw = line, most = 0;
  const step = (k: number): void => {
    const p = driveDunkPos(from, RIM, { x: 0, z: DRIVE_DUNK.landAheadZ }, k, DRIVE_DUNK.resolveK, shift * Math.min(1, k / DRIVE_DUNK.resolveK));
    yaw = slewYaw(yaw, flightYaw(from, p, RIM), rate, dt); most = Math.max(most, Math.abs(wrapYaw(yaw - line)));
  };
  let k = 0;
  for (; k < 0.62; k += dt * 1000 / DRIVE_DUNK.flightMs) step(k);
  for (let i = 0; i < 24; i++) step(k);
  for (; k < 1; k += dt * 1000 / DRIVE_DUNK.flightMs) step(k);
  return most * 180 / Math.PI;
}

describe('a dunker under the ring', () => {
  afterEach(() => resetFeelForTests());
  const WAYS = [0, 30, -55, 80].flatMap((d) => [1.2, 2.6].map((far) => [d, far] as const));
  it('today (0) he turns half round when his body passes the ring', () => {
    for (const [d, far] of WAYS) expect(turned(d, far, 0.6), `${d} deg ${far} m`).toBeGreaterThan(100);
  });
  it.each(WAYS)('on (1) he keeps the line he jumped on: %s degrees, %s m', (d, far) => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.dunkNoTurn', 1);
    for (const shift of [0, 0.3, 0.6]) expect(turned(d, far, shift)).toBeLessThan(0.01);
  });
  it('at 0 it is the game as it was, bit for bit', () => {
    const now = { x: 0.13, z: -0.2 };
    expect(flightYaw({ x: 1, z: 2 }, now, RIM)).toBe(yawTo(now, RIM));
  });
  it.each([['OneVOneMode', 2], ['ThreeVThreeMode', 3]] as const)('%s asks it for its %i flights (3v3: a teammate\'s too, hoops.mateDunk), and for nothing else', (m, flights) => {
    const src = readFileSync(`lib/babylon/modes/${m}.ts`, 'utf8');
    expect(src.match(/flightYaw\(from, /g)).toHaveLength(flights);
  });
});
