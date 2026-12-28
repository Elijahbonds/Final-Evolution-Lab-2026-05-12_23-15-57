import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { flyFromHere, jabStillOn, STAND_DUNK_HOLDS } from './standDunk';

describe('a standing dunk keeps its ball and its place (hoops.standDunkHolds)', () => {
  it('the stick coming home is a jab only with free hands, and the flight begins where he stands', () => {
    expect(STAND_DUNK_HOLDS).toBe(1); expect(jabStillOn(false)).toBe(true); expect(jabStillOn(true)).toBe(false);
    const from = { x: 1, y: 0, z: 2 }; flyFromHere(from, { x: 1.2, z: 1.7 }); expect(from).toEqual({ x: 1.2, y: 0, z: 1.7 });
  });
  it('0 is the game as it was', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.standDunkHolds', 0);
    try { expect(jabStillOn(true)).toBe(true); const from = { x: 1, z: 2 }; flyFromHere(from, { x: 1.2, z: 1.7 }); expect(from).toEqual({ x: 1, z: 2 }); }
    finally { setFeelOverride('hoops.standDunkHolds', 1); setFeelSession('UNKNOWN'); setFeelUser(false); }
  });
  it('both modes ask, at the jab and at the end of the squat, with the same list of busy as the stance', () => {
    for (const [f, root] of [['OneVOneMode', 'me\\.root'], ['ThreeVThreeMode', 'me\\.char\\.root']]) {
      const s = readFileSync(`lib/babylon/modes/${f}.ts`, 'utf8');
      expect(s, f).toMatch(/const handsBusy = shooting \|\| dunking \|\| !!finish \|\| !!gather \|\| !!spin;/); expect(s, f).toMatch(/busy: handsBusy, posting/);
      expect(s, f).toMatch(/isJabInput\(stickHeld, stickPeak\) && jabStillOn\(handsBusy\) && canJab\(threat\)/);
      expect(s, f).toMatch(new RegExp(`gatherLeft -= realMs; if \\(gatherLeft <= 0\\) \\{ flyFromHere\\(from, ${root}\\.position\\);`));
    }
  });
});
