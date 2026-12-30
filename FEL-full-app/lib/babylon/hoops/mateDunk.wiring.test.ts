// hoops.mateDunk (lane/hoops-dunk-more, 2026-12-29): a 3v3 teammate's lob or putback, flown like the rival's dunk. How it looks is read off the film (scripts/probes/rig-bar/play.mts OTHERS=1); this holds the rules:
// the chance is the one he had, the points come once, and every way out of the flight puts him back on the floor.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { setRunningMode } from '../core/runningMode';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { MATE_DUNK, mateDunkOn } from './slamOver';

const three = readFileSync(path.resolve(__dirname, '../modes/ThreeVThreeMode.ts'), 'utf8'), cut = (a: string, b: string): string => three.slice(three.indexOf(a), three.indexOf(b));
const shoots = cut('async function teammateShoots(', 'function flyMate('), fly = cut('function flyMate(', 'async function resolveMyShot('), rival = cut('function driverDunk(', 'function onBodyContact(');
describe('hoops.mateDunk', () => {
  afterEach(() => { setRunningMode(null); setFeelUser(true); setFeelOverride('hoops.mateDunk', MATE_DUNK); setFeelSession('UNKNOWN'); setFeelUser(false); });
  it('ships on, can be turned off, and is off in a locked mode', () => {
    expect(mateDunkOn()).toBe(true); setRunningMode('karate'); expect(mateDunkOn()).toBe(false); setRunningMode(null);
    setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.mateDunk', 0); expect(mateDunkOn()).toBe(false);
  });
  it('one verdict and one score, whichever way he goes up', () => {
    expect(shoots.match(/matePct\(/g)).toHaveLength(1); expect(shoots.match(/myScore \+=/g)).toHaveLength(1); expect(shoots.match(/const settle = /g)).toHaveLength(1); expect(fly).not.toMatch(/myScore|Pct|Math\.random/);
    expect(shoots.indexOf('const mv = ')).toBeLessThan(shoots.indexOf('flyMate(ctx, body')); expect(fly.match(/settle\(\);/g)).toHaveLength(1);
  });
  it('the rival\'s flight, reach and release', () => {
    for (const w of ['driveDunkPos(from, RIM', 'driveDunkY(k)', 'DRIVE_DUNK.resolveK', 'rimReachWeight(k, DRIVE_DUNK.resolveK', 'dunkBallAt(ball, false)', 'SPORT_CLIP.dunkLandCrouch']) { expect(rival, w).toContain(w); expect(fly, w).toContain(w); }
  });
  it('a lost possession, a whistle, a new game and the end put him down', () => {
    expect(fly).toMatch(/possessionToken !== tok\) \{ root\.position\.y = 0; end\(\); return; \}/); expect(fly).toContain("whistle.waves('me')"); expect(three.match(/mateFlightTick = null; mateDunkFlight = null;/g)!.length).toBeGreaterThanOrEqual(3);
    expect(three).toMatch(/!!foeDunkFlight \|\| !!mateDunkFlight \|\| arc\.active/);
  });
  it('his own miss is not his rebound while he is still in the air', () => { expect(cut('function reboundBodies(', 'function liveBoard(')).toMatch(/unavailable: b\.floored \|\| b\.stunSec > 0 \|\| mateDunkFlight\?\.body === b,/); });
});
